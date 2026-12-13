import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { MonitorMapService } from './monitor-map.service';
import { VehiclesService } from './vehicles/vehicles.service';

@Injectable()
export class MonitorMapScheduler {
  private readonly log = new Logger(MonitorMapScheduler.name);

  constructor(
    private readonly monitorMap: MonitorMapService,
    private readonly vehicles: VehiclesService,
  ) {}

  @Cron('0 */5 * * * *')
  async syncFeeds() {
    try {
      await this.monitorMap.syncFeeds();
    } catch (e) {
      this.log.warn(`Feed sync cron: ${(e as Error).message}`);
    }
  }

  @Cron('*/30 * * * * *')
  async refreshAviation() {
    try {
      await this.monitorMap.refreshAviation();
    } catch (e) {
      this.log.warn(`Aviation cron: ${(e as Error).message}`);
    }
  }

  /** opentransportdata.swiss publishes a new timetable twice a week; a check is one small request. */
  @Cron('0 20 */6 * * *')
  async refreshTimetable() {
    try {
      await this.vehicles.refreshTimetableIfActive();
    } catch (e) {
      this.log.warn(`Timetable cron: ${(e as Error).message}`);
    }
  }
}
