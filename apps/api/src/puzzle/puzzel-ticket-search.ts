import { isHotelAddress } from './puzzel-sender-check';
import type { AnalysisDetails, StoredReservationSearch } from './puzzel-guest-request';
import { isPlaceholderName, nameWords } from './puzzel-reservation-match';

/**
 * Finding tickets: the words of a search, what the list shows about the
 * reservation search, and what makes two tickets belong together. Pure
 * functions; the database part is in puzzel-ticket-finder.service.ts.
 */

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

const MAX_WORDS = 8;

/** The words of a search; a ticket must have every one of them, anywhere. */
export function searchWords(q: string): string[] {
  const words = q
    .split(/\s+/)
    .map((w) => w.replace(/^[#"'„“”‚‘’«»(<[,;:]+|["'„“”‚‘’«»)>\],;:!?]+$/g, ''))
    .filter(Boolean);
  return [...new Set(words)].slice(0, MAX_WORDS);
}

/** A reservation or booking number without its leading zeros, which guests leave out; null for other words and short numbers. */
export function longNumber(word: string): string | null {
  const short = word.replace(/^0+/, '');
  return /^\d{7,}$/.test(word) && short.length >= 6 ? short : null;
}

/**
 * How one word may be written in the mails: "Müller" also as "Mueller" or
 * "Muller" and "Mueller" as "Müller"; "0175792544" also without the leading
 * zeros.
 */
export function wordVariants(word: string): string[] {
  // The short form is part of the long one: one pattern finds both.
  if (/^\d+$/.test(word)) return [longNumber(word) ?? word];
  const w = word.toLowerCase().normalize('NFC');
  const twoLetters = w.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  const plain = w.normalize('NFD').replace(/\p{M}+/gu, '');
  const umlauts = w.replace(/ae/g, 'ä').replace(/oe/g, 'ö').replace(/ue/g, 'ü');
  return [...new Set([w, twoLetters, plain, umlauts])];
}

/** Text for a LIKE pattern: "%", "_" and "\" stand for themselves. Prisma's `contains` does not do this. */
export const likeText = (s: string): string => s.replace(/[\\%_]/g, '\\$&');

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

export type ListReservationStatus = 'found' | 'choose' | 'not_found';

/**
 * One word for the reservation search of a ticket: what is left to do. With
 * several reservations the least finished one counts; null when nothing was
 * searched (another hotel, no reservation in the mail, no analysis yet).
 */
export function listReservationStatus(search: StoredReservationSearch | null): ListReservationStatus | null {
  const statuses = (search?.results ?? []).map((r) => r.status);
  if (!statuses.length) return null;
  // skipped: the mail says nothing to search by, so it is still to be found.
  if (statuses.some((s) => s === 'not_found' || s === 'skipped')) return 'not_found';
  return statuses.includes('choose') ? 'choose' : 'found';
}

// ---------------------------------------------------------------------------
// Related tickets
// ---------------------------------------------------------------------------

/** Why another ticket belongs to this one, strongest first. */
export const RELATED_REASONS = ['reservation', 'number', 'sender', 'guest'] as const;
export type RelatedReason = (typeof RELATED_REASONS)[number];

/** What to look for in other tickets. */
export type RelatedKeys = {
  /** Reservations the search found for sure. */
  reservationIds: string[];
  /** Reservation, booking and invoice numbers: letters and digits only, without leading zeros. */
  numbers: string[];
  addresses: string[];
  guestNames: string[];
};

/** Senders many unrelated mails come from. */
const SYSTEM_SENDER = /^(no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer-daemon|postmaster|notifications?|bounces?)\b/i;

const plainNumber = (value: string): string => value.replace(/[^0-9A-Za-z]/g, '').replace(/^0+/, '');

export function relatedKeys(details: AnalysisDetails | null, senders: (string | null)[]): RelatedKeys {
  const reservations = (details?.requests ?? []).map((r) => r.reservation);
  const unique = (values: (string | null | undefined)[]) => [...new Set(values.filter((v): v is string => !!v))].slice(0, 10);
  return {
    reservationIds: unique((details?.reservationSearch?.results ?? []).map((r) => (r.status === 'found' ? r.match?.reservationId : null))),
    // Short ones ("4711") would be found in any mail.
    numbers: unique(reservations.flatMap((r) => [r.reservationNumber, r.bookingReference, r.invoiceNumber]).map((v) => v && plainNumber(v))).filter(
      (n) => n.length >= 6 && /\d{4}/.test(n),
    ),
    addresses: unique([...senders, ...reservations.map((r) => r.guestEmail)].map((a) => a?.trim().toLowerCase())).filter(
      (a) => a.includes('@') && !isHotelAddress(a) && !SYSTEM_SENDER.test(a),
    ),
    // A last name alone says too little.
    guestNames: unique(reservations.map((r) => r.guestName)).filter(
      (n) => !isPlaceholderName(n) && nameWords(n).filter((w) => w.length > 1).length >= 2,
    ),
  };
}

/**
 * Pattern for a number as its own word, with any leading zeros and also as
 * "175 792 544". Numbers from relatedKeys hold letters and digits only.
 */
export const numberPattern = (numbers: string[]): string =>
  `(^|[^0-9A-Za-z])0*(${numbers.map((n) => [...n].join('[ ./-]?')).join('|')})([^0-9A-Za-z]|$)`;

/** The longest word of a name as it stands there: enough to preselect in the database, names are compared afterwards. */
export function nameSearchWord(name: string): string {
  return name
    .split(/[^\p{L}\p{M}]+/u)
    .sort((a, b) => b.length - a.length)[0] ?? name;
}
