import { Module } from '@nestjs/common';
import { PermissionsModule } from '../permissions/permissions.module';
import { SessionsModule } from '../sessions/sessions.module';
import { PushController } from './push.controller';
import { PushService } from './push.service';
import { PushTokens } from './push-tokens';

@Module({
  imports: [PermissionsModule, SessionsModule],
  controllers: [PushController],
  providers: [PushService, PushTokens],
  exports: [PushService, PushTokens],
})
export class PushModule {}
