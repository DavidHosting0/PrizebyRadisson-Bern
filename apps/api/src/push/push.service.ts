import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type PushSubscription, UserSessionEndReason } from '@prisma/client';
import * as webpush from 'web-push';
import { PrismaService } from '../prisma/prisma.service';
import { SessionsService } from '../sessions/sessions.service';

type PushPayload = {
  title: string;
  body: string;
  linkPath: string;
  tag: string;
  /** Picture of the kind of notification. The iPhone always shows the icon of the app instead. */
  icon: string;
};

/** A push server that does not answer must not hold up the sending for minutes. */
const SEND_TIMEOUT_MS = 10_000;

@Injectable()
export class PushService {
  private readonly log = new Logger(PushService.name);
  private configured = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    sessions: SessionsService,
  ) {
    this.initVapid();
    sessions.onEnded((sessionId) => void this.removeForSession(sessionId));
  }

  /**
   * After a logout, or when an admin ends a session, the device must not show messages of
   * that person any more. A login that merely ran out (days without opening the app) keeps
   * its push: the person did not leave, and notifications should always arrive.
   */
  private async removeForSession(sessionId: string) {
    try {
      const session = await this.prisma.userSession.findUnique({
        where: { id: sessionId },
        select: { endReason: true },
      });
      if (!session?.endReason || session.endReason === UserSessionEndReason.EXPIRED) return;
      await this.prisma.pushSubscription.deleteMany({ where: { sessionId } });
    } catch (e) {
      this.log.warn(`Could not stop push for an ended session: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private initVapid() {
    const publicKey = this.config.get<string>('vapid.publicKey') ?? '';
    const privateKey = this.config.get<string>('vapid.privateKey') ?? '';
    const subject = this.config.get<string>('vapid.subject') ?? 'mailto:housekeeping@localhost';
    if (!publicKey || !privateKey) {
      this.log.warn('VAPID keys not configured — web push disabled');
      return;
    }
    webpush.setVapidDetails(subject, publicKey, privateKey);
    this.configured = true;
  }

  getVapidPublicKey(): string | null {
    const key = this.config.get<string>('vapid.publicKey') ?? '';
    return key || null;
  }

  async upsertSubscription(
    userId: string,
    sub: { endpoint: string; p256dh: string; auth: string; userAgent?: string },
    sessionId?: string,
  ) {
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: sub.endpoint },
      create: {
        userId,
        endpoint: sub.endpoint,
        p256dh: sub.p256dh,
        auth: sub.auth,
        userAgent: sub.userAgent ?? null,
        sessionId: sessionId ?? null,
      },
      update: {
        userId,
        p256dh: sub.p256dh,
        auth: sub.auth,
        userAgent: sub.userAgent ?? null,
        sessionId: sessionId ?? null,
      },
    });
    return { ok: true };
  }

  async removeSubscription(endpoint: string, userId?: string) {
    await this.prisma.pushSubscription.deleteMany({
      where: {
        endpoint,
        ...(userId ? { userId } : {}),
      },
    });
    return { ok: true };
  }

  private async sendOnce(
    sub: { endpoint: string; p256dh: string; auth: string },
    body: string,
  ) {
    await webpush.sendNotification(
      {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      },
      body,
      {
        // Wake devices promptly; keep payload for a day if offline briefly.
        TTL: 60 * 60 * 24,
        urgency: 'high',
        timeout: SEND_TIMEOUT_MS,
      },
    );
  }

  /** To all devices of these people, at the same time. */
  async sendToUsers(messages: { userId: string; payload: PushPayload }[]) {
    if (!this.configured || messages.length === 0) return;
    const payloadOf = new Map(messages.map((m) => [m.userId, JSON.stringify(m.payload)]));
    const subs = await this.prisma.pushSubscription.findMany({
      where: { userId: { in: [...payloadOf.keys()] } },
    });
    await Promise.all(subs.map((sub) => this.sendWithRetry(sub, payloadOf.get(sub.userId)!)));
  }

  private async sendWithRetry(sub: PushSubscription, body: string) {
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await this.sendOnce(sub, body);
        return;
      } catch (e: unknown) {
        const status = (e as { statusCode?: number })?.statusCode;
        if (status === 404 || status === 410) {
          await this.prisma.pushSubscription.deleteMany({ where: { id: sub.id } });
          return;
        }
        const msg = e instanceof Error ? e.message : String(e);
        if (attempt >= maxAttempts) {
          this.log.warn(`push failed for ${sub.endpoint} after ${attempt} attempts: ${msg}`);
          return;
        }
        this.log.debug(`push retry ${attempt}/${maxAttempts} for ${sub.endpoint}: ${msg}`);
        await new Promise((r) => setTimeout(r, 200 * attempt));
      }
    }
  }
}
