import { IsIn } from 'class-validator';
import { CHAT_NOTIFICATION_MODES, type ChatNotificationMode } from '@housekeeping/shared';

export class UpdateNotificationSettingsDto {
  @IsIn([...CHAT_NOTIFICATION_MODES])
  chat!: ChatNotificationMode;
}
