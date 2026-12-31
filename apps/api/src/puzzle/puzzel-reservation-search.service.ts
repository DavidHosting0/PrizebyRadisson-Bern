import { dateTimeFormat } from '@housekeeping/shared';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma, PuzzelMessageDirection, PuzzelTicketCategory } from '@prisma/client';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  MAX_STAYS,
  RESERVATION_FIELDS,
  normalizeAnalysisDetails,
  offerFirstName,
  type AnalysisDetails,
  type GuestRequest,
  type SearchHit,
  type SearchStepKind,
  type SenderCheck,
  type StoredReservationSearch,
  type StoredSearchResult,
} from './puzzel-guest-request';
import { EmmaReservationSource, LIVE_SOURCE, maxEmmaReads } from './puzzel-emma-reservations';
import type { HotelEmma } from './puzzel-hotel-emma';
import { assignConfirmed, decidedRequests, sameDecided, type ConfirmedReservation, type DecisionChange, type ReservationDecision } from './puzzel-reservation-decision';
import { isPlaceholderName, sameGuest, sameReference, sameRoom, type ReservationCandidate, type ReservationContacts, type ReservationSource } from './puzzel-reservation-match';
import { awaitsEmma } from './puzzel-reply';
import { findReservation, type ReservationSearch } from './puzzel-search-plan';
import { checkSender, newestSender, type MailSender } from './puzzel-sender-check';
import { ACTIVE_TICKET_STATUSES, readEach, safeErrorText, workThrough } from './puzzel-sync-logic';
import { STORED_SOURCE, StoredReservationSource } from './puzzel-stored-reservations';
import { NO_EMMA, PuzzelTicketHotelService } from './puzzel-ticket-hotel.service';

/**
 * After each analysis: look for every reservation the guest mentions, in
 * EMMA itself and in the reservations PrizeBern keeps from EMMA
 * (puzzel-emma-reservations), following each one's search plan, and
 * store the outcome with the analysis (details.reservationSearch). Only
 * reads; never writes to EMMA or Puzzel. A reservation that was found is
 * compared with the sender of the newest mail (puzzel-sender-check).
 *
 * Each ticket is searched in the EMMA of its own hotel
 * (puzzel-ticket-hotel.service). The reservations PrizeBern keeps are Bern's,
 * so they stand only behind Bern's; for another hotel nothing is stored while
 * its EMMA does not answer, and the sync tries again later.
 *
 * Open tickets with a reservation that was not found are searched again by
 * the sync, some per run (retryOpenTickets). That costs no AI call.
 *
 * What a person decided about a ticket's reservations comes first
 * (puzzel-reservation-decision): a confirmed one is taken without a search, a
 * rejected one is left out.
 */

const HOTEL_TIME_ZONE = 'Europe/Zurich';
const dayInHotel = dateTimeFormat('en-CA', { timeZone: HOTEL_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
/** Open tickets without a hit are searched again after this time: the EMMA sync adds reservations all day. */
export const RETRY_AFTER_MS = 6 * 3600_000;
/** Sooner when EMMA did not answer: the reply waits for it. */
export const EMMA_RETRY_AFTER_MS = 10 * 60_000;
/** Tickets searched again per sync run, for each hotel. */
export const RETRIES_PER_RUN = 25;
/** Tickets of one hotel searched at the same time: each one asks its EMMA one thing after the other. */
const SEARCHES_AT_ONCE = 3;
/** The search looked only into the EMMA of another hotel. The page says "in EMMA". */
const OTHER_HOTEL_SOURCE = 'emma_hotel';
const CUT_OFF_NOTE = 'Nicht zu Ende gesucht: Das Ticket braucht zu viele Abfragen in EMMA. Bitte die Reservierungsnummer von Hand eintragen.';
/** After a search without an answer from EMMA the sync leaves the ticket alone for this time. */
const NO_ANSWER_PAUSE_MS = 3600_000;
const inOneText = (decisions: object[]): string => decisions.map((d) => JSON.stringify(d)).sort().join();
const DECISION = { reservationId: true, decision: true, requestIndex: true, updatedAt: true } satisfies Prisma.PuzzelTicketReservationSelect;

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

const hit = (c: ReservationCandidate): SearchHit => {
  const guestName = c.guestNames.find((n) => !isPlaceholderName(n)) ?? null;
  return {
    reservationId: c.reservationId,
    label: c.label,
    stay: {
      guestName,
      arrivalDate: c.arrivalDate,
      departureDate: c.departureDate,
      roomNumber: c.roomNumber ?? null,
      // The client of a private booking is the guest.
      companies: [...new Set(c.companyNames ?? [])].filter((n) => !guestName || !sameGuest(n, [guestName])).slice(0, 3),
      references: [...new Set(c.references ?? [])].slice(0, 3),
    },
  };
};

/**
 * The hotel system as one ticket sees it: without the reservations a person
 * turned down, and each reservation is opened only once.
 */
function forTicket(source: ReservationSource, rejected: string[]): ReservationSource {
  const left = (list: ReservationCandidate[]) => (rejected.length ? list.filter((c) => !rejected.includes(c.reservationId)) : list);
  const opened = new Map<string, Promise<ReservationContacts>>();
  return {
    findByNumber: async (kind, value) => left(await source.findByNumber(kind, value)),
    findByStay: async (from, to) => left(await source.findByStay(from, to)),
    ...(source.findForStep
      ? {
          findForStep: async (query, match) => {
            const answer = await source.findForStep!(query, match);
            return { ...answer, list: left(answer.list) };
          },
        }
      : {}),
    ...(source.canFindByNumber ? { canFindByNumber: (kind) => source.canFindByNumber!(kind) } : {}),
    ...(source.canFindStays ? { canFindStays: (query, match) => source.canFindStays!(query, match) } : {}),
    ...(source.findByAddress ? { findByAddress: async (address, from, to) => left(await source.findByAddress!(address, from, to)) } : {}),
    ...(source.contactsOf
      ? {
          contactsOf: (id) => {
            const known = opened.get(id) ?? source.contactsOf!(id);
            opened.set(id, known);
            return known;
          },
        }
      : {}),
  };
}

/** Does the sender fit the reservation that was found? Null without a sender, or when nothing was found. */
async function senderOf(source: ReservationSource, sender: MailSender | null, request: GuestRequest, found: { match: ReservationCandidate; via: SearchStepKind } | null): Promise<SenderCheck | null> {
  if (!sender || !found) return null;
  const { match, via } = found;
  // Without the stored addresses the names still tell a lot.
  const contacts = (await source.contactsOf?.(match.reservationId).catch(() => null)) ?? { names: [], mails: [] };
  // Found by an address: then it stands in the reservation.
  const by = via === 'addressStay' || via === 'addressPeriod' ? request.reservation.guestEmail : null;
  if (by) return checkSender({ sender, request, match, via, contacts: { ...contacts, mails: [...contacts.mails, by] } });
  return checkSender({ sender, request, match, via, contacts });
}

const valueOf = <T>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null);

/** Several reservations for one request, each with whether the sender fits it: another guest can have the same name. */
async function comparedHits(source: ReservationSource, sender: MailSender | null, request: GuestRequest, list: ReservationCandidate[], via: (c: ReservationCandidate) => SearchStepKind): Promise<SearchHit[]> {
  const checks = await readEach(list, (match) => senderOf(source, sender, request, { match, via: via(match) }));
  return list.map((c, i) => ({ ...hit(c), sender: checks[i] ? valueOf(checks[i]) : null }));
}

/** The mail names this very stay by its number. Days are only a period here (datesAsPeriod). */
const isNamed = ({ bookingReference, reservationNumber }: GuestRequest['reservation'], c: ReservationCandidate): boolean =>
  [bookingReference, reservationNumber].some((n) => !!n && sameReference(n, [c.reservationId, ...(c.references ?? [])]));

/** Which of the offered ones are the sender's? A colleague who forwards the mail says nothing about that. */
const offeredHits = async (...[source, sender, request, list]: [ReservationSource, MailSender | null, GuestRequest, ReservationCandidate[]]): Promise<SearchHit[]> =>
  (await comparedHits(source, sender, request, list, (c) => (isNamed(request.reservation, c) ? 'bookingReference' : 'guestMailWindow'))).map((h) => (h.sender?.reason === 'hotel' ? { ...h, sender: null } : h));

/** What the search before had about a reservation, with whether the sender fits it. */
function lastSeen(before: StoredSearchResult[], reservationId: string): SearchHit | null {
  for (const { match, more, candidates, sender } of before) {
    const seen = [match, ...more, ...candidates].find((h) => h?.reservationId === reservationId);
    // A single hit has the check beside it, not in it.
    if (seen) return { ...seen, sender: seen.sender ?? (seen === match ? sender : null) ?? null };
  }
  return null;
}

/** The reservations a person confirmed for a request, by arrival. Their numbers may be ones that PrizeBern does not have. */
async function confirmedResult(
  source: ReservationSource,
  requestIndex: number,
  request: GuestRequest,
  confirmed: ConfirmedReservation[],
  sender: MailSender | null,
  before: StoredSearchResult[],
): Promise<StoredSearchResult> {
  const arrival = (c: ConfirmedReservation) => c.candidate?.arrivalDate ?? '9999';
  const stays = [...confirmed].sort((a, b) => arrival(a).localeCompare(arrival(b)));
  // Like a number in the mail: the person knows the stay.
  const known = await comparedHits(source, sender, request, stays.flatMap((s) => s.candidate ?? []), () => 'reservationNumber');
  // One that cannot be read now keeps what was known, above all that the sender does not fit.
  const hits = stays.map(
    ({ reservationId }): SearchHit =>
      known.find((h) => h.reservationId === reservationId) ?? lastSeen(before, reservationId) ?? { reservationId, label: `Reservierung ${reservationId}`, stay: null, sender: null },
  );
  const checks = hits.flatMap((h) => h.sender ?? []);
  const [match, ...more] = hits.length > 1 ? hits : hits.map(({ sender: _, ...h }) => h);
  return {
    requestIndex,
    status: 'found',
    via: null,
    match,
    more,
    confirmed: true,
    candidates: [],
    // The invoices of all of them go to the sender.
    sender: checks.find((c) => !c.fits) ?? checks[0] ?? null,
    note: null,
    steps: [],
  };
}

const NUMBER_NOT_COMPARED = 'Ohne EMMA lässt sich nicht prüfen, zu welcher Reservierung die Buchungsnummer gehört.';

/**
 * The stored reservations do not have the numbers of the platforms. So nobody
 * can tell yet whether the mail means the stay confirmed before (assignConfirmed
 * left it out) or the one found by name: both are offered until EMMA answers.
 */
function withoutEmma(search: ReservationSearch, { reservation }: GuestRequest, confirmedBefore: ReservationCandidate[]): ReservationSearch {
  if (search.status !== 'found' || search.via === 'reservationNumber' || !reservation.bookingReference || !confirmedBefore.length) return search;
  if (confirmedBefore.some((c) => c.reservationId === search.match.reservationId)) return search;
  return { status: 'choose', candidates: [...confirmedBefore, search.match], note: NUMBER_NOT_COMPARED, steps: search.steps };
}

/**
 * Search every request in turn with the same source (it keeps windows it
 * already read), and compare what was found with the sender. What a person
 * decided about the ticket's reservations counts more than the search.
 * before: the results of the search before, for the same analysis. change: what
 * the click before this search was about.
 */
export async function searchRequests(
  hotel: ReservationSource,
  requests: GuestRequest[],
  mailDay: string | null,
  sender: MailSender | null = null,
  decisions: ReservationDecision[] = [],
  before: StoredSearchResult[] = [],
  change: DecisionChange = {},
): Promise<StoredSearchResult[]> {
  const source = forTicket(hotel, []);
  const rejected = decisions.filter((d) => d.decision === 'REJECTED').map((d) => d.reservationId);
  const taken = decisions.filter((d) => d.decision === 'CONFIRMED');
  const read = await readEach(taken, (d) => source.findByNumber('reservationNumber', d.reservationId).catch(() => []));
  const known = taken.map(({ reservationId, requestIndex, beforeNewestMail }, i): ConfirmedReservation => ({ reservationId, requestIndex, beforeNewestMail, candidate: valueOf(read[i])?.[0] ?? null }));
  const decidedFor = decidedRequests(before, change);
  const confirmed = assignConfirmed(requests, known, decidedFor);
  const notUsed = known.filter((k) => ![...confirmed.values()].some((stays) => stays.includes(k))).flatMap((k) => k.candidate ?? []);
  const leftOut = () => (hotel instanceof EmmaReservationSource ? hotel.leftOut : 0);

  const out: StoredSearchResult[] = [];
  for (const [requestIndex, request] of requests.entries()) {
    const decided = confirmed.get(requestIndex);
    const notThis = decidedFor.notThis.get(requestIndex) ?? [];
    const kept = notThis.length ? { notThis } : {};
    if (decided) {
      out.push({ ...(await confirmedResult(source, requestIndex, request, decided, sender, before)), ...kept });
      continue;
    }
    // Turned down for another request: here it is still one to choose, if it was before.
    const seen = before.find((r) => r.requestIndex === requestIndex);
    const offeredHere = [seen?.match, ...(seen?.candidates ?? [])].map((h) => h?.reservationId);
    const without = [...notThis, ...rejected.filter((id) => !offeredHere.includes(id))];
    const leftOutBefore = leftOut();
    const asked = await findReservation(forTicket(source, without), request.reservation, { mailDay, action: request.action, senderAddress: sender?.address, allStays: request.allStays });
    const search = hotel instanceof EmmaReservationSource && !hotel.down ? asked : withoutEmma(asked, request, notUsed);
    const nothing = !RESERVATION_FIELDS.some((f) => request.reservation[f]) && !search.steps.length;
    // EMMA was not asked for everything: "not found" would not be true. Like a request nobody has searched, it is left to a person.
    const cutOff = search.status === 'not_found' && leftOut() > leftOutBefore;
    const offered = search.status === 'choose' ? search.candidates.slice(0, MAX_STAYS) : [];
    const tooMany = search.status === 'choose' && search.candidates.length > MAX_STAYS ? ` Von ${search.candidates.length} werden nur die ersten ${MAX_STAYS} gezeigt.` : '';
    const result: StoredSearchResult = {
      requestIndex,
      status: nothing || cutOff ? 'skipped' : search.status,
      via: search.status === 'found' ? search.via : null,
      match: search.status === 'found' ? hit(search.match) : null,
      more: [],
      // Two requests about the same stay: confirmed once is enough.
      confirmed: search.status === 'found' && known.some((k) => k.reservationId === search.match.reservationId),
      // All stays of a guest are ticked together: the name alone does not show whose they are.
      candidates: request.allStays ? await offeredHits(source, sender, request, offered) : offered.map(hit),
      ...kept,
      sender: await senderOf(source, sender, request, search.status === 'found' ? search : null),
      note: cutOff ? CUT_OFF_NOTE : search.note && `${search.note}${tooMany}`,
      steps: search.steps,
    };
    const byRoom = search.status === 'found' && sameRoom(request.reservation.roomNumber, search.match.roomNumber);
    out.push(search.status === 'found' && !byRoom ? offerFirstName(result, search.match.guestNames) : result);
  }
  return out;
}

/** A ticket's search should run (again): there is none yet, or it did not find every reservation and is old enough. */
export function searchDue(details: Pick<AnalysisDetails, 'requests' | 'reservationSearch'>, now: Date): boolean {
  if (!details.requests.length) return false;
  const last = details.reservationSearch;
  if (!last) return true;
  const age = now.getTime() - Date.parse(last.searchedAt);
  if (awaitsEmma(details)) return !(age < EMMA_RETRY_AFTER_MS);
  return last.results.some((r) => r.status === 'not_found') && !(age < RETRY_AFTER_MS);
}

@Injectable()
export class PuzzelReservationSearchService {
  private readonly log = new Logger(PuzzelReservationSearchService.name);
  /** Ticket → until when the sync does not search it again: EMMA gave no answer. */
  private readonly pausedUntil = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipherService,
    private readonly hotels: PuzzelTicketHotelService,
  ) {}

  /**
   * Where this ticket's reservations are searched: the EMMA of its hotel. For
   * Bern the stored ones stand behind it, or answer alone while EMMA cannot be
   * asked. noAnswer: another hotel's EMMA is silent, so the outcome says nothing.
   */
  private async openSource(hotel: HotelEmma, reference: string, requests: number): Promise<{ source: ReservationSource; name: () => string; noAnswer: () => boolean }> {
    const stored = hotel.home ? new StoredReservationSource(this.prisma, this.cipher, hotel.hotelId) : null;
    const available = await hotel.reader.isAvailable().catch(() => false);
    if (!available && stored) return { source: stored, name: () => STORED_SOURCE, noAnswer: () => false };
    const onError = (e: unknown) =>
      this.log.warn(`[Puzzel] Ticket ${reference}: EMMA (${hotel.label}) nicht erreichbar${stored ? ', suche in den gespeicherten Reservierungen' : ''}: ${safeErrorText(e)}`);
    const live = new EmmaReservationSource(hotel.reader, stored, hotel.hotelId, onError, maxEmmaReads(requests));
    live.down = !available;
    return { source: live, name: () => (!stored ? OTHER_HOTEL_SOURCE : live.answered && !live.down ? LIVE_SOURCE : STORED_SOURCE), noAnswer: () => !stored && live.down };
  }

  /**
   * Search the ticket's reservations and store the outcome with its analysis.
   * Returns null when there is nothing to search (no analysis, advertising).
   * Throws ReservationSearchUnavailableError when the ticket's hotel has no
   * EMMA sign-in, or its EMMA does not answer. decided: a person has just said
   * which reservation it is; that is stored in any case.
   */
  async searchTicket(ticketId: string, opts: { decided?: DecisionChange } = {}): Promise<StoredReservationSearch | null> {
    const ticket = await this.prisma.puzzelTicket.findUniqueOrThrow({
      where: { id: ticketId },
      select: {
        reference: true,
        openedAt: true,
        team: { select: { id: true, name: true } },
        analysis: { select: { messagesHash: true, category: true, details: true, updatedAt: true } },
        messages: { select: { puzzelEmailId: true, direction: true, sentAt: true, createdAt: true, fromName: true, fromAddress: true, bodyText: true, bodyHtml: true } },
        reservationDecisions: { orderBy: { updatedAt: 'asc' }, select: DECISION },
      },
    });
    if (!ticket.analysis || ticket.analysis.category === PuzzelTicketCategory.SPAM) return null;
    const hotel = await this.hotels.ofTeam(ticket.team);
    if (!hotel) throw new ReservationSearchUnavailableError(NO_EMMA);
    const details = normalizeAnalysisDetails(ticket.analysis.details);
    if (!details.requests.length) return null;

    const mailDay = mailDayOf(ticket.messages, ticket.openedAt);
    const started = Date.now();
    // Since when the guest's newest mail is here: whoever decided later could read it.
    const newestMailAt = Math.max(0, ...ticket.messages.filter((m) => m.direction === PuzzelMessageDirection.INBOUND).map((m) => m.createdAt.getTime()));
    const decisions = ticket.reservationDecisions.map(({ updatedAt, ...d }): ReservationDecision => ({ ...d, beforeNewestMail: updatedAt.getTime() < newestMailAt }));
    const { source, name, noAnswer } = await this.openSource(hotel, ticket.reference, details.requests.length);
    const results = await searchRequests(source, details.requests, mailDay, newestSender(ticket.messages, details.sender), decisions, details.reservationSearch?.results, opts.decided);
    if (noAnswer() && !opts.decided) {
      this.pausedUntil.set(ticketId, started + NO_ANSWER_PAUSE_MS);
      throw new ReservationSearchUnavailableError(`EMMA von ${hotel.label} antwortet gerade nicht. Bitte später noch einmal suchen.`);
    }
    this.pausedUntil.delete(ticketId);
    if ((await this.hotels.ofTicket(ticketId))?.hotelId !== hotel.hotelId) {
      throw new ReservationSearchUnavailableError('Das Ticket gehört inzwischen zu einem anderen Hotel. Bitte die Seite neu laden.');
    }
    const search: StoredReservationSearch = { searchedAt: new Date().toISOString(), source: name(), mailDay, results };
    // A person decided meanwhile, and that click searches too: this outcome does not know of it and must not replace that one.
    const decided = await this.prisma.puzzelTicketReservation.findMany({ where: { ticketId }, select: DECISION });
    if (inOneText(decided) !== inOneText(ticket.reservationDecisions)) {
      this.log.log(`[Puzzel] Ticket ${ticket.reference}: Ergebnis der Suche verworfen (inzwischen wurde über eine Reservierung entschieden)`);
      return search;
    }

    // Store it only with the analysis it was made for (a newer one brings its own search). The time of the
    // analysis stays: the sync compares it with the last loaded mails to see whether a new analysis is due.
    // Read again: the reply may have been stored while the search was running.
    const now = await this.prisma.puzzelTicketAnalysis.findUnique({ where: { ticketId }, select: { details: true } });
    const raw = now?.details ?? ticket.analysis.details;
    // The same for a click that has already stored its own: only that outcome knows which request it was for.
    if (!opts.decided && !sameDecided(normalizeAnalysisDetails(raw).reservationSearch?.results ?? [], details.reservationSearch?.results ?? [])) return search;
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
   * found, longest waiting first, some for each hotel. Never throws. Returns
   * how many were searched.
   */
  async retryOpenTickets(now = new Date()): Promise<number> {
    try {
      const tickets = await this.prisma.puzzelTicket.findMany({
        where: {
          status: { in: ACTIVE_TICKET_STATUSES },
          team: { syncEnabled: true },
          analysis: { is: { category: { not: PuzzelTicketCategory.SPAM } } },
        },
        select: { id: true, team: { select: { id: true, name: true } }, analysis: { select: { details: true } } },
      });
      const teams = new Map(tickets.flatMap(({ team }) => (team ? [[team.id, team]] : [])));
      const hotels = await Promise.all([...teams.values()].map(async (team) => ({ team, hotel: await this.hotels.ofTeam(team) })));
      let searched = 0;
      // Bern first: another hotel's EMMA that does not answer must not keep it waiting.
      for (const { team, hotel } of hotels.sort((a, b) => Number(b.hotel?.home ?? false) - Number(a.hotel?.home ?? false))) {
        if (!(await this.hotels.canSearch(hotel))) continue;
        const due = tickets
          .filter((t) => t.team?.id === team.id && (this.pausedUntil.get(t.id) ?? 0) <= now.getTime())
          .map((t) => ({ id: t.id, details: normalizeAnalysisDetails(t.analysis?.details) }))
          .filter((t) => searchDue(t.details, now))
          .map((t) => ({ id: t.id, searchedAt: t.details.reservationSearch?.searchedAt ?? '', waits: awaitsEmma(t.details) }))
          // First those whose reply waits for EMMA.
          .sort((a, b) => Number(b.waits) - Number(a.waits) || a.searchedAt.localeCompare(b.searchedAt))
          .slice(0, RETRIES_PER_RUN);
        const search = async (t: { id: string }): Promise<boolean> => {
          await this.searchAfterAnalysis(t.id);
          searched++;
          // No answer for this one: the next would only wait for nothing too.
          return !this.pausedUntil.has(t.id);
        };
        // The first one alone: when EMMA needs a new sign-in, that happens once.
        const [first, ...rest] = due;
        if (first && (await search(first))) await workThrough(rest, SEARCHES_AT_ONCE, search);
      }
      return searched;
    } catch (e) {
      this.log.warn(`[Puzzel] Reservierungen nicht erneut gesucht: ${safeErrorText(e)}`);
      return 0;
    }
  }

  /** Like searchTicket, for after an analysis: never throws, skips hotels without EMMA quietly. */
  async searchAfterAnalysis(ticketId: string): Promise<void> {
    try {
      await this.searchTicket(ticketId);
    } catch (e) {
      if (e instanceof ReservationSearchUnavailableError) return;
      this.log.warn(`[Puzzel] Reservierungssuche für Ticket ${ticketId} fehlgeschlagen: ${safeErrorText(e)}`);
    }
  }
}
