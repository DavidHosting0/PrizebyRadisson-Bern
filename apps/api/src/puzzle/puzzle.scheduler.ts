import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PuzzelSyncService } from './puzzel-sync.service';
import { safeErrorText } from './puzzel-sync-logic';

/**
 * Checks every minute whether a Puzzel sync is due. The interval is PUZZEL_SYNC_MINUTES
 * (default 5); it only runs when credentials are stored and PUZZEL_AUTO_SYNC is not "false".
 */
@Injectable()
export class PuzzleScheduler {
  private readonly log = new Logger(PuzzleScheduler.name);

  constructor(private readonly sync: PuzzelSyncService) {}

  @Cron('20 * * * * *')
  async scheduledSync() {
    try {
      await this.sync.runScheduled();
    } catch (e) {
      this.log.warn(`[Puzzel] Geplanter Sync nicht gestartet: ${safeErrorText(e)}`);
    }
  }
}
