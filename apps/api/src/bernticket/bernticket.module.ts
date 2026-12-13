import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { BernTicketController } from './bernticket.controller';
import { BernTicketSyncService } from './bernticket-sync.service';
import { BernTicketService } from './bernticket.service';
import { PumaClientService } from './puma-client.service';

/**
 * BernTicket: guest tickets on Bern's Puma platform (api.bern.com), taken over
 * from the former bernticket.com gateway. Puma access is under Admin →
 * BernTicket (fallback: BERN_TICKET_* in .env). The arrival check creates
 * tickets through BernTicketService.createTicket.
 */
@Module({
  imports: [SettingsModule],
  controllers: [BernTicketController],
  providers: [PumaClientService, BernTicketService, BernTicketSyncService],
  exports: [BernTicketService],
})
export class BernTicketModule {}
