import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { BernTicketConnectionStatus } from '@housekeeping/shared';
import { PrismaService } from '../prisma/prisma.service';
import { BERN_TICKET_2FA_REQUIRED, BtApiError } from './bernticket.types';
import { BernTicketService } from './bernticket.service';
import { PumaClientService } from './puma-client.service';

const DELAY_BETWEEN_REQUESTS_MS = 800;

type SyncStats = NonNullable<BernTicketConnectionStatus['lastSync']>;

/**
 * Every 30 minutes: first adds tickets of the arrival check that are on Puma but
 * not in our list, then reads the Puma status (REDEEMED, CANCELLED, …) of the
 * tickets that are still valid. Never logs in by itself: without
 * an API token it only runs while a login session is open (a login can send a
 * 2FA e-mail). BERNTICKET_AUTO_SYNC=false switches it off.
 */
@Injectable()
export class BernTicketSyncService {
  private readonly log = new Logger('BernTicketSync');
  private running = false;
  private last: SyncStats | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly puma: PumaClientService,
    private readonly tickets: BernTicketService,
  ) {}

  lastSync(): SyncStats | null {
    return this.last;
  }

  @Cron('0 5,35 * * * *')
  async scheduled(): Promise<void> {
    if (process.env.BERNTICKET_AUTO_SYNC === 'false') return;
    if (!(await this.puma.isConfigured().catch(() => false))) return;
    try {
      await this.run();
    } catch (e) {
      this.log.warn(`Status-Abgleich nicht gelaufen: ${(e as Error).message}`);
    }
  }

  async run(): Promise<SyncStats> {
    const stats: SyncStats = { at: new Date().toISOString(), checked: 0, updated: 0, errors: 0 };
    if (this.running) return { ...stats, skipped: 'läuft bereits' };

    const ready = await this.puma.canRunWithoutLogin();
    if (!ready.ok) {
      this.log.log(`Übersprungen: ${ready.reason}.`);
      this.last = { ...stats, skipped: ready.reason };
      return this.last;
    }

    this.running = true;
    try {
      try {
        const recovered = await this.tickets.recoverArrivalTickets();
        if (recovered > 0) stats.recovered = recovered;
      } catch (e) {
        stats.errors++;
        this.log.warn(`Fehlende Tickets nicht nachgetragen: ${(e as Error).message}`);
      }

      const startOfToday = new Date();
      startOfToday.setUTCHours(0, 0, 0, 0);
      const tickets = await this.prisma.bernTicket.findMany({
        where: { externalId: { not: null }, validTo: { gte: startOfToday }, status: { not: 'INVALIDATED' } },
        select: { id: true, externalId: true, redeemedAt: true },
      });

      for (const ticket of tickets) {
        if (!ticket.externalId) continue;
        stats.checked++;
        try {
          const booking = await this.puma.getBooking(ticket.externalId, { background: true });
          const state = typeof booking.state === 'string' ? booking.state : null;
          if (state) {
            const now = new Date();
            await this.prisma.bernTicket.update({
              where: { id: ticket.id },
              data: {
                platformState: state,
                platformStateUpdatedAt: now,
                ...(state === 'REDEEMED' && !ticket.redeemedAt ? { redeemedAt: now } : {}),
              },
            });
            stats.updated++;
          }
        } catch (e) {
          stats.errors++;
          if (e instanceof BtApiError && (e.code === BERN_TICKET_2FA_REQUIRED || e.code === 'NO_SESSION')) {
            stats.skipped = 'Puma-Sitzung abgelaufen – Abgleich abgebrochen';
            break;
          }
        }
        await new Promise((r) => setTimeout(r, DELAY_BETWEEN_REQUESTS_MS));
      }
    } finally {
      this.running = false;
    }

    if (stats.checked > 0) {
      this.log.log(`Geprüft: ${stats.checked}, aktualisiert: ${stats.updated}, Fehler: ${stats.errors}`);
    }
    this.last = stats;
    return stats;
  }
}
