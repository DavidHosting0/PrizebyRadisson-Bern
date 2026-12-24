import { dateTimeFormat } from '@housekeeping/shared';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma, PuzzelMessageDirection, PuzzelTicketCategory } from '@prisma/client';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  RESERVATION_FIELDS,
  normalizeAnalysisDetails,
  type AnalysisDetails,
  type GuestRequest,
  type SearchHit,
  type SenderCheck,
  type StoredReservationSearch,
  type StoredSearchResult,
} from './puzzel-guest-request';
import { isHomeTeam } from './puzzel-hotels';
import type { ReservationCandidate, ReservationSource } from './puzzel-reservation-match';
import { findReservation, type ReservationSearch } from './puzzel-search-plan';
import { checkSender, newestSender, type MailSender } from './puzzel-sender-check';
import { ACTIVE_TICKET_STATUSES, readPuzzelConfig, safeErrorText } from './puzzel-sync-logic';
import { STORED_SOURCE, StoredReservationSource } from './puzzel-stored-reservations';

/**
 * After each analysis: look for every reservation the guest mentions in the
 * reservations PrizeBern keeps from EMMA, following each one's search plan,
 * and store the outcome with the analysis (details.reservationSearch). Only
 * reads reservations; never writes to EMMA or Puzzel. Only for the home
 * hotel (Bern): the stored reservations are Bern's. A reservation that was
 * found is compared with the sender of the newest mail (puzzel-sender-check).
 *
 * Open tickets with a reservation that was not found are searched again by
 * the sync, a few per run (retryOpenTickets). That costs no AI call.
 */

const HOTEL_TIME_ZONE = 'Europe/Zurich';
const dayInHotel = dateTimeFormat('en-CA', { timeZone: HOTEL_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
/** Candidates kept per reservation for a person to choose from. */
const MAX_CANDIDATES = 8;
/** Open tickets without a hit are searched again after this time: the EMMA sync adds reservations all day. */
export const RETRY_AFTER_MS = 6 * 3600_000;
/** Tickets searched again per sync run. */
export const RETRIES_PER_RUN = 5;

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

/** Does the sender fit the reservation that was found? Null without a sender, or when nothing was found. */
async function senderOf(source: ReservationSource, sender: MailSender | null, request: GuestRequest, search: ReservationSearch): Promise<SenderCheck | null> {
  if (!sender || search.status !== 'found') return null;
  const { match, via } = search;
  // Without the stored addresses the names still tell a lot.
  const contacts = (await source.contactsOf?.(match.reservationId).catch(() => null)) ?? { names: [], mails: [] };
  return checkSender({ sender, request, match, via, contacts });
}

/** Search every request in turn with the same source (it keeps windows it already read), and compare what was found with the sender. */
export async function searchRequests(
  source: ReservationSource,
  requests: GuestRequest[],
  mailDay: string | null,
  sender: MailSender | null = null,
): Promise<StoredSearchResult[]> {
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
      sender: await senderOf(source, sender, request, search),
      note: search.note,
      steps: search.steps,
    });
  }
  return out;
}

/** A ticket's search should run (again): there is none yet, or it did not find every reservation and is old enough. */
export function searchDue(details: Pick<AnalysisDetails, 'requests' | 'reservationSearch'>, now: Date): boolean {
  if (!details.requests.length) return false;
  const last = details.reservationSearch;
  if (!last) return true;
  const age = now.getTime() - Date.parse(last.searchedAt);
  return last.results.some((r) => r.status === 'not_found') && !(age < RETRY_AFTER_MS);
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
        analysis: { select: { messagesHash: true, category: true, details: true, updatedAt: true } },
        messages: { select: { puzzelEmailId: true, direction: true, sentAt: true, fromName: true, fromAddress: true } },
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
      results: await searchRequests(source, details.requests, mailDay, newestSender(ticket.messages, details.sender)),
    };

    // Store it only with the analysis it was made for (a newer one brings its own search). The time of the
    // analysis stays: the sync compares it with the last loaded mails to see whether a new analysis is due.
    // Read again: the reply may have been stored while the search was running.
    const now = await this.prisma.puzzelTicketAnalysis.findUnique({ where: { ticketId }, select: { details: true } });
    const raw = now?.details ?? ticket.analysis.details;
    const base = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Prisma.JsonObject) : {};
    const saved = await this.prisma.puzzelTicketAnalysis.updateMany({
      where: { ticketId, messagesHash: ticket.analysis.messagesHash, updatedAt: ticket.analysis.updatedAt },
      data: {
        details: { ...base, reservationSearch: search as unknown as Prisma.InputJsonValue },
        updatedAt: ticket.analysis.updatedAt,
      },
    });
    const found = search.results.filter((r) => r.status === 'found').length;
    const doubt = search.results.filter((r) => r.sender && !r.sender.fits).length;
    this.log.log(
      `[Puzzel] Ticket ${ticket.reference}: Reservierungen gesucht, ${found}/${search.results.length} gefunden${doubt ? `, Absender passt bei ${doubt} nicht` : ''} (${Date.now() - started} ms)${saved.count ? '' : ', nicht gespeichert (Analyse inzwischen neu)'}`,
    );
    return search;
  }

  /**
   * For the sync: search open tickets again whose reservations were not all
   * found, longest waiting first. Never throws. Returns how many were searched.
   */
  async retryOpenTickets(now = new Date()): Promise<number> {
    try {
      const tickets = await this.prisma.puzzelTicket.findMany({
        where: {
          status: { in: ACTIVE_TICKET_STATUSES },
          team: { syncEnabled: true },
          analysis: { is: { category: { not: PuzzelTicketCategory.SPAM } } },
        },
        select: { id: true, team: { select: { name: true } }, analysis: { select: { details: true } } },
      });
      const due = tickets
        .filter((t) => isHomeTeam(t.team?.name, this.config.defaultTeamName))
        .map((t) => ({ id: t.id, details: normalizeAnalysisDetails(t.analysis?.details) }))
        .filter((t) => searchDue(t.details, now))
        .map((t) => ({ id: t.id, searchedAt: t.details.reservationSearch?.searchedAt ?? '' }))
        .sort((a, b) => a.searchedAt.localeCompare(b.searchedAt))
        .slice(0, RETRIES_PER_RUN);
      for (const t of due) await this.searchAfterAnalysis(t.id);
      return due.length;
    } catch (e) {
      this.log.warn(`[Puzzel] Reservierungen nicht erneut gesucht: ${safeErrorText(e)}`);
      return 0;
    }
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
