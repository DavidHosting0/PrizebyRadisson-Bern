import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { PermissionCode } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { RoomHoldInputDto } from './dto/room-hold.dto';
import { RoomHoldsService } from './room-holds.service';

/** Rooms and floors the front office keeps empty for a while. */
@Controller('room-holds')
export class RoomHoldsController {
  constructor(private readonly holds: RoomHoldsService) {}

  @Get()
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  list(@Query('hotelId') hotelId?: string) {
    return this.holds.list(hotelId);
  }

  /** Read-only, but the rooms do not fit into a query string. */
  @Post('conflicts')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  conflicts(@Body() dto: RoomHoldInputDto, @Query('hotelId') hotelId?: string) {
    return this.holds.conflicts(toInput(dto), hotelId);
  }

  @Post()
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  create(
    @Body() dto: RoomHoldInputDto,
    @CurrentUser() user: AuthenticatedUser,
    @Query('hotelId') hotelId?: string,
  ) {
    return this.holds.create(toInput(dto), user.id, hotelId);
  }

  @Patch(':id')
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  update(@Param('id') id: string, @Body() dto: RoomHoldInputDto) {
    return this.holds.update(id, toInput(dto));
  }

  @Delete(':id')
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  remove(@Param('id') id: string) {
    return this.holds.remove(id);
  }
}

function toInput(dto: RoomHoldInputDto) {
  return { ...dto, allowDepartureOnFirstDay: dto.allowDepartureOnFirstDay === true };
}
