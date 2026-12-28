import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { ServiceRequestsService } from './service-requests.service';

@Injectable()
export class ServiceRequestsScheduler {
  private readonly log = new Logger(ServiceRequestsScheduler.name);

  constructor(private readonly requests: ServiceRequestsService) {}

  @Interval(30_000)
  async remindUnclaimedUrgent() {
    try {
      await this.requests.remindUnclaimedUrgent();
    } catch (e) {
      this.log.warn(`Reminder for urgent requests failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
