import { Module } from '@nestjs/common';
import { PermissionsModule } from '../permissions/permissions.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { TranslationModule } from '../translation/translation.module';
import { TeamChatController } from './team-chat.controller';
import { TeamChatService } from './team-chat.service';
import { TeamChatAnnouncementsController } from './team-chat-announcements.controller';
import { TeamChatAnnouncementsService } from './team-chat-announcements.service';

@Module({
  imports: [PermissionsModule, NotificationsModule, TranslationModule],
  controllers: [TeamChatController, TeamChatAnnouncementsController],
  providers: [TeamChatService, TeamChatAnnouncementsService],
})
export class TeamChatModule {}
