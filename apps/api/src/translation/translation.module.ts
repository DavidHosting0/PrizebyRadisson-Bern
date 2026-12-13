import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { TranslationTestController } from './translation-test.controller';
import { TranslationService } from './translation.service';

@Module({
  imports: [SettingsModule],
  controllers: [TranslationTestController],
  providers: [TranslationService],
  exports: [TranslationService],
})
export class TranslationModule {}
