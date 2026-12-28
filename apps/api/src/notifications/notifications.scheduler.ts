import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { NotificationsService } from './notifications.service';

@Injectable()
export class NotificationsScheduler {
  private readonly log = new Logger(NotificationsScheduler.name);

  constructor(private readonly notifications: NotificationsService) {}

  @Cron('50 3 * * *', { timeZone: 'Europe/Zurich' })
  async removeOld() {
    try {
      const removed = await this.notifications.removeOld();
      if (removed > 0) this.log.log(`${removed} old notifications removed`);
    } catch (e) {
      this.log.warn(`Removing old notifications failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
