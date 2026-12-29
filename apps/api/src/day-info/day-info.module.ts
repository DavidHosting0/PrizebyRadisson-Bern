import { Module } from '@nestjs/common';
import { DayInfoController } from './day-info.controller';
import { DayInfoService } from './day-info.service';

@Module({
  controllers: [DayInfoController],
  providers: [DayInfoService],
})
export class DayInfoModule {}
