import { Module } from '@nestjs/common';
import { CryptoModule } from '../common/crypto/crypto.module';
import { EmmaModule } from '../emma/emma.module';
import { SettingsModule } from '../settings/settings.module';
import { PuzzelActionsService } from './puzzel-actions.service';
import { PuzzelAiService } from './puzzel-ai.service';
import { PuzzelDraftService } from './puzzel-draft.service';
import { PuzzelEmmaReaderService } from './puzzel-emma-reader.service';
import { PuzzelHotelEmmaController } from './puzzel-hotel-emma.controller';
import { PuzzelHotelEmmaService } from './puzzel-hotel-emma.service';
import { PuzzelInvoiceEditorController } from './puzzel-invoice-editor.controller';
import { PuzzelInvoiceEditorService } from './puzzel-invoice-editor.service';
import { PuzzelReplyService } from './puzzel-reply.service';
import { PuzzelReservationDecisionService } from './puzzel-reservation-decision.service';
import { PuzzelReservationSearchService } from './puzzel-reservation-search.service';
import { PuzzelSessionService } from './puzzel-session.service';
import { PuzzelSyncService } from './puzzel-sync.service';
import { PuzzelTicketFinderService } from './puzzel-ticket-finder.service';
import { PuzzelTicketHotelService } from './puzzel-ticket-hotel.service';
import { PuzzleController } from './puzzle.controller';
import { PuzzleScheduler } from './puzzle.scheduler';
import { PuzzleService } from './puzzle.service';

/**
 * Puzzel ticketing (Radisson's Puzzel Case Management), read over Puzzel's
 * own HTTP endpoints; Chromium is only used for the login. Assign, status
 * changes and replies go back to Puzzel through PuzzelActionsService. See
 * docs/PUZZEL-API.md.
 *
 * After each analysis, PuzzelReservationSearchService looks for the
 * reservations in EMMA (PuzzelEmmaReaderService, only reads) and in the ones
 * PrizeBern keeps from EMMA, and compares the sender with them. Only then PuzzelReplyService has the reply written,
 * and PuzzelDraftService keeps it for a person who checks and sends it. When
 * a person confirms the reservation (PuzzelReservationDecisionService), its
 * invoices come from EMMA as PDF (EmmaInvoiceBridge, read-only), with the
 * recipient the guest asks for written into them. PuzzelInvoiceEditorService
 * is for doing that by hand.
 *
 * Which hotel's EMMA a ticket gets is decided by PuzzelTicketHotelService:
 * Bern's for the tickets of the home team, else the hotel's own sign-in
 * (PuzzelHotelEmmaService, Admin → Puzzel). That one is for Puzzel only: this
 * module exports nothing, and nothing outside src/puzzle may use it
 * (puzzel-hotel-emma.test.ts checks that).
 */
@Module({
  imports: [SettingsModule, CryptoModule, EmmaModule],
  controllers: [PuzzleController, PuzzelInvoiceEditorController, PuzzelHotelEmmaController],
  providers: [
    PuzzelSessionService,
    PuzzelSyncService,
    PuzzelAiService,
    PuzzelDraftService,
    PuzzelEmmaReaderService,
    PuzzelHotelEmmaService,
    PuzzelTicketHotelService,
    PuzzelReservationSearchService,
    PuzzelReservationDecisionService,
    PuzzelReplyService,
    PuzzelTicketFinderService,
    PuzzelInvoiceEditorService,
    PuzzleService,
    PuzzleScheduler,
    PuzzelActionsService,
  ],
})
export class PuzzleModule {}
