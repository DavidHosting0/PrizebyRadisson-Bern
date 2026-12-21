import { dateTimeFormat } from '@housekeeping/shared';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma, PuzzelMessageDirection, PuzzelTicketCategory } from '@prisma/client';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  RESERVATION_FIELDS,
  normalizeAnalysisDetails,
  type GuestRequest,
  type SearchHit,
  type StoredReservationSearch,
  type StoredSearchResult,
} from './puzzel-guest-request';
import { isHomeTeam } from './puzzel-hotels';
import type { ReservationCandidate, ReservationSource } from './puzzel-reservation-match';
import { findReservation } from './puzzel-search-plan';
import { readPuzzelConfig, safeErrorText } from './puzzel-sync-logic';
import { STORED_SOURCE, StoredReservationSource } from './puzzel-stored-reservations';

/**
 * After each analysis: look for every reservation the guest mentions in the
 * reservations PrizeBern keeps from EMMA, following each one's search plan,
 * and store the outcome with the analysis (details.reservationSearch). Only
 * reads reservations; never writes to EMMA or Puzzel. Only for the home
 * hotel (Bern): the stored reservations are Bern's.
 */

const HOTEL_TIME_ZONE = 'Europe/Zurich';
const dayInHotel = dateTimeFormat('en-CA', { timeZone: HOTEL_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
/** Candidates kept per reservation for a person to choose from. */
const MAX_CANDIDATES = 8;

export class ReservationSearchUnavailableError extends Error {}

type MailRow = { direction: PuzzelMessageDirection; sentAt: Date | null };

/** The day (hotel time) of the guest's first mail; without one, of the first mail at all, else of the ticket. */
export function mailDayOf(messages: MailRow[], openedAt: Date | null): string | null {
  const times = (dir?: PuzzelMessageDirection) =>
    messages.filter((m) => m.sentAt && (!dir || m.direction === dir)).map((m) => (m.sentAt as Date).getTime());
  const inbound = times(PuzzelMessageDirection.INBOUND);
  const any = inbound.length ? inbound : times();
  const first = any.length ? new Date(Math.min(...any)) : openedAt;
  return first ? dayInHotel.format(first) : null;
}

const hit = (c: ReservationCandidate): SearchHit => ({ reservationId: c.reservationId, label: c.label });

/** Search every request in turn with the same source (it keeps windows it already read). */
export async function searchRequests(source: ReservationSource, requests: GuestRequest[], mailDay: string | null): Promise<StoredSearchResult[]> {
  const out: StoredSearchResult[] = [];
  for (const [requestIndex, request] of requests.entries()) {
    const search = await findReservation(source, request.reservation, { mailDay, action: request.action });
    const nothing = !RESERVATION_FIELDS.some((f) => request.reservation[f]) && !search.steps.length;
    out.push({
      requestIndex,
      status: nothing ? 'skipped' : search.status,
      via: search.status === 'found' ? search.via : null,
      match: search.status === 'found' ? hit(search.match) : null,
      candidates: search.status === 'choose' ? search.candidates.slice(0, MAX_CANDIDATES).map(hit) : [],
      note: search.note,
      steps: search.steps,
    });
  }
  return out;
}

@Injectable()
export class PuzzelReservationSearchService {
  private readonly log = new Logger(PuzzelReservationSearchService.name);
  private readonly config = readPuzzelConfig();
  private readonly hotelId = process.env.EMMA_HOTEL_ID?.trim() || 'CHBRNPR';

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipherService,
  ) {}

  /**
   * Search the ticket's reservations and store the outcome with its analysis.
   * Returns null when there is nothing to search (no analysis, advertising).
   * Throws ReservationSearchUnavailableError for another hotel's ticket.
   */
  async searchTicket(ticketId: string): Promise<StoredReservationSearch | null> {
    const ticket = await this.prisma.puzzelTicket.findUniqueOrThrow({
      where: { id: ticketId },
      select: {
        reference: true,
        openedAt: true,
        team: { select: { name: true } },
        analysis: { select: { messagesHash: true, category: true, details: true } },
        messages: { select: { direction: true, sentAt: true } },
      },
    });
    if (!ticket.analysis || ticket.analysis.category === PuzzelTicketCategory.SPAM) return null;
    if (!isHomeTeam(ticket.team?.name, this.config.defaultTeamName)) {
      throw new ReservationSearchUnavailableError('Reservierungen werden nur für Tickets des eigenen Hotels gesucht.');
    }
    const details = normalizeAnalysisDetails(ticket.analysis.details);
    if (!details.requests.length) return null;

    const mailDay = mailDayOf(ticket.messages, ticket.openedAt);
    const source = new StoredReservationSource(this.prisma, this.cipher, this.hotelId);
    const started = Date.now();
    const search: StoredReservationSearch = {
      searchedAt: new Date().toISOString(),
      source: STORED_SOURCE,
      mailDay,
      results: await searchRequests(source, details.requests, mailDay),
    };

    // Store it only with the analysis it was made for (a newer one brings its own search).
    const raw = ticket.analysis.details;
    const base = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Prisma.JsonObject) : {};
    const saved = await this.prisma.puzzelTicketAnalysis.updateMany({
      where: { ticketId, messagesHash: ticket.analysis.messagesHash },
      data: { details: { ...base, reservationSearch: search as unknown as Prisma.InputJsonValue } },
    });
    const found = search.results.filter((r) => r.status === 'found').length;
    this.log.log(
      `[Puzzel] Ticket ${ticket.reference}: Reservierungen gesucht, ${found}/${search.results.length} gefunden (${Date.now() - started} ms)${saved.count ? '' : ', nicht gespeichert (Analyse inzwischen neu)'}`,
    );
    return search;
  }

  /** Like searchTicket, for after an analysis: never throws, skips other hotels quietly. */
  async searchAfterAnalysis(ticketId: string): Promise<void> {
    try {
      await this.searchTicket(ticketId);
    } catch (e) {
      if (e instanceof ReservationSearchUnavailableError) return;
      this.log.warn(`[Puzzel] Reservierungssuche für Ticket ${ticketId} fehlgeschlagen: ${safeErrorText(e)}`);
    }
  }
}
