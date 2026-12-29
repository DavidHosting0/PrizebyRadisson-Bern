import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Param, Post, Query, UseGuards } from '@nestjs/common';
import { PermissionCode, UserRole } from '@prisma/client';
import { PRIZE_PANEL_VERSION_HEADER, type ReservationTab } from '@housekeeping/shared';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { isExtensionOrigin } from '../common/extension-origin';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { MoveFolioChargeDto } from './dto/move-folio-charge.dto';
import { ReservationsAnalyticsService } from './reservations-analytics.service';
import { ReservationsService } from './reservations.service';
import { AcceptRoomSuggestionDto } from './dto/accept-room-suggestion.dto';
import { AcceptRoomSuggestionsDto } from './dto/accept-room-suggestions.dto';
import { EmmaRoomsDto } from './dto/emma-rooms.dto';
import { ReleaseRoomAssignmentsDto } from './dto/release-room-assignments.dto';
import { ShiftRoomSuggestionDto } from './dto/shift-room-suggestion.dto';
import { ChangeRoomAutoAssignDto, KeepRoomDto } from './dto/room-auto-assign.dto';
import { RoomAutoAssignService } from './room-auto-assign.service';
import { RoomSuggestionService, type RoomSuggestionListItem } from './room-suggestion.service';

/** Headers of a request that may come from an extension in EMMA. */
type PanelHeaders = Record<string, string | undefined>;

/**
 * Extensions from before the automatic assignment could write over a room or give one to a guest who
 * is just checking in. They get no suggestions, so they have nothing to assign.
 */
function isOutdatedPanel(headers: PanelHeaders): boolean {
  return !headers[PRIZE_PANEL_VERSION_HEADER] && isExtensionOrigin(headers.origin ?? '');
}

@Controller('reservations')
export class ReservationsController {
  constructor(
    private readonly reservations: ReservationsService,
    private readonly analytics: ReservationsAnalyticsService,
    private readonly roomSuggestions: RoomSuggestionService,
    private readonly roomAutoAssign: RoomAutoAssignService,
  ) {}

  @Get('analytics/timeline')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  analyticsTimeline(@Query('date') date?: string) {
    return this.analytics.timeline(date);
  }

  @Get('analytics/check-in-rate')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  analyticsCheckInRate(
    @Query('date') date?: string,
    @Query('bucketMinutes') bucketMinutes?: string,
  ) {
    const bucket = bucketMinutes ? parseInt(bucketMinutes, 10) : 15;
    return this.analytics.checkInRate(date, Number.isFinite(bucket) ? bucket : 15);
  }

  @Get('analytics/daily-summary')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  analyticsDailySummary(@Query('from') from?: string, @Query('to') to?: string) {
    return this.analytics.dailySummary(from, to);
  }

  @Get('analytics/breakdown')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  analyticsBreakdown(@Query('date') date?: string) {
    return this.analytics.breakdown(date);
  }

  @Get()
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  list(
    @Query('tab') tab: ReservationTab = 'arrivals',
    @Query('date') date?: string,
    @Query('q') q?: string,
    @Query('hotelId') hotelId?: string,
    @Query('limit') limit?: string,
  ) {
    const normalized =
      tab === 'queue' || tab === 'inhouse' || tab === 'arrivals' || tab === 'checkInsDone' || tab === 'all'
        ? tab
        : 'arrivals';
    const parsedLimit = limit != null && limit !== '' ? parseInt(limit, 10) : undefined;
    return this.reservations.list({
      tab: normalized,
      date,
      q,
      hotelId,
      limit: parsedLimit != null && Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    });
  }

  @Get('overview')
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  overview(@Query('hotelId') hotelId?: string) {
    return this.reservations.overview(hotelId);
  }

  @Get('sync-status')
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  syncStatus() {
    return this.reservations.syncStatus();
  }

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_SYNC)
  sync(@Query('date') date?: string) {
    return this.reservations.syncFromEmma(date);
  }

  @Post(':reservationId/fetch-detail')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_SYNC)
  fetchDetail(@Param('reservationId') reservationId: string, @Query('hotelId') hotelId?: string) {
    return this.reservations.fetchDetailFromEmma(reservationId, hotelId);
  }

  @Post(':reservationId/fetch-folio')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_SYNC)
  fetchFolio(@Param('reservationId') reservationId: string, @Query('hotelId') hotelId?: string) {
    return this.reservations.fetchFolioFromEmma(reservationId, hotelId);
  }

  @Post(':reservationId/move-folio-charge')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_SYNC)
  moveFolioCharge(
    @Param('reservationId') reservationId: string,
    @Body() dto: MoveFolioChargeDto,
  ) {
    return this.reservations.moveFolioChargeFromEmma(reservationId, dto);
  }

  private async roomPlan(
    headers: PanelHeaders,
    plan: Promise<{ items: RoomSuggestionListItem[] }>,
    hotelId: string | undefined,
  ) {
    const { items } = await plan;
    if (isOutdatedPanel(headers)) return { items: [] };
    return { items, auto: await this.roomAutoAssign.overview(hotelId) };
  }

  @Get('room-suggestions')
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  listRoomSuggestions(@Headers() headers: PanelHeaders, @Query('hotelId') hotelId?: string) {
    return this.roomPlan(headers, this.roomSuggestions.list(hotelId), hotelId);
  }

  @Post('room-suggestions/unassigned')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  noteRoomsUnassigned(
    @Headers() headers: PanelHeaders,
    @Body() _dto: ReleaseRoomAssignmentsDto,
    @Query('hotelId') hotelId?: string,
  ) {
    return this.roomPlan(headers, this.roomSuggestions.noteEmmaUnassigned(hotelId), hotelId);
  }

  @Post('room-suggestions/emma-rooms')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  applyEmmaRooms(
    @Headers() headers: PanelHeaders,
    @Body() dto: EmmaRoomsDto,
    @Query('hotelId') hotelId?: string,
  ) {
    return this.roomPlan(headers, this.roomSuggestions.applyEmmaRooms(dto.rooms, hotelId, dto.refused), hotelId);
  }

  @Post('room-suggestions/accept')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  acceptRoomSuggestions(
    @Headers() headers: PanelHeaders,
    @Body() dto: AcceptRoomSuggestionsDto,
    @Query('hotelId') hotelId?: string,
  ) {
    return this.roomPlan(headers, this.roomSuggestions.acceptMany(dto.items, hotelId), hotelId);
  }

  /** Switches the automatic assignment on or off. */
  @Post('room-suggestions/auto')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  async changeRoomAutoAssign(
    @Headers() headers: PanelHeaders,
    @Body() dto: ChangeRoomAutoAssignDto,
    @CurrentUser() user: AuthenticatedUser,
    @Query('hotelId') hotelId?: string,
  ) {
    await this.roomAutoAssign.change(dto, user.id);
    return this.roomPlan(headers, this.roomSuggestions.list(hotelId), hotelId);
  }

  /** A room the server gave stays with the guest, or may change again. */
  @Post(':reservationId/room-suggestion/keep')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  async keepRoom(
    @Param('reservationId') reservationId: string,
    @Headers() headers: PanelHeaders,
    @Body() dto: KeepRoomDto,
    @CurrentUser() user: AuthenticatedUser,
    @Query('hotelId') hotelId?: string,
  ) {
    await this.roomAutoAssign.keep(reservationId, dto.roomNumber, dto.keep, user.id, hotelId);
    return this.roomPlan(headers, this.roomSuggestions.list(hotelId), hotelId);
  }

  /** Gives, changes and changes back the room of one guest in EMMA, before the automatic start. */
  @Post(':reservationId/room-suggestion/auto-test')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  testRoomAutoAssign(@Param('reservationId') reservationId: string, @Query('hotelId') hotelId?: string) {
    return this.roomAutoAssign.test(reservationId, hotelId);
  }

  @Post(':reservationId/room-suggestion/accept')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  acceptRoomSuggestion(
    @Param('reservationId') reservationId: string,
    @Body() dto: AcceptRoomSuggestionDto,
    @Query('hotelId') hotelId?: string,
  ) {
    return this.roomSuggestions.accept(reservationId, dto.roomNumber, hotelId);
  }

  @Post(':reservationId/room-suggestion/shift')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  shiftRoomSuggestion(
    @Param('reservationId') reservationId: string,
    @Headers() headers: PanelHeaders,
    @Body() dto: ShiftRoomSuggestionDto,
    @Query('hotelId') hotelId?: string,
  ) {
    if (isOutdatedPanel(headers)) return { suggestion: null };
    return this.roomSuggestions.shift(reservationId, dto.direction, hotelId);
  }

  @Post(':reservationId/room-suggestion/arriving-now')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  arrivingNowRoomSuggestion(
    @Param('reservationId') reservationId: string,
    @Headers() headers: PanelHeaders,
    @Query('hotelId') hotelId?: string,
  ) {
    if (isOutdatedPanel(headers)) return { suggestion: null };
    return this.roomSuggestions.arrivingNow(reservationId, hotelId);
  }

  @Get(':reservationId/room-suggestion')
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  roomSuggestion(
    @Param('reservationId') reservationId: string,
    @Headers() headers: PanelHeaders,
    @Query('hotelId') hotelId?: string,
  ) {
    if (isOutdatedPanel(headers)) return { suggestion: null };
    return this.roomSuggestions.suggest(reservationId, hotelId);
  }

  @Get(':reservationId')
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  detail(@Param('reservationId') reservationId: string, @Query('hotelId') hotelId?: string) {
    return this.reservations.findOne(reservationId, hotelId);
  }
}
