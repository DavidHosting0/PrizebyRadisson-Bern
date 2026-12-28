import { Module } from '@nestjs/common';
import { CryptoModule } from '../common/crypto/crypto.module';
import { EmmaModule } from '../emma/emma.module';
import { PrintHub } from './print-hub';
import { PrintJobsService } from './print-jobs.service';
import { PrintStationController } from './print-station.controller';
import { PrintStationsService } from './print-stations.service';
import { PrintController } from './print.controller';
import { RegistrationCardService } from './registration-card.service';

@Module({
  imports: [CryptoModule, EmmaModule],
  // The station's fixed paths first, so "print/:something" can never catch them.
  controllers: [PrintStationController, PrintController],
  providers: [PrintHub, PrintJobsService, PrintStationsService, RegistrationCardService],
  exports: [PrintJobsService, PrintStationsService],
})
export class PrintModule {}
