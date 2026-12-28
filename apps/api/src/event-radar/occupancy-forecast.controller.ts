import { BadRequestException, Controller, Get, Post, Query } from '@nestjs/common';
import { PermissionCode } from '@prisma/client';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { OccupancyForecastService } from './occupancy-forecast.service';

/** Occupancy forecast page of reception and supervisors (same readings as the Event-Radar row). */
@Controller('occupancy-forecast')
@RequirePermissions(PermissionCode.OCCUPANCY_FORECAST_READ)
export class OccupancyForecastController {
  constructor(private readonly occupancy: OccupancyForecastService) {}

  /** Newest EMMA reading per night in from..to (YYYY-MM-DD, both included). */
  @Get()
  overview(@Query('from') from?: string, @Query('to') to?: string) {
    if (!from || !to) throw new BadRequestException('from und to sind nötig');
    return this.occupancy.overview(from, to);
  }

  /** Reads the forecast from EMMA now, in the background (read-only, at most every 2 minutes). */
  @Post('refresh')
  refresh() {
    return this.occupancy.refresh();
  }
}
