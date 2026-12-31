import { reservationNumberVariants } from './puzzel-stored-reservations';
import { bookingNumberQueries, emmaReservationNumber } from './puzzel-emma-reservations';
import { MAX_STAYS, type GuestRequest, type ReservationKeys, type SearchHit, type SearchStepKind, type StoredReservationSearch, type StoredSearchResult } from './puzzel-guest-request';
import { bareReference, sameReference, type ReservationCandidate } from './puzzel-reservation-match';
import { mayBeMeant } from './puzzel-search-plan';

/**
 * What a person says about the reservations of a ticket: "this is the right
 * one" or "not this one". It is kept apart from the analysis, which is made
 * again with every new mail, and counts more than any search: a confirmed
 * reservation is not searched for again, and a rejected one is not offered
 * again. Confirming also starts the invoice step. Pure functions.
 */

export type ReservationDecision = {
  reservationId: string;
  decision: 'CONFIRMED' | 'REJECTED';
  /** Which request of the analysis it was decided for; a newer analysis may order them differently. */
  requestIndex: number;
  /** Decided before the guest's newest mail was here: that mail may be about another stay. */
  beforeNewestMail?: boolean;
};

/** What a person asks for: this reservation belongs to this request of the mail. */
export type ReservationChoice = { requestIndex: number; reservationId: string };

/** What one click has changed, for the search that follows it. */
export type DecisionChange = {
  /** For these requests exactly these reservations. */
  chosen?: ReservationChoice[];
  /** Not for this request; another one of the ticket can have it. */
  released?: ReservationChoice;
  /** What was said against this reservation is taken back, for every request. */
  forgiven?: string;
};

export class DecisionInputError extends Error {}

/** EMMA's reservation numbers have ten digits; people leave out the zeros in front and add spaces. */
export function reservationIdFrom(value: unknown): string {
  const digits = typeof value === 'string' || typeof value === 'number' ? String(value).replace(/[\s.\-/]/g, '') : '';
  if (!/^\d{6,10}$/.test(digits)) throw new DecisionInputError('Das ist keine Reservierungsnummer aus EMMA. Sie hat bis zu 10 Ziffern, zum Beispiel 0123456789.');
  return digits.padStart(10, '0');
}

export function parseChoice(raw: unknown, requests: number): ReservationChoice {
  const c = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const requestIndex = c.requestIndex ?? 0;
  if (typeof requestIndex !== 'number' || !Number.isInteger(requestIndex) || requestIndex < 0 || requestIndex >= requests) {
    throw new DecisionInputError('Diese Anfrage gibt es im Ticket nicht mehr. Bitte die Seite neu laden.');
  }
  return { requestIndex, reservationId: reservationIdFrom(c.reservationId) };
}

/**
 * One or more reservations confirmed with one click. A request can have
 * several: all stays of a guest in some months, or all rooms of a booking.
 */
export function parseChoices(raw: unknown, requests: number): ReservationChoice[] {
  if (!Array.isArray(raw) || !raw.length) throw new DecisionInputError('Es fehlt, welche Reservierung bestätigt wird.');
  if (raw.length > MAX_STAYS) throw new DecisionInputError(`Es können höchstens ${MAX_STAYS} Reservierungen auf einmal bestätigt werden.`);
  const choices = raw.map((c) => parseChoice(c, requests));
  return choices.filter((c, i) => choices.findIndex((x) => x.requestIndex === c.requestIndex && x.reservationId === c.reservationId) === i);
}

/** How the search had a reservation when a person decided about it; stored for the hit rate. */
export function searchedAs(search: StoredReservationSearch | null, choice: ReservationChoice): { searchStatus: string | null; searchVia: SearchStepKind | null; suggested: boolean } {
  const r = search?.results.find((x) => x.requestIndex === choice.requestIndex);
  // Not searched, or a person had decided already: says nothing about the search.
  if (!r || r.confirmed) return { searchStatus: null, searchVia: null, suggested: false };
  return {
    searchStatus: r.status,
    searchVia: r.via,
    suggested: [r.match, ...r.candidates].some((h) => h?.reservationId === choice.reservationId),
  };
}

export type ConfirmedReservation = ReservationChoice & {
  /** As the hotel system lists it; null when it is not known here. */
  candidate: ReservationCandidate | null;
} & Pick<ReservationDecision, 'beforeNewestMail'>;

/** The mail names a number, but none of this stay, or dates it does not touch. */
function namesAnotherStay(r: ReservationKeys, { reservationId, candidate }: ConfirmedReservation): boolean {
  const own = [reservationId, ...(candidate?.references ?? [])];
  // Codes and booking numbers can only be compared when those of the stay are known.
  const isNumber = (n: string) => (own.length > 1 ? bookingNumberQueries(n).length > 0 : n === r.reservationNumber && !!emmaReservationNumber(n));
  const numbers = [r.reservationNumber, r.bookingReference].filter((n): n is string => !!n && isNumber(n));
  if (numbers.length) return !numbers.some((n) => sameReference(bareReference(n), own));
  if (!candidate) return false;
  const { arrivalDate, departureDate } = candidate;
  const outside = (!!r.periodFrom && !!departureDate && departureDate < r.periodFrom) || (!!r.periodTo && !!arrivalDate && arrivalDate > r.periodTo);
  // Names are left aside: another one in the mail is often just the person who writes.
  return outside || !mayBeMeant({ ...candidate, guestNames: [] }, r);
}

/** What people have decided for single requests of an analysis, by requestIndex. */
export type DecidedRequests = {
  stays: Map<number, string[]>;
  /** Reservations that are not for this request; another one of the ticket can have them. */
  notThis: Map<number, string[]>;
};

/**
 * The search before knows which request has which reservation; the click before
 * this search changes that. Two requests can have the same reservation, and it
 * need not fit what the mail says: the person has seen both. before: of the same
 * analysis, a new one may order its requests differently.
 */
export function decidedRequests(before: StoredSearchResult[], { chosen = [], released, forgiven }: DecisionChange = {}): DecidedRequests {
  const stays = new Map(before.map((r) => [r.requestIndex, confirmedStays(r).map((s) => s.reservationId)]));
  const notThis = new Map(before.map((r) => [r.requestIndex, (r.notThis ?? []).filter((id) => id !== forgiven)]));
  const asked = new Set(chosen.map((c) => c.requestIndex));
  for (const i of asked) {
    const ids = chosen.filter((c) => c.requestIndex === i).map((c) => c.reservationId);
    stays.set(i, ids);
    notThis.set(i, (notThis.get(i) ?? []).filter((id) => !ids.includes(id)));
  }
  if (released) {
    const { requestIndex: i, reservationId } = released;
    stays.set(i, (stays.get(i) ?? []).filter((id) => id !== reservationId));
    notThis.set(i, [...(notThis.get(i) ?? []).filter((id) => id !== reservationId), reservationId]);
  }
  return { stays, notThis };
}

/** Does this outcome say the same about which request has which reservation? */
export const sameDecided = (a: StoredSearchResult[], b: StoredSearchResult[]): boolean => {
  const of = (results: StoredSearchResult[]) => JSON.stringify(results.map((r) => [r.requestIndex, confirmedStays(r).map((s) => s.reservationId), r.notThis ?? []]));
  return of(a) === of(b);
};

/**
 * Which request each confirmed reservation belongs to: those a person has
 * decided it for (decided). For a new analysis the one that names its number,
 * else the one it was confirmed for, unless another request fits it better. A request can have several. When the guest has written since and
 * names another stay, it does not count for that request, which is then
 * searched like any other. What was decided with the newest mail at hand
 * stays: a person may have corrected a wrong number in it.
 */
export function assignConfirmed(requests: Pick<GuestRequest, 'reservation'>[], confirmed: ConfirmedReservation[], decided: DecidedRequests = decidedRequests([])): Map<number, ConfirmedReservation[]> {
  const out = new Map<number, ConfirmedReservation[]>();
  const open = (i: number) => !out.has(i);
  const put = (i: number, c: ConfirmedReservation) => out.set(i, [...(out.get(i) ?? []), c]);
  const barred = (c: ConfirmedReservation, i: number) => !!decided.notThis.get(i)?.includes(c.reservationId);
  requests.forEach((_, i) => {
    const stays = confirmed.filter((c) => decided.stays.get(i)?.includes(c.reservationId));
    if (stays.length) out.set(i, stays);
  });
  const placed = new Set([...out.values()].flat());
  const left: ConfirmedReservation[] = [];
  for (const c of confirmed.filter((x) => !placed.has(x))) {
    const i = requests.findIndex((r, n) => open(n) && !barred(c, n) && !!r.reservation.reservationNumber && reservationNumberVariants(r.reservation.reservationNumber).includes(c.reservationId));
    if (i >= 0) put(i, c);
    else left.push(c);
  }
  // Several confirmed for one request, like two rooms: the mail names one of them and still means them all.
  const byNumber = new Map(out);
  const namedWith = (c: ConfirmedReservation, i: number) => !!byNumber.get(i)?.some((x) => x.beforeNewestMail && x.requestIndex === c.requestIndex);
  const isOver = (c: ConfirmedReservation, i: number) => !!c.beforeNewestMail && !namedWith(c, i) && namesAnotherStay(requests[i].reservation, c);
  const fits = (c: ConfirmedReservation, i: number) => !barred(c, i) && (!c.candidate || mayBeMeant(c.candidate, requests[i].reservation)) && !isOver(c, i);
  for (const c of left) {
    const own = requests.length === 1 ? 0 : c.requestIndex;
    const known = own >= 0 && own < requests.length;
    if (known && fits(c, own)) {
      put(own, c);
      continue;
    }
    // First a request that has none yet.
    const free = requests.findIndex((_, n) => open(n) && fits(c, n));
    const other = free >= 0 ? free : requests.findIndex((_, n) => fits(c, n));
    if (other >= 0) put(other, c);
    else if (known && !barred(c, own) && !isOver(c, own)) put(own, c);
  }
  return out;
}

export const isConfirmed = (r: Pick<StoredSearchResult, 'confirmed' | 'match'> | null | undefined): boolean => !!r?.confirmed && !!r.match;

/** The reservations a person confirmed for a request; empty as long as nobody has. */
export const confirmedStays = (r: Pick<StoredSearchResult, 'confirmed' | 'match' | 'more'> | null | undefined): SearchHit[] =>
  r?.confirmed && r.match ? [r.match, ...r.more] : [];

// ---------------------------------------------------------------------------
// Hit rate
// ---------------------------------------------------------------------------

export type DecisionRow = ReservationDecision & { ticketId: string; searchStatus: string | null; suggested: boolean };

export type SearchQuality = {
  /** Found by itself, and a person confirmed it. */
  right: number;
  /** Only offered, and a person picked it. */
  suggested: number;
  /** Taken by itself, but it was another one. */
  wrong: number;
  /** Not found: a person entered the number. */
  notFound: number;
};

/** How good the search was, judged by what people decided. Each request of a ticket counts once. */
export function searchQuality(rows: DecisionRow[]): SearchQuality {
  const out: SearchQuality = { right: 0, suggested: 0, wrong: 0, notFound: 0 };
  const byRequest = new Map<string, DecisionRow[]>();
  for (const r of rows) {
    const key = `${r.ticketId}#${r.requestIndex}`;
    byRequest.set(key, [...(byRequest.get(key) ?? []), r]);
  }
  for (const list of byRequest.values()) {
    const taken = list.filter((r) => r.decision === 'CONFIRMED');
    // Several for one request: what the search had among them counts.
    const confirmed = taken.find((r) => r.suggested) ?? taken[0];
    const tookWrong = list.some((r) => r.searchStatus === 'found' && (r.decision === 'REJECTED' ? r.suggested : !confirmed.suggested));
    if (tookWrong) out.wrong++;
    // Only offers were turned down, or the search had no part in it: nothing is known.
    else if (!confirmed?.searchStatus) continue;
    else if (!confirmed.suggested) out.notFound++;
    // Found by itself only after a person had turned down other offers: still their work.
    else if (confirmed.searchStatus === 'found' && !list.some((r) => r.decision === 'REJECTED')) out.right++;
    else out.suggested++;
  }
  return out;
}
