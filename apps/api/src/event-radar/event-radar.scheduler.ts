import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { EventRadarService } from './event-radar.service';

/** Scans all sources every 6 hours; right after start when the last scan is older than that. */
@Injectable()
export class EventRadarScheduler implements OnApplicationBootstrap {
  private readonly log = new Logger(EventRadarScheduler.name);

  constructor(private readonly radar: EventRadarService) {}

  onApplicationBootstrap() {
    setTimeout(() => {
      void this.scanIfStale();
    }, 60_000).unref();
  }

  private async scanIfStale() {
    try {
      const last = await this.radar.lastScanAt();
      if (last && Date.now() - last.getTime() < 6 * 3_600_000) return;
      await this.radar.scan();
    } catch (e) {
      this.log.warn(`Event-Radar start scan: ${(e as Error).message}`);
    }
  }

  @Cron('0 17 */6 * * *')
  async scheduledScan() {
    try {
      await this.radar.scan();
    } catch (e) {
      this.log.warn(`Event-Radar cron: ${(e as Error).message}`);
    }
  }
}
