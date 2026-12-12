import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { PermissionCode, User } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import {
  CreateTeamChatAnnouncementDto,
  VoteTeamChatAnnouncementDto,
} from './dto/team-chat-announcement.dto';
import { TeamChatAnnouncementsService } from './team-chat-announcements.service';

/** Admin announcements (with optional poll) shown as popup and red bar in the team chat. */
@Controller('team-chat/announcements')
export class TeamChatAnnouncementsController {
  constructor(private readonly svc: TeamChatAnnouncementsService) {}

  @Get()
  @RequirePermissions(PermissionCode.TEAM_CHAT_READ)
  list(@CurrentUser() user: User) {
    return this.svc.listActive(user);
  }

  /** Admins only (checked in the service). */
  @Post()
  @RequirePermissions(PermissionCode.TEAM_CHAT_POST)
  create(@Body() dto: CreateTeamChatAnnouncementDto, @CurrentUser() user: User) {
    return this.svc.create(dto, user);
  }

  @Post(':id/vote')
  @RequirePermissions(PermissionCode.TEAM_CHAT_READ)
  vote(
    @Param('id') id: string,
    @Body() dto: VoteTeamChatAnnouncementDto,
    @CurrentUser() user: User,
  ) {
    return this.svc.vote(id, dto.optionIds, user);
  }

  @Post(':id/dismiss')
  @RequirePermissions(PermissionCode.TEAM_CHAT_READ)
  dismiss(@Param('id') id: string, @CurrentUser() user: User) {
    return this.svc.dismiss(id, user);
  }

  /** Admins only (checked in the service). */
  @Post(':id/end')
  @RequirePermissions(PermissionCode.TEAM_CHAT_POST)
  end(@Param('id') id: string, @CurrentUser() user: User) {
    return this.svc.end(id, user);
  }
}
