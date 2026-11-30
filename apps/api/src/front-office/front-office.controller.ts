import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { PermissionCode, User, UserRole } from '@prisma/client';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { EmmaUpdateService } from './emma-update.service';
import { FrontOfficeBackupService } from './front-office-backup.service';

@Controller('front-office')
@UseGuards(RolesGuard)
@Roles(UserRole.RECEPTION, UserRole.ADMIN)
export class FrontOfficeController {
  constructor(
    private readonly backup: FrontOfficeBackupService,
    private readonly emmaUpdate: EmmaUpdateService,
  ) {}

  @Get('backup-overview')
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  backupOverview(@CurrentUser() user: User, @Query('hotelId') hotelId?: string) {
    return this.backup.getOverview(user, hotelId);
  }

  @Get('emma-update')
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  listEmmaUpdates(@CurrentUser() user: User, @Query('hotelId') hotelId?: string) {
    return this.emmaUpdate.list(user, hotelId);
  }

  @Post('emma-update')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.RESERVATIONS_SYNC)
  startEmmaUpdate(@CurrentUser() user: User, @Query('hotelId') hotelId?: string) {
    return this.emmaUpdate.start(user, hotelId);
  }

  @Get('emma-update/:id/pdf')
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  async emmaUpdatePdf(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const file = await this.emmaUpdate.pdf(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.body);
  }

  @Get('emma-update/:id/reservations/:reservationId')
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  emmaUpdateDossier(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Param('reservationId') reservationId: string,
  ) {
    return this.emmaUpdate.dossier(user, id, reservationId);
  }

  @Get('emma-update/:id')
  @RequirePermissions(PermissionCode.RESERVATIONS_READ)
  emmaUpdateRun(@CurrentUser() user: User, @Param('id') id: string) {
    return this.emmaUpdate.get(user, id);
  }
}
