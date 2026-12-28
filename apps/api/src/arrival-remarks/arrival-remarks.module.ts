import { Module } from '@nestjs/common';
import { CryptoModule } from '../common/crypto/crypto.module';
import { ArrivalRemarksScheduler } from './arrival-remarks.scheduler';
import { ArrivalRemarksService } from './arrival-remarks.service';

@Module({
  imports: [CryptoModule],
  providers: [ArrivalRemarksService, ArrivalRemarksScheduler],
  exports: [ArrivalRemarksService],
})
export class ArrivalRemarksModule {}
