import { Module } from '@nestjs/common';
import { EmmaModule } from '../emma/emma.module';
import { EventRadarAiService } from './event-radar-ai.service';
import { EventRadarController } from './event-radar.controller';
import { EventRadarScheduler } from './event-radar.scheduler';
import { EventRadarService } from './event-radar.service';
import { OccupancyForecastController } from './occupancy-forecast.controller';
import { OccupancyForecastScheduler } from './occupancy-forecast.scheduler';
import { OccupancyForecastService } from './occupancy-forecast.service';

@Module({
  imports: [EmmaModule],
  controllers: [EventRadarController, OccupancyForecastController],
  providers: [EventRadarService, EventRadarAiService, EventRadarScheduler, OccupancyForecastService, OccupancyForecastScheduler],
})
export class EventRadarModule {}
