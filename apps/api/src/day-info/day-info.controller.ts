import { Controller, Get } from '@nestjs/common';
import type { DayInfoDto } from '@housekeeping/shared';
import { DayInfoService } from './day-info.service';

@Controller('day-info')
export class DayInfoController {
  constructor(private readonly dayInfo: DayInfoService) {}

  /** Any signed-in user: weather in Bern and the temperature of the Aare. */
  @Get()
  get(): Promise<DayInfoDto> {
    return this.dayInfo.get();
  }
}
