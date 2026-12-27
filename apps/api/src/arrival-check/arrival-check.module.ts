import { Module, forwardRef } from '@nestjs/common';
import { CryptoModule } from '../common/crypto/crypto.module';
import { EmmaModule } from '../emma/emma.module';
import { BernTicketModule } from '../bernticket/bernticket.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { ArrivalRemarksModule } from '../arrival-remarks/arrival-remarks.module';
import { ArrivalCheckController } from './arrival-check.controller';
import { ArrivalCheckScheduler } from './arrival-check.scheduler';
import { ArrivalCheckService } from './arrival-check.service';
import { MorningBriefService } from './morning-brief.service';

@Module({
  imports: [
    CryptoModule,
    ArrivalRemarksModule,
    EmmaModule,
    BernTicketModule,
    forwardRef(() => ReservationsModule),
  ],
  controllers: [ArrivalCheckController],
  providers: [ArrivalCheckService, ArrivalCheckScheduler, MorningBriefService],
  exports: [ArrivalCheckService],
})
export class ArrivalCheckModule {}
