import { Module } from '@nestjs/common';
import { LostFoundService } from './lost-found.service';
import { LostFoundController } from './lost-found.controller';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [NotificationsModule],
  controllers: [LostFoundController],
  providers: [LostFoundService],
  exports: [LostFoundService],
})
export class LostFoundModule {}
