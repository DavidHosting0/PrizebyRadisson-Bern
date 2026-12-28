import { Module, forwardRef } from '@nestjs/common';
import { ServiceRequestsService } from './service-requests.service';
import { ServiceRequestsScheduler } from './service-requests.scheduler';
import { ServiceRequestsController } from './service-requests.controller';
import { RoomsModule } from '../rooms/rooms.module';
import { EmmaModule } from '../emma/emma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { TranslationModule } from '../translation/translation.module';

@Module({
  imports: [RoomsModule, forwardRef(() => EmmaModule), NotificationsModule, TranslationModule],
  controllers: [ServiceRequestsController],
  providers: [ServiceRequestsService, ServiceRequestsScheduler],
})
export class ServiceRequestsModule {}
