import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { BernTicketConnectionStatus } from '@housekeeping/shared';
import { PrismaService } from '../prisma/prisma.service';
import { BERN_TICKET_2FA_REQUIRED, BtApiError } from './bernticket.types';
import { BernTicketService } from './bernticket.service';
import { PumaClientService } from './puma-client.service';

const DELAY_BETWEEN_REQUESTS_MS = 800;
/** After a start (update, restart): missing tickets are looked for this soon. */
const START_DELAY_MS = 20_000;

type SyncStats = NonNullable<BernTicketConnectionStatus['lastSync']>;

/**
 * Every 30 minutes: first adds tickets that are on Puma but not in our list (also
 * right after the API started), then reads the Puma status (REDEEMED, CANCELLED, …) of the
 * tickets that are still valid. Never logs in by itself: without
 * an API token it only runs while a login session is open (a login can send a
 * 2FA e-mail). BERNTICKET_AUTO_SYNC=false switches it off.
 */
@Injectable()
export class BernTicketSyncService implements OnApplicationBootstrap {
  private readonly log = new Logger('BernTicketSync');
  private running = false;
  private last: SyncStats | null = null;
  /** Tickets added to our list since the API started. */
  private recovered = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly puma: PumaClientService,
    private readonly tickets: BernTicketService,
  ) {}

  lastSync(): SyncStats | null {
    return this.last;
  }

  onApplicationBootstrap(): void {
    setTimeout(() => void this.recoverAtStart(), START_DELAY_MS).unref();
  }

  /** Only the missing tickets: a restart does not need the whole status round. */
  async recoverAtStart(): Promise<void> {
    if (process.env.BERNTICKET_AUTO_SYNC === 'false' || this.running) return;
    this.running = true;
    try {
      if (!(await this.puma.isConfigured()) || !(await this.puma.canRunWithoutLogin()).ok) return;
      const stats: SyncStats = { at: new Date().toISOString(), checked: 0, updated: 0, errors: 0 };
      await this.recover(stats);
      this.last = stats;
    } catch (e) {
      this.log.warn(`Fehlende Tickets nach dem Start nicht geprüft: ${(e as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  private async recover(stats: SyncStats): Promise<void> {
    try {
      const { added, problem } = await this.tickets.recoverMissingTickets();
      this.recovered += added;
      if (problem) stats.recoverProblem = problem;
    } catch (e) {
      stats.recoverProblem = (e as Error).message;
      this.log.warn(`Fehlende Tickets nicht nachgetragen: ${stats.recoverProblem}`);
    }
    stats.recovered = this.recovered;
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
      await this.recover(stats);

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
