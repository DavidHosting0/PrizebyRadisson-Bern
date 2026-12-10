import { Module } from '@nestjs/common';
import { CryptoModule } from '../common/crypto/crypto.module';
import { SettingsModule } from '../settings/settings.module';
import { PuzzelAiService } from './puzzel-ai.service';
import { PuzzelSessionService } from './puzzel-session.service';
import { PuzzelSyncService } from './puzzel-sync.service';
import { PuzzleController } from './puzzle.controller';
import { PuzzleScheduler } from './puzzle.scheduler';
import { PuzzleService } from './puzzle.service';

/**
 * Puzzel ticketing (Radisson's Puzzel Case Management), read over Puzzel's
 * own HTTP endpoints; Chromium is only used for the login. See
 * docs/PUZZEL-API.md.
 */
@Module({
  imports: [SettingsModule, CryptoModule],
  controllers: [PuzzleController],
  providers: [PuzzelSessionService, PuzzelSyncService, PuzzelAiService, PuzzleService, PuzzleScheduler],
})
export class PuzzleModule {}
