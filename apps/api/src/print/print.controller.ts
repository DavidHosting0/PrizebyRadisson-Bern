import { Body, Controller, Delete, Get, HttpCode, Param, ParseEnumPipe, Patch, Post, Put, Res, UseGuards } from '@nestjs/common';
import { PermissionCode, UserRole } from '@prisma/client';
import { AUTOMATIC_PRINT_KINDS, type AutomaticPrintKind } from '@housekeeping/shared';
import type { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { PrintJobsService } from './print-jobs.service';
import { PrintStationsService } from './print-stations.service';
import { ChooseAutomaticPrinterDto, CreateStationDto, PrintRegistrationCardDto, UpdatePrinterDto } from './print.dto';
import { RegistrationCardService } from './registration-card.service';

/** The card shows ID number and date of birth, so it is for the reception only, not for supervisors. */
@Controller('print')
@UseGuards(RolesGuard)
@Roles(UserRole.RECEPTION, UserRole.ADMIN)
export class PrintController {
  constructor(
    private readonly cards: RegistrationCardService,
    private readonly jobs: PrintJobsService,
    private readonly stations: PrintStationsService,
  ) {}

  @Get('registration-card/:reservationId')
  @RequirePermissions(PermissionCode.PRINT_DOCUMENTS, PermissionCode.RESERVATIONS_READ)
  async registrationCard(@Param('reservationId') reservationId: string, @Res() res: Response) {
    const file = await this.cards.pdf(reservationId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${file.filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    if (file.storedAt) {
      res.setHeader('X-Stored-Data-At', file.storedAt.toISOString());
      res.setHeader('Access-Control-Expose-Headers', 'X-Stored-Data-At');
    }
    res.send(file.body);
  }

  @Get('printers')
  @RequirePermissions(PermissionCode.PRINT_DOCUMENTS)
  printers() {
    return this.stations.options();
  }

  @Post('jobs/registration-card')
  @RequirePermissions(PermissionCode.PRINT_DOCUMENTS, PermissionCode.RESERVATIONS_READ)
  printRegistrationCard(@Body() dto: PrintRegistrationCardDto, @CurrentUser() user: AuthenticatedUser) {
    return this.jobs.printRegistrationCard(dto.printerId, dto.reservationId, user.id);
  }

  @Get('jobs/:id')
  @RequirePermissions(PermissionCode.PRINT_DOCUMENTS)
  job(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.jobs.get(id, user);
  }

  @Get('jobs')
  @Roles(UserRole.ADMIN)
  recentJobs() {
    return this.jobs.recent();
  }

  @Get('stations')
  @Roles(UserRole.ADMIN)
  listStations() {
    return this.stations.list();
  }

  @Post('stations')
  @Roles(UserRole.ADMIN)
  createStation(@Body() dto: CreateStationDto) {
    return this.stations.create(dto.name);
  }

  @Post('stations/:id/pairing-code')
  @Roles(UserRole.ADMIN)
  newPairingCode(@Param('id') id: string) {
    return this.stations.newCode(id);
  }

  /** For the file on the USB stick that sets up the computer. */
  @Post('stations/:id/stick-code')
  @Roles(UserRole.ADMIN)
  newStickCode(@Param('id') id: string) {
    return this.stations.newCode(id, true);
  }

  @Delete('stations/:id')
  @HttpCode(204)
  @Roles(UserRole.ADMIN)
  removeStation(@Param('id') id: string) {
    return this.stations.remove(id);
  }

  @Patch('printers/:id')
  @HttpCode(204)
  @Roles(UserRole.ADMIN)
  updatePrinter(@Param('id') id: string, @Body() dto: UpdatePrinterDto) {
    return this.stations.updatePrinter(id, dto);
  }

  /** Printers for the documents the server prints by itself. */
  @Get('automatic')
  @Roles(UserRole.ADMIN)
  automatic() {
    return Promise.all(AUTOMATIC_PRINT_KINDS.map((kind) => this.stations.automaticTarget(kind)));
  }

  @Put('automatic/:kind')
  @Roles(UserRole.ADMIN)
  chooseAutomatic(
    @Param('kind', new ParseEnumPipe(Object.fromEntries(AUTOMATIC_PRINT_KINDS.map((kind) => [kind, kind])))) kind: AutomaticPrintKind,
    @Body() dto: ChooseAutomaticPrinterDto,
  ) {
    return this.stations.chooseAutomatic(kind, dto.printerId);
  }

  @Post('printers/:id/test-page')
  @Roles(UserRole.ADMIN)
  testPage(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.jobs.printTestPage(id, user.id);
  }
}
