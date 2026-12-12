import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { ReviewReplySettingsService } from './review-reply-settings.service';
import { ReviewReplyController } from './review-reply.controller';
import { ReviewReplyService } from './review-reply.service';

/**
 * Booking review replies: the PrizeBern extension sends a review from
 * admin.booking.com (on a click), the AI suggests a reply in the guest's
 * language plus an English translation. Style and hotel facts are edited by
 * admins under /a/booking-antworten. Nothing is stored or sent from here.
 */
@Module({
  imports: [SettingsModule],
  controllers: [ReviewReplyController],
  providers: [ReviewReplyService, ReviewReplySettingsService],
})
export class ReviewReplyModule {}
