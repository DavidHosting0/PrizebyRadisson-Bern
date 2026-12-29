import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { OpenBalanceService } from './open-balance.service';
import { ReservationsService } from './reservations.service';
import { RoomAutoAssignService } from './room-auto-assign.service';

@Injectable()
export class ReservationsScheduler {
  private readonly logger = new Logger(ReservationsScheduler.name);

  constructor(
    private readonly reservations: ReservationsService,
    private readonly openBalances: OpenBalanceService,
    private readonly roomAutoAssign: RoomAutoAssignService,
  ) {}

  @Cron(process.env.EMMA_RESERVATION_SYNC_CRON ?? '0 */3 * * * *')
  async runScheduledReservationSync() {
    let synced = false;
    try {
      synced = await this.reservations.runBackgroundSync('cron');
    } catch (err) {
      this.logger.warn(`Scheduled reservation sync failed: ${(err as Error).message}`);
    }
    // Only while EMMA answers: during an outage this would be one more sign-in attempt every time.
    if (!synced) return;
    try {
      await this.openBalances.refresh();
    } catch (err) {
      this.logger.warn(`Open balances not updated: ${(err as Error).message}`);
    }
  }

  /** Rooms for arriving guests. Half a minute off, so the syncs on the full minute are through. */
  @Cron(process.env.EMMA_ROOM_AUTO_ASSIGN_CRON ?? '40 */5 * * * *')
  async runRoomAutoAssign() {
    await this.roomAutoAssign.run();
  }

  /** Nightly purge of old reservation snapshots (default 03:15). */
  @Cron(process.env.EMMA_RESERVATION_PURGE_CRON ?? '0 15 3 * * *')
  async runRetentionPurge() {
    const days = parseInt(process.env.EMMA_RESERVATION_RETENTION_DAYS ?? '730', 10);
    try {
      await this.reservations.purgeExpired(days);
      await this.roomAutoAssign.purge();
    } catch (err) {
      this.logger.warn(`Reservation retention purge failed: ${(err as Error).message}`);
    }
  }
}
