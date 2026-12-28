import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { dateTimeFormat, NIGHT_AUDIT_TIMEZONE, shouldSuppressBackupForNightAudit } from '@housekeeping/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmmaService } from './emma.service';

const hotelTime = dateTimeFormat('de-CH', { timeZone: NIGHT_AUDIT_TIMEZONE, hour: '2-digit', minute: '2-digit' });

/** Shorter hiccups are not worth waking somebody. */
export const EMMA_OUTAGE_AFTER_MS = 10 * 60_000;

/**
 * Tells the admins when reservations stop arriving from EMMA, and again when they are back.
 *
 * Only the reservation sync counts. The red bar at reception also appears when EMMA refuses the
 * status of a single room; that stays open for half an hour although EMMA itself is working.
 */
@Injectable()
export class EmmaOutageNotifierService {
  private readonly log = new Logger(EmmaOutageNotifierService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emma: EmmaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Interval(60_000)
  async run() {
    try {
      await this.check();
    } catch (e) {
      this.log.warn(`EMMA outage check failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async check(now = new Date()) {
    // Switched off by an admin or without a login: nothing is expected to arrive.
    if (!(await this.emma.isReady())) return;

    const failing = await this.failingSince();
    if (!failing) {
      if (await this.notifications.isEmmaOutageAnnounced()) await this.notifications.notifyEmmaRestored();
      return;
    }
    if (failing.attempts < 2 || now.getTime() - failing.since.getTime() < EMMA_OUTAGE_AFTER_MS) return;
    // During the night audit EMMA is expected to be away for a while.
    if (shouldSuppressBackupForNightAudit(failing.since.toISOString(), now)) return;
    if (await this.notifications.isEmmaOutageAnnounced()) return;
    await this.notifications.notifyEmmaDown(hotelTime.format(failing.since));
  }

  /** The failed attempts since the last one that worked. A sync that is still running does not count. */
  private async failingSince(): Promise<{ since: Date; attempts: number } | null> {
    const lastOk = await this.prisma.reservationSyncRun.findFirst({
      where: { status: 'ok' },
      orderBy: { startedAt: 'desc' },
      select: { startedAt: true },
    });
    const failed = {
      status: 'error',
      ...(lastOk ? { startedAt: { gt: lastOk.startedAt } } : {}),
    };
    const [first, attempts] = await Promise.all([
      this.prisma.reservationSyncRun.findFirst({
        where: failed,
        orderBy: { startedAt: 'asc' },
        select: { startedAt: true },
      }),
      this.prisma.reservationSyncRun.count({ where: failed }),
    ]);
    return first ? { since: first.startedAt, attempts } : null;
  }
}
