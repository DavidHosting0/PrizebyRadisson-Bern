import { Module } from '@nestjs/common';
import { EventRadarController } from './event-radar.controller';
import { EventRadarScheduler } from './event-radar.scheduler';
import { EventRadarService } from './event-radar.service';

@Module({
  controllers: [EventRadarController],
  providers: [EventRadarService, EventRadarScheduler],
})
export class EventRadarModule {}
