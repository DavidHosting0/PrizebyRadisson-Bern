import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PermissionCode, UserRole } from '@prisma/client';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { MonitorMapService } from './monitor-map.service';
import { TransitService } from './transit/transit.service';
import { TrafficService } from './traffic/traffic.service';
import { VehiclesService } from './vehicles/vehicles.service';

@Controller('monitor-map')
export class MonitorMapController {
  constructor(
    private readonly monitorMap: MonitorMapService,
    private readonly transit: TransitService,
    private readonly vehicles: VehiclesService,
    private readonly traffic: TrafficService,
  ) {}

  @Get('snapshot')
  @RequirePermissions(PermissionCode.MONITOR_MAP_READ)
  snapshot() {
    return this.monitorMap.getSnapshot();
  }

  /** Departures around the hotel and public transport disruptions near Bern. */
  @Get('transit')
  @RequirePermissions(PermissionCode.MONITOR_MAP_READ)
  transitStatus() {
    return this.transit.getTransit();
  }

  /** Buses, trams and trains near Bern, positions computed from timetable and delays. */
  @Get('vehicles')
  @RequirePermissions(PermissionCode.MONITOR_MAP_READ)
  vehiclePositions() {
    return this.vehicles.getVehicles();
  }

  /** Road traffic around Bern from ASTRA: traffic messages and counters. */
  @Get('traffic')
  @RequirePermissions(PermissionCode.MONITOR_MAP_READ)
  roadTraffic() {
    return this.traffic.getTraffic();
  }

  /** Stations and stops in the Bern area, from the timetable. */
  @Get('stops')
  @RequirePermissions(PermissionCode.MONITOR_MAP_READ)
  stations() {
    return this.vehicles.getStations();
  }

  /** Next departures at one station (UIC number), with delays where known. */
  @Get('stops/:id')
  @RequirePermissions(PermissionCode.MONITOR_MAP_READ)
  stationBoard(@Param('id') id: string) {
    return this.vehicles.getStationBoard(id);
  }

  @Get('admin/status')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  adminStatus() {
    return this.monitorMap.getAdminStatus();
  }

  @Get('admin/feeds')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  listFeeds() {
    return this.monitorMap.listFeedSources();
  }

  @Post('admin/feeds')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  createFeed(
    @Body()
    body: { kind: 'NEWS' | 'POLICE'; name: string; feedUrl: string; enabled?: boolean },
  ) {
    return this.monitorMap.createFeedSource(body);
  }

  @Patch('admin/feeds/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  updateFeed(
    @Param('id') id: string,
    @Body() body: { name?: string; feedUrl?: string; enabled?: boolean },
  ) {
    return this.monitorMap.updateFeedSource(id, body);
  }

  @Delete('admin/feeds/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  deleteFeed(@Param('id') id: string) {
    return this.monitorMap.deleteFeedSource(id);
  }

  @Post('admin/sync')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async syncNow() {
    const result = await this.monitorMap.syncFeeds();
    await this.monitorMap.refreshAviation().catch(() => undefined);
    return { ok: true, ...result };
  }
}
