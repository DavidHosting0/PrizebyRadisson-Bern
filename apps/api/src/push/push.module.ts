import { Module } from '@nestjs/common';
import { SessionsModule } from '../sessions/sessions.module';
import { PushController } from './push.controller';
import { PushService } from './push.service';

@Module({
  imports: [SessionsModule],
  controllers: [PushController],
  providers: [PushService],
  exports: [PushService],
})
export class PushModule {}
