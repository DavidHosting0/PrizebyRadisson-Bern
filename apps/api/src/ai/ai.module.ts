import { Global, Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { AiConfigController } from './ai-config.controller';
import { ClaudeService } from './claude.service';

/** Claude for every feature; global so feature modules only inject ClaudeService. */
@Global()
@Module({
  imports: [SettingsModule],
  controllers: [AiConfigController],
  providers: [ClaudeService],
  exports: [ClaudeService],
})
export class AiModule {}
