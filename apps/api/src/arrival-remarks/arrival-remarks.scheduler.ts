import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ArrivalRemarksService } from './arrival-remarks.service';

@Injectable()
export class ArrivalRemarksScheduler {
  private readonly log = new Logger(ArrivalRemarksScheduler.name);

  constructor(private readonly remarks: ArrivalRemarksService) {}

  @Cron('15 * * * * *')
  async evaluate() {
    try {
      await this.remarks.evaluateWaiting();
    } catch (e) {
      this.log.warn(`Bemerkungen-KI: ${(e as Error).message}`);
    }
  }

  @Cron('0 40 4 * * *')
  async cleanUp() {
    try {
      await this.remarks.cleanUp();
    } catch (e) {
      this.log.warn(`Bemerkungen aufräumen: ${(e as Error).message}`);
    }
  }
}
