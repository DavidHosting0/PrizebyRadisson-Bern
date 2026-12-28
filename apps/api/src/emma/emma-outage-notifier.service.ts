import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { dateTimeFormat, NIGHT_AUDIT_TIMEZONE, shouldSuppressBackupForNightAudit } from '@housekeeping/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmmaService } from './emma.service';
import { reservationSyncFailingSince } from './reservation-sync-outage';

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

    const since = await reservationSyncFailingSince(this.prisma);
    if (!since) {
      if (await this.notifications.isEmmaOutageAnnounced()) await this.notifications.notifyEmmaRestored();
      return;
    }
    if (now.getTime() - since.getTime() < EMMA_OUTAGE_AFTER_MS) return;
    // A single failed attempt is not an outage yet.
    if (!(await this.failedAgainAfter(since))) return;
    // During the night audit EMMA is expected to be away for a while.
    if (shouldSuppressBackupForNightAudit(since.toISOString(), now)) return;
    if (await this.notifications.isEmmaOutageAnnounced()) return;
    await this.notifications.notifyEmmaDown(hotelTime.format(since));
  }

  private async failedAgainAfter(since: Date): Promise<boolean> {
    const count = await this.prisma.reservationSyncRun.count({
      where: { status: 'error', startedAt: { gt: since } },
    });
    return count > 0;
  }
}
