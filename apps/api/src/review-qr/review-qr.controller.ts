import { Body, Controller, Get, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { PermissionCode, UserRole } from '@prisma/client';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateReviewQrCodeDto, UpdateReviewQrCodeDto, UpdateReviewQrSettingsDto } from './review-qr.dto';
import { ReviewQrService } from './review-qr.service';

function sendPdf(res: Response, file: { body: Buffer; filename: string }) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${file.filename}"`);
  res.send(file.body);
}

/** QR codes on cards, table tents and vouchers: figures, new codes and print files. */
@Controller('review-qr')
@RequirePermissions(PermissionCode.REVIEW_ANALYZER_READ)
export class ReviewQrController {
  constructor(private readonly service: ReviewQrService) {}

  @Get('stats')
  stats(@Query('from') from?: string, @Query('to') to?: string) {
    return this.service.stats(from, to);
  }

  @Post('codes')
  create(@Body() dto: CreateReviewQrCodeDto) {
    return this.service.create(dto);
  }

  @Patch('codes/:id')
  update(@Param('id') id: string, @Body() dto: UpdateReviewQrCodeDto) {
    return this.service.update(id, dto);
  }

  @Get('codes/:id/print')
  async print(@Param('id') id: string, @Query('format') format: string | undefined, @Res() res: Response) {
    sendPdf(res, await this.service.print(id, format === 'office' ? 'office' : 'shop'));
  }

  @Get('guest-card')
  async guestCard(@Query('format') format: string | undefined, @Res() res: Response) {
    sendPdf(res, await this.service.guestCard(format === 'office' ? 'office' : 'shop'));
  }

  @Get('settings')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  settings() {
    return this.service.settings();
  }

  @Patch('settings')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  updateSettings(@Body() dto: UpdateReviewQrSettingsDto) {
    return this.service.updateSettings(dto);
  }
}
