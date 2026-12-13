import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { PermissionCode, UserRole } from '@prisma/client';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { EventRadarService } from './event-radar.service';
import { OccupancyForecastService } from './occupancy-forecast.service';

@Controller('event-radar')
export class EventRadarController {
  constructor(
    private readonly radar: EventRadarService,
    private readonly occupancy: OccupancyForecastService,
  ) {}

  /** Events overlapping the Zurich dates from..to (YYYY-MM-DD, both included). */
  @Get('events')
  @RequirePermissions(PermissionCode.EVENT_RADAR_READ)
  events(@Query('from') from?: string, @Query('to') to?: string) {
    if (!from || !to) throw new BadRequestException('from und to sind nötig');
    return this.radar.listEvents(from, to);
  }

  @Get('sources')
  @RequirePermissions(PermissionCode.EVENT_RADAR_READ)
  async sources() {
    const [list, occupancy] = await Promise.all([this.radar.listSources(), this.occupancy.status()]);
    return { ...list, occupancy };
  }

  /** Newest EMMA occupancy reading per night in from..to (YYYY-MM-DD), with pickup. */
  @Get('occupancy')
  @RequirePermissions(PermissionCode.EVENT_RADAR_READ)
  occupancyOverview(@Query('from') from?: string, @Query('to') to?: string) {
    if (!from || !to) throw new BadRequestException('from und to sind nötig');
    return this.occupancy.overview(from, to);
  }

  /** All hourly readings of one night: booking curve and when rooms were booked. */
  @Get('occupancy/:date')
  @RequirePermissions(PermissionCode.EVENT_RADAR_READ)
  occupancyDay(@Param('date') date: string) {
    return this.occupancy.dayHistory(date);
  }

  /** Starts a scan in the background; the sources list shows when it is done. */
  @Post('admin/scan')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  scan(@Body() body: { sourceId?: string } = {}) {
    if (this.radar.isScanning()) return { started: false, scanning: true };
    void this.radar.scan(body?.sourceId).catch(() => undefined);
    return { started: true, scanning: true };
  }

  /** Starts the AI estimate of new and changed events (in the background). */
  @Post('admin/ai/analyse')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  analyse() {
    if (this.radar.isAiRunning()) return { started: false, running: true };
    return { started: this.radar.startAi(), running: true };
  }

  /** Reads the occupancy forecast from EMMA now (in the background). */
  @Post('admin/occupancy/capture')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  captureOccupancy() {
    if (this.occupancy.isRunning()) return { started: false, running: true };
    void this.occupancy.capture('manual');
    return { started: true, running: true };
  }

  @Patch('admin/sources/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  setEnabled(@Param('id') id: string, @Body() body: { enabled?: boolean }) {
    if (typeof body?.enabled !== 'boolean') throw new BadRequestException('enabled fehlt');
    return this.radar.setSourceEnabled(id, body.enabled);
  }
}
