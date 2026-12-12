import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ArrivalCheckService } from './arrival-check.service';

/**
 * Day-long arrival check: every 3 minutes, 30 seconds after the EMMA
 * reservation sync (EMMA_RESERVATION_SYNC_CRON), new bookings on the arrivals
 * list are added to the watching run. ARRIVAL_CHECK_DAYLONG=false switches it off.
 */
@Injectable()
export class ArrivalCheckScheduler {
  private readonly logger = new Logger(ArrivalCheckScheduler.name);

  constructor(private readonly arrivalCheck: ArrivalCheckService) {}

  @Cron(process.env.ARRIVAL_CHECK_WATCH_CRON ?? '30 */3 * * * *')
  async runDaylongCheck() {
    try {
      await this.arrivalCheck.runWatchTick();
    } catch (err) {
      this.logger.warn(`Day-long arrival check failed: ${(err as Error).message}`);
    }
  }
}
