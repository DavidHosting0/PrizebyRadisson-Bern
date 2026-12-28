import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PushSubscription } from '@prisma/client';
import { AUTHENTICATED_USER_INCLUDE, toAuthenticatedUser } from '../auth/authenticated-user';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { PermissionsService } from '../permissions/permissions.service';
import { PrismaService } from '../prisma/prisma.service';

/** A push may wait a day for a phone that is off, and the person may answer it a day later. */
const VALID_MS = 48 * 60 * 60_000;

type Grant = {
  /** Method and path, e.g. "POST /service-requests/r1/claim". */
  allow: string[];
  device: string;
  user: string;
  notification: string;
  until: number;
};

/**
 * A push message has no login: the service worker cannot read the tokens of the website. So each
 * push brings a token of its own, "Authorization: Push <token>". It is good for the pictures and
 * the buttons of that one push, on that one device, and ends with a logout there.
 */
@Injectable()
export class PushTokens {
  private readonly key: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
    config: ConfigService,
  ) {
    // A key of its own, so a push token can never pass as a login token or the other way round.
    this.key = createHmac('sha256', config.getOrThrow<string>('jwt.accessSecret')).update('push token').digest();
  }

  create(device: Pick<PushSubscription, 'id' | 'userId'>, notification: string, allow: string[], now = Date.now()): string {
    const grant: Grant = { allow, device: device.id, user: device.userId, notification, until: now + VALID_MS };
    const text = Buffer.from(JSON.stringify(grant)).toString('base64url');
    return `${text}.${this.sign(text).toString('base64url')}`;
  }

  /** Who sends this request, or an error if the token is not good for exactly this one. */
  async userFor(token: string, request: string, now = Date.now()): Promise<AuthenticatedUser> {
    const grant = this.read(token);
    if (!grant || grant.until < now || !grant.allow.includes(request)) throw new UnauthorizedException();
    const device = await this.prisma.pushSubscription.findFirst({
      where: { id: grant.device, userId: grant.user, user: { isActive: true } },
      include: { user: { include: AUTHENTICATED_USER_INCLUDE } },
    });
    if (!device) throw new UnauthorizedException();
    if (!request.startsWith('GET ')) {
      // Whoever answers a notification has read it.
      await this.prisma.notification.updateMany({
        where: { id: grant.notification, userId: grant.user, readAt: null },
        data: { readAt: new Date(now) },
      });
    }
    return toAuthenticatedUser(device.user, this.permissions, device.sessionId ?? undefined);
  }

  private read(token: string): Grant | null {
    const [text, signature] = token.split('.');
    if (!text || !signature) return null;
    const given = Buffer.from(signature, 'base64url');
    const right = this.sign(text);
    if (given.length !== right.length || !timingSafeEqual(given, right)) return null;
    return JSON.parse(Buffer.from(text, 'base64url').toString()) as Grant;
  }

  private sign(text: string): Buffer {
    return createHmac('sha256', this.key).update(text).digest();
  }
}
