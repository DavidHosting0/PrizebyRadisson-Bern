import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  ActivityLogArea,
  ActivityLogImportance,
  ActivityLogSource,
  UserSessionEndReason,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityLogService } from '../activity-log/activity-log.service';
import type { RequestClient } from '../activity-log/request-client';
import { S3Service } from '../storage/s3.service';
import { groupSessionsByPerson, loginAlerts, ONLINE_MS } from './session-overview';

/** "Zuletzt aktiv" is written at most this often per session. */
export const SESSION_TOUCH_MS = 60_000;
/** A session without a valid refresh token is ended once it was quiet this long. */
const EXPIRE_GRACE_MS = 60 * 60_000;
/** Ended sessions are kept as long as logins in the activity log. */
const KEEP_MONTHS = 12;
const MAX_REMEMBERED = 10_000;

@Injectable()
export class SessionsService {
  private readonly log = new Logger(SessionsService.name);
  private readonly lastTouch = new Map<string, number>();
  private readonly ended = new Set<string>();
  private readonly endedListeners: ((sessionId: string) => void)[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly activityLog: ActivityLogService,
    private readonly s3: S3Service,
  ) {}

  /** New login on a device. */
  async start(userId: string, client: RequestClient = {}): Promise<string> {
    const row = await this.prisma.userSession.create({
      data: {
        userId,
        ipAddress: client.ipAddress ?? null,
        userAgent: client.userAgent?.slice(0, 500) ?? null,
        device: client.device ?? null,
      },
      select: { id: true },
    });
    this.lastTouch.set(row.id, Date.now());
    return row.id;
  }

  /**
   * Token refresh: keeps the session going. Tokens issued before sessions existed
   * have none yet; their first refresh starts one.
   */
  async continueOrStart(sessionId: string | null, userId: string, client: RequestClient = {}): Promise<string> {
    if (!sessionId) return this.start(userId, client);
    const updated = await this.prisma.userSession.updateMany({
      where: { id: sessionId, endedAt: null },
      data: { lastSeenAt: new Date() },
    });
    if (updated.count === 0) {
      // Ended (e.g. by an admin) while this refresh was under way: no new session.
      this.markEnded(sessionId);
      throw new UnauthorizedException('Session ended');
    }
    this.lastTouch.set(sessionId, Date.now());
    return sessionId;
  }

  /**
   * Called for every signed-in request. Updates "zuletzt aktiv" at most once a minute.
   * Returns false when the session was ended (logout, expiry or an admin), so the
   * request is refused within a minute even though the access token is still valid.
   */
  async touch(sessionId: string): Promise<boolean> {
    if (this.ended.has(sessionId)) return false;
    const now = Date.now();
    const last = this.lastTouch.get(sessionId);
    if (last !== undefined && now - last < SESSION_TOUCH_MS) return true;
    this.remember(this.lastTouch, sessionId, now);
    try {
      const updated = await this.prisma.userSession.updateMany({
        where: { id: sessionId, endedAt: null },
        data: { lastSeenAt: new Date(now) },
      });
      if (updated.count === 0) {
        this.markEnded(sessionId);
        return false;
      }
      return true;
    } catch (err) {
      // Never lock people out because of a database hiccup.
      this.log.warn(`Could not update session ${sessionId}: ${err instanceof Error ? err.message : String(err)}`);
      return true;
    }
  }

  /** Called with the id of every session that ends, so its live connection can be cut. */
  onEnded(listener: (sessionId: string) => void): void {
    this.endedListeners.push(listener);
  }

  /**
   * Which of these sessions are still open. Unlike touch(), it does not count as
   * activity: an open tab alone must not keep somebody "zuletzt aktiv".
   */
  async openSessions(sessionIds: string[]): Promise<Set<string>> {
    if (sessionIds.length === 0) return new Set();
    const rows = await this.prisma.userSession.findMany({
      where: { id: { in: sessionIds }, endedAt: null },
      select: { id: true },
    });
    return new Set(rows.map((r) => r.id).filter((id) => !this.ended.has(id)));
  }

  /** Ends a session and removes its refresh tokens. False when it had already ended. */
  async end(sessionId: string, reason: UserSessionEndReason, endedByUserId?: string): Promise<boolean> {
    const updated = await this.prisma.userSession.updateMany({
      where: { id: sessionId, endedAt: null },
      data: { endedAt: new Date(), endReason: reason, endedByUserId: endedByUserId ?? null },
    });
    await this.prisma.refreshToken.deleteMany({ where: { sessionId } });
    this.markEnded(sessionId);
    return updated.count > 0;
  }

  /** Sessions whose refresh token ran out (7 days without use) are ended. */
  @Cron('7 * * * *')
  async expireStale(now = new Date()): Promise<number> {
    let count = 0;
    try {
      const stale = await this.prisma.userSession.findMany({
        where: {
          endedAt: null,
          lastSeenAt: { lt: new Date(now.getTime() - EXPIRE_GRACE_MS) },
          refreshTokens: { none: { expiresAt: { gt: now } } },
        },
        select: {
          id: true,
          device: true,
          ipAddress: true,
          user: { select: { id: true, name: true, email: true } },
        },
        take: 500,
      });
      for (const s of stale) {
        const updated = await this.prisma.userSession.updateMany({
          where: { id: s.id, endedAt: null },
          data: { endedAt: now, endReason: UserSessionEndReason.EXPIRED },
        });
        if (updated.count === 0) continue;
        await this.prisma.refreshToken.deleteMany({ where: { sessionId: s.id } });
        this.markEnded(s.id);
        count++;
        await this.activityLog.record({
          action: 'auth.session_expired',
          area: ActivityLogArea.AUTH,
          importance: ActivityLogImportance.TECHNICAL,
          source: ActivityLogSource.SYSTEM,
          summary: 'wurde automatisch abgemeldet (Sitzung abgelaufen)',
          actor: s.user,
          sessionId: s.id,
          device: s.device,
          ipAddress: s.ipAddress ?? undefined,
          resourceType: 'session',
          resourceId: s.id,
        });
      }
    } catch (err) {
      this.log.warn(`Session expiry failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    return count;
  }

  @Cron('35 3 * * *', { timeZone: 'Europe/Zurich' })
  async purgeOld(now = new Date()): Promise<void> {
    const cutoff = new Date(now);
    cutoff.setUTCMonth(cutoff.getUTCMonth() - KEEP_MONTHS);
    try {
      const deleted = await this.prisma.userSession.deleteMany({
        where: { endedAt: { not: null }, lastSeenAt: { lt: cutoff } },
      });
      if (deleted.count) this.log.log(`Removed ${deleted.count} old sessions`);
    } catch (err) {
      this.log.warn(`Session cleanup failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** Who was signed in between from and to, grouped by person (optionally one person). */
  async overview(from: Date, to: Date, now = new Date(), userId?: string) {
    const rows = await this.prisma.userSession.findMany({
      where: { lastSeenAt: { gte: from }, createdAt: { lte: to }, ...(userId ? { userId } : {}) },
      orderBy: { lastSeenAt: 'desc' },
      take: 1000,
      select: {
        id: true,
        createdAt: true,
        lastSeenAt: true,
        endedAt: true,
        endReason: true,
        device: true,
        ipAddress: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });
    return { now: now.toISOString(), people: groupSessionsByPerson(rows, now) };
  }

  /** Failed logins since a point in time, per e-mail. */
  async loginAlerts(since: Date) {
    const rows = await this.prisma.activityLog.findMany({
      where: { action: 'auth.login', success: false, createdAt: { gte: since } },
      orderBy: { createdAt: 'asc' },
      take: 5000,
      select: { createdAt: true, actorEmail: true, ipAddress: true, summary: true },
    });
    return { since: since.toISOString(), alerts: loginAlerts(rows) };
  }

  /**
   * Everyone with an account, for the person filter and profile pictures, with
   * when they were last active. No counts of what people did.
   */
  async people(now = new Date()) {
    const [users, lastSeen, online] = await Promise.all([
      this.prisma.user.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true, email: true, isActive: true, avatarS3Key: true },
      }),
      this.prisma.userSession.groupBy({ by: ['userId'], _max: { lastSeenAt: true } }),
      this.prisma.userSession.groupBy({
        by: ['userId'],
        where: { endedAt: null, lastSeenAt: { gte: new Date(now.getTime() - ONLINE_MS) } },
        _count: { _all: true },
      }),
    ]);
    const lastSeenBy = new Map(lastSeen.map((r) => [r.userId, r._max.lastSeenAt]));
    const onlineIds = new Set(online.map((r) => r.userId));
    const people = await Promise.all(
      users.map(async (u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        isActive: u.isActive,
        avatarUrl: await this.avatarUrl(u.avatarS3Key),
        lastSeenAt: lastSeenBy.get(u.id)?.toISOString() ?? null,
        online: onlineIds.has(u.id),
      })),
    );
    return { now: now.toISOString(), people };
  }

  private async avatarUrl(key: string | null): Promise<string | null> {
    if (!key) return null;
    try {
      return (await this.s3.presignGet(key)).url;
    } catch {
      return null;
    }
  }

  private markEnded(sessionId: string) {
    this.lastTouch.delete(sessionId);
    if (this.ended.size >= MAX_REMEMBERED) this.ended.clear();
    this.ended.add(sessionId);
    for (const listener of this.endedListeners) {
      try {
        listener(sessionId);
      } catch (err) {
        this.log.warn(`Session-ended listener failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  private remember(map: Map<string, number>, key: string, at: number) {
    map.set(key, at);
    if (map.size <= MAX_REMEMBERED) return;
    for (const [k, t] of map) {
      if (at - t > SESSION_TOUCH_MS) map.delete(k);
    }
    if (map.size > MAX_REMEMBERED) map.clear();
  }
}
