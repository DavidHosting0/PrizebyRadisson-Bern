import { Body, Controller, Get, HttpCode, Patch, Post, UseGuards } from '@nestjs/common';
import { PermissionCode, UserRole } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { DraftReviewReplyDto, UpdateReviewReplySettingsDto } from './review-reply.dto';
import { ReviewReplySettingsService } from './review-reply-settings.service';
import { ReviewReplyService } from './review-reply.service';

@Controller('review-reply')
export class ReviewReplyController {
  constructor(
    private readonly replies: ReviewReplyService,
    private readonly replySettings: ReviewReplySettingsService,
  ) {}

  /** Used by the extension on admin.booking.com, only on a click. */
  @Post('draft')
  @HttpCode(200)
  @RequirePermissions(PermissionCode.REVIEW_REPLY_DRAFT)
  draft(@Body() dto: DraftReviewReplyDto) {
    return this.replies.draft(dto.review, dto.score ?? null, dto.categories ?? []);
  }

  @Get('settings')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async settings() {
    return { ...(await this.replySettings.view()), aiConfigured: await this.replies.isConfigured() };
  }

  @Patch('settings')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async updateSettings(@Body() dto: UpdateReviewReplySettingsDto, @CurrentUser() user: AuthenticatedUser) {
    const view = await this.replySettings.update({ style: dto.style, facts: dto.facts }, user.name);
    return { ...view, aiConfigured: await this.replies.isConfigured() };
  }
}
