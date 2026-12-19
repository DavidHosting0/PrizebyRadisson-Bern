/**
 * The live connection with the real gateway, a real Nest app and real
 * socket.io clients. Only the database is faked; all names are invented.
 */
import 'reflect-metadata';
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { Module, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PermissionCode, UserRole } from '@prisma/client';
import { io, type Socket } from 'socket.io-client';
import { PermissionsService } from '../permissions/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { SessionsService } from '../sessions/sessions.service';
import { RealtimeGateway } from './realtime.gateway';

const SECRET = 'test-secret';

type FakeUser = { id: string; role: UserRole; isActive: boolean; permissions: PermissionCode[] };
const users = new Map<string, FakeUser>();
const openSessions = new Set<string>();
let dbDown = false;

const row = (u: FakeUser) => ({
  ...u,
  titlePrefix: 'CLEANER',
  permissionGrants: u.permissions.map((permission) => ({ permission })),
  roleAssignments: [],
});

const fakePrisma = {
  user: {
    findMany: async ({ where }: { where: { id: { in: string[] } } }) => {
      if (dbDown) throw new Error('database unavailable');
      return where.id.in.flatMap((id) => (users.has(id) ? [row(users.get(id)!)] : []));
    },
  },
  userSession: {
    findMany: async ({ where }: { where: { id: { in: string[] } } }) => {
      if (dbDown) throw new Error('database unavailable');
      return where.id.in.filter((id) => openSessions.has(id)).map((id) => ({ id }));
    },
    updateMany: async ({ where }: { where: { id: string } }) => ({
      count: openSessions.delete(where.id) ? 1 : 0,
    }),
  },
  refreshToken: { deleteMany: async () => ({ count: 1 }) },
};

@Module({
  imports: [JwtModule.register({ secret: SECRET })],
  providers: [
    RealtimeGateway,
    PermissionsService,
    { provide: PrismaService, useValue: fakePrisma },
    { provide: ConfigService, useValue: { getOrThrow: () => SECRET } },
    {
      provide: SessionsService,
      useFactory: () => new SessionsService(fakePrisma as never, {} as never, {} as never),
    },
  ],
})
class TestModule {}

let app: INestApplication;
let gateway: RealtimeGateway;
let sessions: SessionsService;
let jwt: JwtService;
let url: string;
const clients: Client[] = [];

type Client = Socket & { received: { event: string; payload: unknown }[] };

const sign = (sub: string, sid?: string, expiresIn = '15m') => jwt.sign({ sub, sid }, { expiresIn });

/** Connects and waits until the server accepted or refused. */
async function connect(token: string | undefined): Promise<Client & { refusal?: string }> {
  const c = io(`${url}/operations`, {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
    auth: { token },
  }) as unknown as Client & { refusal?: string };
  c.received = [];
  c.onAny((event: string, payload: unknown) => c.received.push({ event, payload }));
  clients.push(c);
  await new Promise<void>((resolve) => {
    c.once('connect', () => resolve());
    c.once('connect_error', (e) => {
      c.refusal = e.message;
      resolve();
    });
  });
  return c;
}

/** Events arrive in order, so one to the user's own room marks "everything before is in". */
async function flush(c: Client, userId: string) {
  assert.equal(c.connected, true, `${userId} is connected`);
  const marker = once(c as never, 'test.marker');
  gateway.emitToUser(userId, 'test.marker', null);
  await marker;
  c.received = c.received.filter((r) => r.event !== 'test.marker');
  return c.received;
}

before(async () => {
  app = await NestFactory.create(TestModule, { logger: false });
  await app.listen(0, '127.0.0.1');
  url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  gateway = app.get(RealtimeGateway);
  sessions = app.get(SessionsService);
  jwt = app.get(JwtService);
});

after(async () => {
  for (const c of clients) c.close();
  await app.close();
});

beforeEach(() => {
  for (const c of clients.splice(0)) c.close();
  dbDown = false;
  users.clear();
  openSessions.clear();
  users.set('anna', {
    id: 'anna',
    role: UserRole.RECEPTION,
    isActive: true,
    permissions: ['ROOMS_READ', 'SERVICE_REQUEST_READ', 'DAMAGE_REPORT_READ', 'TEAM_CHAT_READ'],
  });
  users.set('kim', { id: 'kim', role: UserRole.KITCHEN, isActive: true, permissions: ['TEAM_CHAT_READ'] });
  for (const s of ['s-anna', 's-kim']) openSessions.add(s);
});

const roomWithGuest = {
  id: 'r1',
  roomNumber: '214',
  floor: 2,
  derivedStatus: 'CLEAN',
  outOfOrder: false,
  notes: 'private note',
  metadata: { emma: { guest: 'Erika Beispiel' } },
  occupancy: { mainGuestName: 'Erika Beispiel', reservationId: '123456', departureDate: '2026-12-21' },
  lastCleaningPhoto: { url: 'https://photos.example/secret-link' },
};

test('without a valid login nobody gets in', async () => {
  const forged = new JwtService({}).sign({ sub: 'anna', sid: 's-anna' }, { secret: 'other-secret' });
  users.set('gone', { id: 'gone', role: UserRole.RECEPTION, isActive: false, permissions: ['ROOMS_READ'] });
  const cases: [string, string | undefined][] = [
    ['no token', undefined],
    ['forged token', forged],
    ['expired token', sign('anna', 's-anna', '-10s')],
    ['deactivated user', sign('gone')],
    ['deleted user', sign('nobody')],
    ['ended session', sign('anna', 's-ended')],
  ];
  for (const [name, token] of cases) {
    const c = await connect(token);
    assert.equal(c.refusal, 'unauthorized', name);
    assert.equal(c.connected, false, name);
  }
  gateway.emitRoomStatus(roomWithGuest);
  gateway.emitTeamChatMessage({ id: 'm1', body: 'hello' });
  const anna = await connect(sign('anna', 's-anna'));
  await flush(anna, 'anna');
  for (const c of clients.slice(0, cases.length)) assert.deepEqual(c.received, []);
});

test('a room update never carries the guest, notes or photos', async () => {
  const anna = await connect(sign('anna', 's-anna'));
  gateway.emitRoomStatus(roomWithGuest);
  const [update] = await flush(anna, 'anna');
  // "occupancy" must be missing, not null: the board keeps what it loaded with its own permission check.
  assert.deepEqual(update, {
    event: 'room.status_updated',
    payload: { id: 'r1', roomNumber: '214', floor: 2, derivedStatus: 'CLEAN', outOfOrder: false },
  });
});

test('requests and damage reports are announced by id only', async () => {
  const anna = await connect(sign('anna', 's-anna'));
  const request = { id: 'q1', description: 'for Erika Beispiel' };
  const report = { id: 'd1', description: 'lamp', reportedBy: { name: 'Anna' } };
  gateway.emitServiceRequest('service_request.created', request);
  gateway.emitDamageReport('damage_report.updated', report);
  gateway.emitChecklistTask({ roomId: 'r1', taskId: 't1' });
  assert.deepEqual(await flush(anna, 'anna'), [
    { event: 'service_request.created', payload: { id: 'q1' } },
    { event: 'damage_report.updated', payload: { id: 'd1' } },
    { event: 'checklist.task_updated', payload: { roomId: 'r1', taskId: 't1' } },
  ]);
});

test('everyone only gets what their permissions allow', async () => {
  const anna = await connect(sign('anna', 's-anna'));
  const kim = await connect(sign('kim', 's-kim'));
  gateway.emitRoomStatus(roomWithGuest);
  gateway.emitServiceRequest('service_request.created', { id: 'q1' });
  gateway.emitDamageReport('damage_report.created', { id: 'd1' });
  gateway.emitEmmaIntegrationAlert({ message: 'EMMA DOWN' });
  gateway.emitTeamChatMessage({ id: 'm1', body: 'hello' });
  gateway.emitTeamChatReaction({ messageId: 'm1' });
  gateway.emitTeamChatDeleted({ messageId: 'm1' });
  gateway.emitTeamChatAnnouncement({ id: 'a1' });
  const chat = ['team_chat.message', 'team_chat.reaction', 'team_chat.deleted', 'team_chat.announcement'];
  assert.deepEqual(
    (await flush(kim, 'kim')).map((r) => r.event),
    chat,
  );
  assert.deepEqual(
    (await flush(anna, 'anna')).map((r) => r.event),
    ['room.status_updated', 'service_request.created', 'damage_report.created', 'emma.integration_alert', ...chat],
  );
});

test('a chat message arrives complete, a notification only at its person', async () => {
  const anna = await connect(sign('anna', 's-anna'));
  const kim = await connect(sign('kim', 's-kim'));
  const message = { id: 'm1', body: 'hello', author: { id: 'kim' }, translationsByLocale: { de: 'Hallo' } };
  gateway.emitTeamChatMessage(message);
  gateway.emitToUser('anna', 'notification.created', { id: 'n1' });
  assert.deepEqual(await flush(anna, 'anna'), [
    { event: 'team_chat.message', payload: message },
    { event: 'notification.created', payload: { id: 'n1' } },
  ]);
  assert.deepEqual(
    (await flush(kim, 'kim')).map((r) => r.event),
    ['team_chat.message'],
  );
});

test('admins get everything', async () => {
  users.set('boss', { id: 'boss', role: UserRole.ADMIN, isActive: true, permissions: [] });
  const boss = await connect(sign('boss'));
  gateway.emitRoomStatus(roomWithGuest);
  gateway.emitEmmaIntegrationAlert({});
  assert.equal((await flush(boss, 'boss')).length, 2);
});

test('logout cuts the live connection of that device only', async () => {
  // Own session ids: the service remembers ended ones, so they cannot be reused by other tests.
  openSessions.add('s-anna-desk').add('s-anna-phone');
  const desk = await connect(sign('anna', 's-anna-desk'));
  const phone = await connect(sign('anna', 's-anna-phone'));
  const cut = once(desk as never, 'disconnect');
  await sessions.end('s-anna-desk', 'LOGOUT');
  await cut;
  assert.equal(desk.connected, false);
  gateway.emitRoomStatus(roomWithGuest);
  assert.equal((await flush(phone, 'anna')).length, 1);
  assert.equal((await connect(sign('anna', 's-anna-desk'))).refusal, 'unauthorized');
});

test('the regular check cuts deactivated people and ended sessions, and keeps the others', async () => {
  const anna = await connect(sign('anna', 's-anna'));
  const kim = await connect(sign('kim', 's-kim'));
  openSessions.add('s-anna-2');
  const anna2 = await connect(sign('anna', 's-anna-2'));
  users.get('kim')!.isActive = false;
  openSessions.delete('s-anna-2');
  const cut = Promise.all([once(kim as never, 'disconnect'), once(anna2 as never, 'disconnect')]);
  await gateway.recheckConnections();
  await cut;
  gateway.emitRoomStatus(roomWithGuest);
  assert.equal((await flush(anna, 'anna')).length, 1);
});

test('the regular check applies changed permissions without a new login', async () => {
  const anna = await connect(sign('anna', 's-anna'));
  users.get('anna')!.permissions = ['TEAM_CHAT_READ'];
  await gateway.recheckConnections();
  gateway.emitRoomStatus(roomWithGuest);
  gateway.emitTeamChatReaction({ messageId: 'm1' });
  assert.deepEqual(
    (await flush(anna, 'anna')).map((r) => r.event),
    ['team_chat.reaction'],
  );
});

test('a database hiccup throws nobody out, and newcomers are told to try again', async () => {
  const anna = await connect(sign('anna', 's-anna'));
  dbDown = true;
  await gateway.recheckConnections();
  assert.equal((await connect(sign('kim', 's-kim'))).refusal, 'unavailable');
  gateway.emitRoomStatus(roomWithGuest);
  assert.equal((await flush(anna, 'anna')).length, 1);
});
