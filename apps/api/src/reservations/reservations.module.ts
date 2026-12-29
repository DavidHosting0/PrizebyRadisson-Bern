import { Module, forwardRef } from '@nestjs/common';
import { CryptoModule } from '../common/crypto/crypto.module';
import { EmmaModule } from '../emma/emma.module';
import { RoomManagementModule } from '../room-management/room-management.module';
import { RoomsModule } from '../rooms/rooms.module';
import { OpenBalanceService } from './open-balance.service';
import { ReservationsAnalyticsService } from './reservations-analytics.service';
import { ReservationsController } from './reservations.controller';
import { ReservationsService } from './reservations.service';
import { ReservationsScheduler } from './reservations.scheduler';
import { RoomAutoAssignService } from './room-auto-assign.service';
import { RoomHoldsController } from './room-holds.controller';
import { RoomHoldsService } from './room-holds.service';
import { RoomSuggestionService } from './room-suggestion.service';

@Module({
  imports: [
    forwardRef(() => EmmaModule),
    CryptoModule,
    forwardRef(() => RoomManagementModule),
    forwardRef(() => RoomsModule),
  ],
  controllers: [ReservationsController, RoomHoldsController],
  providers: [ReservationsService, OpenBalanceService, ReservationsAnalyticsService, ReservationsScheduler, RoomAutoAssignService, RoomHoldsService, RoomSuggestionService],
  exports: [ReservationsService],
})
export class ReservationsModule {}
