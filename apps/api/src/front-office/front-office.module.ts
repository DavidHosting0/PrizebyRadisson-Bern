import { Module, forwardRef } from '@nestjs/common';
import { CryptoModule } from '../common/crypto/crypto.module';
import { EmmaModule } from '../emma/emma.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { RoomsModule } from '../rooms/rooms.module';
import { SettingsModule } from '../settings/settings.module';
import { EmmaUpdateService } from './emma-update.service';
import { FrontOfficeController } from './front-office.controller';
import { FrontOfficeBackupService } from './front-office-backup.service';

@Module({
  imports: [
    CryptoModule,
    EmmaModule,
    RoomsModule,
    SettingsModule,
    forwardRef(() => ReservationsModule),
  ],
  controllers: [FrontOfficeController],
  providers: [FrontOfficeBackupService, EmmaUpdateService],
})
export class FrontOfficeModule {}
