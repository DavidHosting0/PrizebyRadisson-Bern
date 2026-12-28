import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Interval } from '@nestjs/schedule';
import {
  OnGatewayConnection,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { PermissionCode, UserRole } from '@prisma/client';
import type { Namespace, Socket } from 'socket.io';
import { type DirectChatEvent, WS_EVENTS } from '@housekeeping/shared';
import { AUTHENTICATED_USER_INCLUDE, toAuthenticatedUser } from '../auth/authenticated-user';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { PermissionsService } from '../permissions/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { SessionsService } from '../sessions/sessions.service';

/** Refusal reasons the website tells apart: sign in again, or simply try again later. */
const UNAUTHORIZED = 'unauthorized';
const UNAVAILABLE = 'unavailable';

/** How long a deactivated person or a withdrawn permission can keep an open connection. */
const RECHECK_MS = 60_000;

/** Permissions that decide who receives an event; the same ones the matching HTTP routes require. */
const EVENT_PERMISSIONS = [
  PermissionCode.ROOMS_READ,
  PermissionCode.SERVICE_REQUEST_READ,
  PermissionCode.DAMAGE_REPORT_READ,
  PermissionCode.TEAM_CHAT_READ,
] as const;

const userRoom = (userId: string) => `user:${userId}`;
const sessionRoom = (sessionId: string) => `session:${sessionId}`;
const permissionRoom = (code: PermissionCode) => `perm:${code}`;
const roleRoom = (role: UserRole) => `role:${role}`;

type SocketData = { userId: string; sessionId?: string; audience: string[] };

/**
 * Live updates for signed-in people. A connection needs a valid access token,
 * and every event goes only to people with the permission for that data.
 * Events say what changed, not who is staying in the room: guest data is always
 * loaded over HTTP, where each request is checked.
 */
@WebSocketGateway({
  namespace: '/operations',
  cors: { origin: true, credentials: true },
})
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly log = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Namespace;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
    private readonly sessions: SessionsService,
  ) {}

  afterInit(namespace: Namespace) {
    namespace.use((client, next) => {
      this.authenticate(client).then(
        (data) => {
          if (!data) return next(new Error(UNAUTHORIZED));
          client.data = data;
          next();
        },
        (err) => {
          this.log.warn(`Could not check a live connection: ${err instanceof Error ? err.message : String(err)}`);
          next(new Error(UNAVAILABLE));
        },
      );
    });
    this.sessions.onEnded((sessionId) => {
      namespace.in(sessionRoom(sessionId)).disconnectSockets(true);
    });
  }

  handleConnection(client: Socket) {
    const { userId, sessionId, audience } = client.data as SocketData;
    void client.join([userRoom(userId), ...(sessionId ? [sessionRoom(sessionId)] : []), ...audience]);
  }

  /** Who is connecting, or null when the token, the account or the session is not valid. */
  private async authenticate(client: Socket): Promise<SocketData | null> {
    const token: unknown = client.handshake.auth?.token;
    if (typeof token !== 'string' || !token) return null;
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token, {
        secret: this.config.getOrThrow<string>('jwt.accessSecret'),
      });
    } catch {
      return null;
    }
    const { users, openSessions } = await this.load([payload.sub], payload.sid ? [payload.sid] : []);
    const user = users.get(payload.sub);
    if (!user || (payload.sid && !openSessions.has(payload.sid))) return null;
    return { userId: user.id, sessionId: payload.sid, audience: this.audienceOf(user) };
  }

  /** Active users and open sessions among the given ids. */
  private async load(userIds: string[], sessionIds: string[]) {
    const [rows, openSessions] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: userIds } }, include: AUTHENTICATED_USER_INCLUDE }),
      this.sessions.openSessions(sessionIds),
    ]);
    const users = new Map(
      rows.filter((u) => u.isActive).map((u) => [u.id, toAuthenticatedUser(u, this.permissions)]),
    );
    return { users, openSessions };
  }

  private audienceOf(user: AuthenticatedUser): string[] {
    return [
      roleRoom(user.role),
      ...EVENT_PERMISSIONS.filter((p) => user.effectivePermissions.includes(p)).map(permissionRoom),
    ];
  }

  /** A connection can stay open for days, so accounts, sessions and permissions are checked again. */
  @Interval(RECHECK_MS)
  async recheckConnections(): Promise<void> {
    const clients = [...(this.server?.sockets.values() ?? [])].filter((c) => (c.data as SocketData).userId);
    if (clients.length === 0) return;
    const dataOf = (c: Socket) => c.data as SocketData;
    try {
      const { users, openSessions } = await this.load(
        [...new Set(clients.map((c) => dataOf(c).userId))],
        [...new Set(clients.flatMap((c) => dataOf(c).sessionId ?? []))],
      );
      for (const client of clients) {
        const data = dataOf(client);
        const user = users.get(data.userId);
        if (!user || (data.sessionId && !openSessions.has(data.sessionId))) {
          client.disconnect(true);
          continue;
        }
        const audience = this.audienceOf(user);
        for (const room of data.audience) if (!audience.includes(room)) void client.leave(room);
        void client.join(audience);
        data.audience = audience;
      }
    } catch (err) {
      // Never throw people out because of a database hiccup; the next round checks again.
      this.log.warn(`Could not recheck live connections: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private emitTo(room: string, event: string, payload: unknown) {
    this.server?.to(room).emit(event, payload);
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    this.emitTo(userRoom(userId), event, payload);
  }

  /**
   * Only the listed fields go out, whatever the room object contains (guest, notes,
   * photo links). `occupancy` must be absent, not null: the board then keeps what it
   * loaded with its own permission check.
   */
  emitRoomStatus(room: {
    id: string;
    roomNumber: string;
    floor?: number | null;
    derivedStatus: string;
    outOfOrder?: boolean;
  }) {
    const { id, roomNumber, floor, derivedStatus, outOfOrder } = room;
    this.emitTo(permissionRoom(PermissionCode.ROOMS_READ), WS_EVENTS.ROOM_STATUS_UPDATED, {
      id,
      roomNumber,
      floor,
      derivedStatus,
      outOfOrder,
    });
  }

  emitChecklistTask({ roomId, taskId }: { roomId: string; taskId: string }) {
    this.emitTo(permissionRoom(PermissionCode.ROOMS_READ), WS_EVENTS.CHECKLIST_TASK_UPDATED, { roomId, taskId });
  }

  /** Says which request changed; the website loads the list again. */
  emitServiceRequest(event: string, { id }: { id: string }) {
    this.emitTo(permissionRoom(PermissionCode.SERVICE_REQUEST_READ), event, { id });
  }

  /** Says which report changed; the website loads the list again. */
  emitDamageReport(event: string, { id }: { id: string }) {
    this.emitTo(permissionRoom(PermissionCode.DAMAGE_REPORT_READ), event, { id });
  }

  emitTeamChatMessage(payload: unknown) {
    this.emitTo(permissionRoom(PermissionCode.TEAM_CHAT_READ), WS_EVENTS.TEAM_CHAT_MESSAGE, payload);
  }

  emitTeamChatReaction(payload: { messageId: string }) {
    this.emitTo(permissionRoom(PermissionCode.TEAM_CHAT_READ), 'team_chat.reaction', payload);
  }

  emitTeamChatDeleted(payload: { messageId: string }) {
    this.emitTo(permissionRoom(PermissionCode.TEAM_CHAT_READ), 'team_chat.deleted', payload);
  }

  emitTeamChatAnnouncement(payload: { id: string }) {
    this.emitTo(permissionRoom(PermissionCode.TEAM_CHAT_READ), 'team_chat.announcement', payload);
  }

  /** Only to one of the two people of a private chat, and without any text. */
  emitDirectChat(receiverId: string, event: DirectChatEvent) {
    this.emitToUser(receiverId, WS_EVENTS.DIRECT_CHAT, event);
  }

  /** Same people as GET /emma/integration-status. */
  emitEmmaIntegrationAlert(payload: unknown) {
    this.server
      ?.to([roleRoom(UserRole.RECEPTION), roleRoom(UserRole.ADMIN)])
      .emit('emma.integration_alert', payload);
  }
}
