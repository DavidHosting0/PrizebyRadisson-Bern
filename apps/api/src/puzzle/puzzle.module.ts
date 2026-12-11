import { Module } from '@nestjs/common';
import { CryptoModule } from '../common/crypto/crypto.module';
import { SettingsModule } from '../settings/settings.module';
import { PuzzelActionsService } from './puzzel-actions.service';
import { PuzzelAiService } from './puzzel-ai.service';
import { PuzzelDraftService } from './puzzel-draft.service';
import { NotConnectedInvoiceBridge, PUZZEL_INVOICE_BRIDGE } from './puzzel-invoice-bridge';
import { PuzzelSessionService } from './puzzel-session.service';
import { PuzzelSyncService } from './puzzel-sync.service';
import { PuzzleController } from './puzzle.controller';
import { PuzzleScheduler } from './puzzle.scheduler';
import { PuzzleService } from './puzzle.service';

/**
 * Puzzel ticketing (Radisson's Puzzel Case Management), read over Puzzel's
 * own HTTP endpoints; Chromium is only used for the login. Assign, status
 * changes and replies go back to Puzzel through PuzzelActionsService. See
 * docs/PUZZEL-API.md.
 *
 * Each analysed ticket gets a prepared reply (PuzzelDraftService) that a
 * person checks and sends. The invoice for it comes from the bridge; until
 * EMMA is connected that is NotConnectedInvoiceBridge (attach by hand).
 */
@Module({
  imports: [SettingsModule, CryptoModule],
  controllers: [PuzzleController],
  providers: [
    PuzzelSessionService,
    PuzzelSyncService,
    PuzzelAiService,
    PuzzelDraftService,
    { provide: PUZZEL_INVOICE_BRIDGE, useClass: NotConnectedInvoiceBridge },
    PuzzleService,
    PuzzleScheduler,
    PuzzelActionsService,
  ],
})
export class PuzzleModule {}
