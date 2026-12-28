import { Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { clientIp } from '../activity-log/request-client';
import { Public } from '../common/decorators/public.decorator';
import { ReviewQrService } from './review-qr.service';

/** Called by the website when someone opens a printed address (/q/<slug>). No login, nothing personal in or out. */
@Controller('public/review-qr')
export class ReviewQrPublicController {
  constructor(private readonly service: ReviewQrService) {}

  /** Where the code leads, without counting. */
  @Public()
  @Get('target')
  target() {
    return this.service.target();
  }

  @Public()
  @Post(':slug/scan')
  @HttpCode(200)
  scan(@Param('slug') slug: string, @Req() req: Request) {
    return this.service.scan(slug, clientIp(req) ?? 'unknown');
  }
}
