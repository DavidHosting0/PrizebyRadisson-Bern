import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { PermissionCode, User } from '@prisma/client';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { CheckInListTab } from '@housekeeping/shared';
import { ArrivalRemarksService } from '../arrival-remarks/arrival-remarks.service';
import { ArrivalCheckService } from './arrival-check.service';
import { MorningBriefService } from './morning-brief.service';
import { CreateArrivalCheckRunDto } from './dto/create-arrival-check-run.dto';

@Controller('arrival-check')
export class ArrivalCheckController {
  constructor(
    private readonly arrivalCheck: ArrivalCheckService,
    private readonly morningBrief: MorningBriefService,
    private readonly remarks: ArrivalRemarksService,
  ) {}

  @Get('arrivals')
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  listArrivals(
    @Query('tab') tab: CheckInListTab = 'arrivals',
    @Query('q') q?: string,
    @Query('hotelId') hotelId?: string,
  ) {
    const normalized =
      tab === 'queue' || tab === 'checkInsDone' || tab === 'arrivals' ? tab : 'arrivals';
    return this.arrivalCheck.listCheckInTab(normalized, q, hotelId);
  }

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  syncArrivals(@Query('date') date?: string) {
    return this.arrivalCheck.syncArrivals(date);
  }

  @Post('runs')
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  createRun(@Body() dto: CreateArrivalCheckRunDto, @CurrentUser() user: User) {
    return this.arrivalCheck.createRun(
      user,
      dto.reservationIds,
      dto.hotelId,
      dto.forceRerun === true,
    );
  }

  /** Morning post for hotelkit: EMMA House Status Dashboard figures + today's shift plan. */
  @Get('morning-brief')
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  getMorningBrief() {
    return this.morningBrief.getBrief();
  }

  @Get('runs')
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  listRuns() {
    return this.arrivalCheck.listRuns();
  }

  /** The run that currently adds new bookings until the night audit: `{ run: null }` if none. */
  @Get('watch')
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  async getWatchingRun(@Query('hotelId') hotelId?: string) {
    return { run: await this.arrivalCheck.getWatchingRun(hotelId) };
  }

  @Post('runs/:id/stop-watch')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  stopWatch(@Param('id') id: string) {
    return this.arrivalCheck.stopWatch(id);
  }

  @Get('runs/:id')
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  getRun(@Param('id') id: string) {
    return this.arrivalCheck.getRun(id);
  }

  @Post('runs/:id/execute')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  executeRun(@Param('id') id: string) {
    return this.arrivalCheck.executeRun(id);
  }

  @Post('runs/:id/retry-failed')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  retryFailed(@Param('id') id: string) {
    return this.arrivalCheck.retryFailedItems(id);
  }

  @Post('runs/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  cancelRun(@Param('id') id: string) {
    return this.arrivalCheck.cancelRun(id);
  }

  /** Open manual cases for the start page (from all runs, also automatic ones). */
  @Get('manual-cases')
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  listOpenManualCases(@Query('hotelId') hotelId?: string) {
    return this.arrivalCheck.listOpenManualCases(hotelId);
  }

  /** Remarks that still wait for the AI, and why. */
  @Get('remarks-status')
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  getRemarksStatus() {
    return this.remarks.status();
  }

  /** "Erledigt": handled by hand in EMMA, the case disappears for everyone. */
  @Post('manual-cases/:itemId/resolve')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.ARRIVAL_CHECK)
  resolveManualCase(@Param('itemId') itemId: string, @CurrentUser() user: User) {
    return this.arrivalCheck.resolveManualCase(itemId, user);
  }
}
