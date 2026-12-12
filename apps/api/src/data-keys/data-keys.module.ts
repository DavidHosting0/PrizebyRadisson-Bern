import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { DataKeysController } from './data-keys.controller';
import { DataKeyTesterService } from './data-key-tester.service';
import { OpenSkyAuthService } from './opensky-auth.service';

@Module({
  imports: [SettingsModule],
  controllers: [DataKeysController],
  providers: [OpenSkyAuthService, DataKeyTesterService],
  exports: [OpenSkyAuthService],
})
export class DataKeysModule {}
