import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { occupancyForecastEnabled, OccupancyForecastService } from './occupancy-forecast.service';

/**
 * Reads the EMMA occupancy forecast every hour at :07:30 (away from the 3- and 5-minute EMMA
 * syncs) and once shortly after start when the last good read is older than 50 minutes.
 */
@Injectable()
export class OccupancyForecastScheduler implements OnApplicationBootstrap {
  private readonly log = new Logger(OccupancyForecastScheduler.name);

  constructor(private readonly occupancy: OccupancyForecastService) {}

  onApplicationBootstrap() {
    if (!occupancyForecastEnabled()) return;
    setTimeout(() => {
      void this.readIfStale();
    }, 120_000).unref();
  }

  private async readIfStale() {
    try {
      const last = await this.occupancy.lastSuccessAt();
      if (last && Date.now() - last.getTime() < 50 * 60_000) return;
      await this.occupancy.capture('boot');
    } catch (e) {
      this.log.warn(`Occupancy start read: ${(e as Error).message}`);
    }
  }

  @Cron(process.env.OCCUPANCY_FORECAST_CRON ?? '30 7 * * * *')
  async hourly() {
    if (!occupancyForecastEnabled()) return;
    await this.occupancy.capture('cron');
  }

  @Cron('0 40 3 * * *')
  async purge() {
    try {
      await this.occupancy.purge();
    } catch (e) {
      this.log.warn(`Occupancy purge: ${(e as Error).message}`);
    }
  }
}
