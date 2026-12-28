import { pipeline } from 'node:stream/promises';
import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  NotFoundException,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { S3Service } from '../storage/s3.service';
import { DeletePushSubscriptionDto, PushSubscriptionDto } from './dto/push-subscription.dto';
import { PushService } from './push.service';

@Controller('push')
export class PushController {
  constructor(
    private readonly push: PushService,
    private readonly s3: S3Service,
  ) {}

  @Get('vapid-public-key')
  vapidPublicKey() {
    const key = this.push.getVapidPublicKey();
    return { publicKey: key };
  }

  @Post('subscriptions')
  subscribe(
    @CurrentUser('id') userId: string,
    @CurrentUser('sessionId') sessionId: string | undefined,
    @Body() dto: PushSubscriptionDto,
  ) {
    return this.push.upsertSubscription(userId, dto, sessionId);
  }

  @Delete('subscriptions')
  unsubscribe(@CurrentUser('id') userId: string, @Body() dto: DeletePushSubscriptionDto) {
    return this.push.removeSubscription(dto.endpoint, userId);
  }

  /**
   * Profile picture or photo for a push. It comes through the API because the service worker has
   * to cut it to size, which the browser refuses for files of another server.
   */
  @Get('picture')
  async picture(
    @Headers('authorization') authorization: string | undefined,
    @Query('key') key: string,
    @Res() res: Response,
  ) {
    // The token names the picture. With an ordinary login, everybody could read every file.
    if (!authorization?.startsWith('Push ')) throw new ForbiddenException();
    const file = await this.s3.getObject(key);
    if (!file?.contentType?.startsWith('image/')) {
      file?.body.destroy();
      throw new NotFoundException();
    }
    res.setHeader('Content-Type', file.contentType);
    if (file.contentLength) res.setHeader('Content-Length', file.contentLength);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // The key changes with the picture.
    res.setHeader('Cache-Control', 'private, max-age=86400, immutable');
    // The phone may give up half way.
    await pipeline(file.body, res).catch(() => undefined);
  }
}
