import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UpdateNotificationSettingsDto } from './dto/update-notification-settings.dto';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(
    @CurrentUser('id') userId: string,
    @Query('limit') limit?: string,
    @Query('unreadOnly') unreadOnly?: string,
    @Query('group') group?: string,
  ) {
    const parsedLimit = limit ? parseInt(limit, 10) : 50;
    return this.notifications.listForUser(
      userId,
      Number.isFinite(parsedLimit) ? parsedLimit : 50,
      unreadOnly === 'true' || unreadOnly === '1',
      group === 'tasks' || group === 'chat' ? group : undefined,
    );
  }

  @Get('unread-count')
  unreadCount(@CurrentUser('id') userId: string) {
    return this.notifications.unreadCount(userId);
  }

  @Get('settings')
  settings(@CurrentUser('id') userId: string) {
    return this.notifications.settings(userId);
  }

  @Patch('settings')
  updateSettings(@CurrentUser('id') userId: string, @Body() dto: UpdateNotificationSettingsDto) {
    return this.notifications.updateSettings(userId, dto.chat);
  }

  @Patch(':id/read')
  markRead(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.notifications.markRead(id, userId);
  }

  @Post('read-all')
  markAllRead(@CurrentUser('id') userId: string) {
    return this.notifications.markAllRead(userId);
  }

  /** The person is looking at the chat. */
  @Post('read-chat')
  markChatRead(@CurrentUser('id') userId: string) {
    return this.notifications.markChatRead(userId);
  }
}
