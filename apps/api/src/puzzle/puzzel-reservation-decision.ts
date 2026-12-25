import { reservationNumberVariants } from './puzzel-stored-reservations';
import type { GuestRequest, SearchStepKind, StoredReservationSearch, StoredSearchResult } from './puzzel-guest-request';
import type { ReservationCandidate } from './puzzel-reservation-match';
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
};

/** What a person asks for: this reservation belongs to this request of the mail. */
export type ReservationChoice = { requestIndex: number; reservationId: string };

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

/** One or more reservations confirmed with one click, each request once. */
export function parseChoices(raw: unknown, requests: number): ReservationChoice[] {
  if (!Array.isArray(raw) || !raw.length || raw.length > requests) throw new DecisionInputError('Es fehlt, welche Reservierung bestätigt wird.');
  const choices = raw.map((c) => parseChoice(c, requests));
  if (new Set(choices.map((c) => c.requestIndex)).size !== choices.length) throw new DecisionInputError('Pro Anfrage kann nur eine Reservierung bestätigt werden.');
  return choices;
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
};

/**
 * Which request each confirmed reservation belongs to: the one that names its
 * number, else the one it was confirmed for, unless a newer analysis has
 * another request it fits better.
 */
export function assignConfirmed(requests: Pick<GuestRequest, 'reservation'>[], confirmed: ConfirmedReservation[]): Map<number, ConfirmedReservation> {
  const out = new Map<number, ConfirmedReservation>();
  const open = (i: number) => i >= 0 && i < requests.length && !out.has(i);
  const left: ConfirmedReservation[] = [];
  for (const c of confirmed) {
    const i = requests.findIndex((r, n) => open(n) && !!r.reservation.reservationNumber && reservationNumberVariants(r.reservation.reservationNumber).includes(c.reservationId));
    if (i >= 0) out.set(i, c);
    else left.push(c);
  }
  const fits = (c: ConfirmedReservation, i: number) => !c.candidate || mayBeMeant(c.candidate, requests[i].reservation);
  for (const c of left) {
    const own = requests.length === 1 ? 0 : c.requestIndex;
    const other = requests.findIndex((_, n) => open(n) && fits(c, n));
    if (open(own) && (fits(c, own) || other < 0)) out.set(own, c);
    else if (other >= 0) out.set(other, c);
  }
  return out;
}

export const isConfirmed = (r: Pick<StoredSearchResult, 'status' | 'confirmed' | 'match'> | null | undefined): boolean => !!r?.confirmed && !!r.match;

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
    const confirmed = list.find((r) => r.decision === 'CONFIRMED');
    const tookWrong = list.some((r) => r.searchStatus === 'found' && (r.decision === 'REJECTED' ? r.suggested : !r.suggested));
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
