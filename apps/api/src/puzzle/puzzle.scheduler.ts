import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PuzzelSyncService } from './puzzel-sync.service';
import { safeErrorText } from './puzzel-sync-logic';

/** Sync with Puzzel every 15 minutes when credentials are stored and PUZZEL_AUTO_SYNC is not "false". */
@Injectable()
export class PuzzleScheduler {
  private readonly log = new Logger(PuzzleScheduler.name);

  constructor(private readonly sync: PuzzelSyncService) {}

  @Cron('0 */15 * * * *')
  async scheduledSync() {
    try {
      await this.sync.runScheduled();
    } catch (e) {
      this.log.warn(`[Puzzel] Geplanter Sync nicht gestartet: ${safeErrorText(e)}`);
    }
  }
}
