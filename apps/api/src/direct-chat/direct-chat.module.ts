import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PermissionsModule } from '../permissions/permissions.module';
import { TranslationModule } from '../translation/translation.module';
import { DirectChatController } from './direct-chat.controller';
import { DirectChatService } from './direct-chat.service';

@Module({
  imports: [PermissionsModule, NotificationsModule, TranslationModule],
  controllers: [DirectChatController],
  providers: [DirectChatService],
})
export class DirectChatModule {}
