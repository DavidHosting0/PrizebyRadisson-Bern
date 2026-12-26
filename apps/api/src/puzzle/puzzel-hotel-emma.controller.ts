import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateHotelEmmaDto } from './dto/update-hotel-emma.dto';
import { PuzzelDraftService } from './puzzel-draft.service';
import { PuzzelHotelEmmaService } from './puzzel-hotel-emma.service';

/** Admin → Puzzel: the EMMA sign-ins of the hotels other than Bern. Only for admins, and never with a password in the answer. */
@Controller('puzzle/hotel-emma')
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN)
export class PuzzelHotelEmmaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hotels: PuzzelHotelEmmaService,
    private readonly drafts: PuzzelDraftService,
  ) {}

  @Get()
  list() {
    return this.hotels.list();
  }

  @Patch(':teamId')
  async save(@Param('teamId') teamId: string, @Body() dto: UpdateHotelEmmaDto) {
    if (await this.hotels.save(teamId, dto)) {
      // Another hotel in EMMA: the reservations found so far are not its.
      const tickets = await this.prisma.puzzelTicket.findMany({ where: { teamId }, select: { id: true } });
      await this.drafts.forgetReservations(tickets.map((t) => t.id));
    }
    return this.hotels.list();
  }

  @Delete(':teamId')
  async remove(@Param('teamId') teamId: string) {
    await this.hotels.remove(teamId);
    return this.hotels.list();
  }

  /** Sign in now and look into the hotel, only reading. */
  @Post(':teamId/test')
  @HttpCode(HttpStatus.OK)
  async test(@Param('teamId') teamId: string) {
    const result = await this.hotels.test(teamId);
    return { ...result, hotels: await this.hotels.list() };
  }
}
