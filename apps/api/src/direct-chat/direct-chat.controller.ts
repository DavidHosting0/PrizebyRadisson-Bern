import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { PermissionCode, User } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { ToggleReactionDto } from '../team-chat/dto/toggle-reaction.dto';
import {
  PostDirectMessageDto,
  PresignDirectFileDto,
  ReadDirectChatDto,
  UpdateDirectChatDto,
} from './direct-chat.dto';
import { DirectChatService } from './direct-chat.service';

/** `:userId` is always the other person; whose chats these are comes from the login alone. */
@Controller('direct-chats')
export class DirectChatController {
  constructor(private readonly svc: DirectChatService) {}

  @Get()
  @RequirePermissions(PermissionCode.TEAM_CHAT_READ)
  list(@CurrentUser() user: User, @Query('lang') lang?: string) {
    return this.svc.list(user, lang);
  }

  @Get('unread')
  @RequirePermissions(PermissionCode.TEAM_CHAT_READ)
  unread(@CurrentUser() user: User) {
    return this.svc.unread(user);
  }

  @Get(':userId/messages')
  @RequirePermissions(PermissionCode.TEAM_CHAT_READ)
  messages(
    @CurrentUser() user: User,
    @Param('userId') userId: string,
    @Query('lang') lang?: string,
    @Query('before') before?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.messages(user, userId, { lang, before, limit: limit ? parseInt(limit, 10) : undefined });
  }

  @Post(':userId/presign')
  @RequirePermissions(PermissionCode.TEAM_CHAT_POST)
  presign(@CurrentUser() user: User, @Param('userId') userId: string, @Body() dto: PresignDirectFileDto) {
    return this.svc.presign(user, userId, dto);
  }

  @Post(':userId/messages')
  @RequirePermissions(PermissionCode.TEAM_CHAT_POST)
  send(@CurrentUser() user: User, @Param('userId') userId: string, @Body() dto: PostDirectMessageDto) {
    return this.svc.send(user, userId, dto);
  }

  @Post(':userId/messages/:messageId/reactions')
  @RequirePermissions(PermissionCode.TEAM_CHAT_POST)
  react(
    @CurrentUser() user: User,
    @Param('userId') userId: string,
    @Param('messageId') messageId: string,
    @Body() dto: ToggleReactionDto,
  ) {
    return this.svc.toggleReaction(user, userId, messageId, dto.emoji);
  }

  @Delete(':userId/messages/:messageId')
  @RequirePermissions(PermissionCode.TEAM_CHAT_POST)
  remove(@CurrentUser() user: User, @Param('userId') userId: string, @Param('messageId') messageId: string) {
    return this.svc.remove(user, userId, messageId);
  }

  @Post(':userId/read')
  @RequirePermissions(PermissionCode.TEAM_CHAT_READ)
  read(@CurrentUser() user: User, @Param('userId') userId: string, @Body() dto: ReadDirectChatDto) {
    return this.svc.read(user, userId, dto.messageId);
  }

  @Patch(':userId')
  @RequirePermissions(PermissionCode.TEAM_CHAT_READ)
  update(@CurrentUser() user: User, @Param('userId') userId: string, @Body() dto: UpdateDirectChatDto) {
    return this.svc.updateSettings(user, userId, dto);
  }
}
