import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { PermissionCode, UserRole } from '@prisma/client';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { EventRadarService } from './event-radar.service';

@Controller('event-radar')
export class EventRadarController {
  constructor(private readonly radar: EventRadarService) {}

  /** Events overlapping the Zurich dates from..to (YYYY-MM-DD, both included). */
  @Get('events')
  @RequirePermissions(PermissionCode.EVENT_RADAR_READ)
  events(@Query('from') from?: string, @Query('to') to?: string) {
    if (!from || !to) throw new BadRequestException('from und to sind nötig');
    return this.radar.listEvents(from, to);
  }

  @Get('sources')
  @RequirePermissions(PermissionCode.EVENT_RADAR_READ)
  sources() {
    return this.radar.listSources();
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

  @Patch('admin/sources/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  setEnabled(@Param('id') id: string, @Body() body: { enabled?: boolean }) {
    if (typeof body?.enabled !== 'boolean') throw new BadRequestException('enabled fehlt');
    return this.radar.setSourceEnabled(id, body.enabled);
  }
}
