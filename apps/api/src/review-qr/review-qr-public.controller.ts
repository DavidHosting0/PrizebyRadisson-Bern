import { Body, Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { clientIp } from '../activity-log/request-client';
import { Public } from '../common/decorators/public.decorator';
import { ReviewQrEventDto } from './review-qr.dto';
import { ReviewQrService } from './review-qr.service';

/** The only two calls of the guest page behind the QR codes. No login, nothing personal in or out. */
@Controller('public/review-qr')
export class ReviewQrPublicController {
  constructor(private readonly service: ReviewQrService) {}

  @Public()
  @Get(':slug')
  info(@Param('slug') slug: string) {
    return this.service.publicInfo(slug);
  }

  @Public()
  @Post(':slug/events')
  @HttpCode(204)
  async record(@Param('slug') slug: string, @Body() dto: ReviewQrEventDto, @Req() req: Request): Promise<void> {
    await this.service.record(slug, dto, clientIp(req) ?? 'unknown');
  }
}
