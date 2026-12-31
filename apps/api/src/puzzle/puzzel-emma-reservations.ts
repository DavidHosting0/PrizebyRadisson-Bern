import { normalizeEmmaRoomNumber } from '../emma/emma-room-status-sync';
import { parseEmmaDateOnly } from '../reservations/reservation-sensitive';
import type { EmmaReservationReader, EmmaRow, StayDay } from './puzzel-emma-reader.service';
import type { SearchMatch } from './puzzel-guest-request';
import {
  DATE_TOLERANCE_DAYS,
  PLAIN_LETTERS,
  addDays,
  bareReference,
  isBookingCode,
  nameWords,
  sameGuest,
  sameReference,
  type NumberKind,
  type ReservationCandidate,
  type ReservationContacts,
  type ReservationSource,
  type StayQuery,
  type StepAnswer,
} from './puzzel-reservation-match';
import { candidateFromSnapshot, contactsFromGuests } from './puzzel-stored-reservations';

/**
 * EMMA itself as the source for the search plan, with the reservations
 * PrizeBern keeps from EMMA behind it.
 *
 * Asked in EMMA: a reservation by its number, by an invoice number or by the
 * platform's booking number; the stays of single days; the stays of a guest by
 * name; and the guests of a reservation with their mail addresses. Also stays
 * to come and long past, with today's data. How EMMA answers was looked up in
 * the real one (docs/PUZZEL-RESERVATION-SEARCH.md, section 6). It does not say
 * when it ignores a filter, so everything it lists is compared again here.
 *
 * What EMMA cannot list (a window of weeks without a name, names spelled
 * differently, companies) is searched in the stored reservations.
 *
 * Made for one ticket. When EMMA does not answer, the stored reservations do,
 * and EMMA is not asked again for this ticket.
 *
 * PrizeBern keeps only Bern's reservations. For another hotel there are none
 * behind it (stored: null): those steps are then left out, and without an
 * answer from EMMA a step has failed.
 */

export const LIVE_SOURCE = 'emma_live';
/** Reads per ticket at most: a mail with a common name must not keep EMMA busy. After that the stored reservations answer. */
export const MAX_EMMA_READS = 60;
/** The same for a mail that names this many reservations. */
export const maxEmmaReads = (requests: number): number => Math.max(MAX_EMMA_READS, 20 + 10 * requests);
/** EMMA looks at about 50 guests with a name. From so many rows on, there may be more than it shows. */
export const MANY_OF_A_NAME = 30;
const NO_ANSWER = 'EMMA hat nicht geantwortet.';
/** One booking number is on a few rooms at most. With more rows EMMA has found something else. */
const MAX_ROOMS_PER_BOOKING = 10;

/** The number as EMMA has it: ten digits with leading zeros. Null when it cannot be one, like a code with letters. */
export function emmaReservationNumber(value: string): string | null {
  if (isBookingCode(value)) return null;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 6 && digits.length <= 10 ? digits.padStart(10, '0') : null;
}

/** An invoice number as EMMA has it, ten letters and digits ("AIS0TEST01"). Null when it cannot be one. */
export function emmaInvoiceNumber(value: string): string | null {
  const plain = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^\d{5,10}$/.test(plain)) return plain.padStart(10, '0');
  return plain.length === 10 && /\d/.test(plain) ? plain : null;
}

/** The ways to write a booking number into EMMA's search field: without spaces and dots, and as the guest has it. EMMA has its codes in capitals. */
export function bookingNumberQueries(value: string): string[] {
  const bare = bareReference(value).toUpperCase();
  const plain = bare.replace(/[^\p{L}\p{N}]/gu, '');
  const written = bare.replace(/\s+/g, ' ');
  if (plain.length < 5 || plain.length > 30 || !/\d/.test(plain)) return [];
  return [...new Set(/^[\p{L}\p{N}-]+$/u.test(written) ? [plain, written] : [plain])];
}

/** "Müller" as "Mueller". */
const withUe = (s: string): string => s.normalize('NFC').replace(/[äöü]/gi, (c) => c.normalize('NFD')[0] + 'e');
/** "Müller" as "Muller", "Søren" as "Soeren". */
const withoutAccents = (s: string): string =>
  s
    .replace(/[ßłøæœıđðþħ]/gi, (c) => {
      const plain = PLAIN_LETTERS[c.toLowerCase()] ?? c;
      return c === c.toLowerCase() ? plain : plain[0].toUpperCase() + plain.slice(1);
    })
    .normalize('NFD')
    .replace(/\p{M}+/gu, '');
const capitalized = (s: string): string => s.toLowerCase().replace(/(?<![\p{L}\p{M}'’])\p{L}/gu, (c) => c.toUpperCase());

/**
 * What to ask EMMA for a name from a mail, best first. EMMA has "Last, First"
 * and finds "Last, First*" and "First Last". Where the last name begins
 * ("Jan van der Berg", "Anna Maria Tobler") nobody can tell, so both are asked.
 */
export function nameQueries(name: string): string[] {
  const words = (s: string) => {
    const list = s
      .replace(/[^\p{L}\p{M}'’ -]/gu, ' ')
      .split(/\s+/)
      .filter((w) => nameWords(w).length > 0);
    // In capitals EMMA finds fewer than written the normal way.
    const text = list.join(' ');
    return (text === text.toUpperCase() || text === text.toLowerCase() ? capitalized(text) : text).split(' ').filter(Boolean);
  };
  const comma = name.indexOf(',');
  const all = words(name.replace(/,/g, ' '));
  if (!all.some((w) => nameWords(w).some((x) => x.length > 1))) return [];
  if (all.length === 1) return allSpellings([`${all[0]}*`]);

  const out: string[] = [];
  const add = (last: string[], first: string[]) => {
    if (last.length && first.length) out.push(`${last.join(' ')}, ${first[0]}*`);
  };
  if (comma > 0) add(words(name.slice(0, comma)), words(name.slice(comma + 1)));
  else {
    add(all.slice(-1), all.slice(0, -1));
    if (all.length > 2) add(all.slice(1), all);
  }
  const [last, first] = comma > 0 && out.length ? [words(name.slice(0, comma)).join(' '), words(name.slice(comma + 1))[0]] : [all[all.length - 1], all[0]];
  if (nameWords(first).some((w) => w.length > 1)) out.push(`${first} ${last}`);
  return allSpellings(out);
}

/** The first way in every spelling: EMMA finds a "Müller" as "Müller" and "Mueller", but not as "Muller", and somebody may be in it as "Muller". */
const allSpellings = ([first, ...more]: string[]): string[] => [...new Set([first, withoutAccents(withUe(first)), withoutAccents(first), ...more])];

const textOf = (row: EmmaRow | null, key: string): string | null => {
  const v = row?.[key];
  return v === null || v === undefined ? null : String(v).trim() || null;
};

/** A reservation as EMMA sends it, for the search. Null when it does not count, or is not the one that was asked for. */
export function candidateFromEmma(row: EmmaRow | null, reservationId: string): ReservationCandidate | null {
  const text = (key: string) => textOf(row, key);
  const arrivalDate = parseEmmaDateOnly(row?.ArrivalDate);
  const departureDate = parseEmmaDateOnly(row?.DepartureDate);
  if (emmaReservationNumber(text('ReservationId') ?? '') !== reservationId || !arrivalDate || !departureDate) return null;
  const room = text('RoomId');
  const candidate = candidateFromSnapshot(
    { reservationId, arrivalDate, departureDate, roomId: room && normalizeEmmaRoomNumber(room) },
    {
      mainGuestName: text('MainGuestName'),
      mainClientName: text('MainClientName'),
      companyName: text('CompanyName'),
      groupName: text('GroupName'),
      bookingFileId: text('BookingFileId'),
      groupId: text('GroupId'),
      emmaStatus: text('Status'),
    },
  );
  // The platform's number stands in Voucher, and once more in ExternalReference ("4417882310,1A23B4CD"). Only the single reservation has them, not the lists.
  const platform = [text('Voucher'), ...(text('ExternalReference') ?? '').split(',')].map((n) => n?.trim()).filter((n): n is string => !!n);
  return candidate && { ...candidate, references: [...new Set([...platform, ...(candidate.references ?? [])])] };
}

const candidatesFrom = (rows: EmmaRow[]): ReservationCandidate[] =>
  rows.flatMap((row) => {
    const id = emmaReservationNumber(textOf(row, 'ReservationId') ?? '');
    return (id && candidateFromEmma(row, id)) || [];
  });

export class EmmaReservationSource implements ReservationSource {
  /** EMMA has answered at least once. */
  answered = false;
  /** EMMA has stopped answering. */
  down = false;
  /** Reads left out because the ticket had used up its number of them: what EMMA would have said is not known. */
  leftOut = 0;
  private reads = 0;
  /** Lists already read, for the other steps and reservations of the same ticket. */
  private readonly lists = new Map<string, Promise<EmmaRow[] | null>>();

  constructor(
    private readonly emma: EmmaReservationReader,
    private readonly stored: ReservationSource | null,
    private readonly hotelId: string,
    private readonly onError: (e: unknown) => void = () => undefined,
    private readonly maxReads = MAX_EMMA_READS,
  ) {}

  canFindByNumber(kind: NumberKind): boolean {
    return !this.down || (this.stored?.canFindByNumber?.(kind) ?? true);
  }

  /** EMMA itself lists single days and the stays of a name, nothing else. */
  canFindStays(_query: StayQuery, match: SearchMatch): boolean {
    return !!this.stored || !!(match.arrivalDate ?? match.departureDate) || (match.names.length > 0 && !match.similar);
  }

  async findByNumber(kind: NumberKind, value: string): Promise<ReservationCandidate[]> {
    if (kind === 'invoiceNumber') return this.byInvoice(value);
    if (kind === 'bookingReference') return this.byBookingNumber(value);
    const id = emmaReservationNumber(value);
    const asked = id ? await this.ask(() => this.emma.reservation(this.hotelId, id)) : null;
    const live = id && candidateFromEmma(asked?.answer ?? null, id);
    if (live) return [live];
    if (this.stored) return this.stored.findByNumber(kind, value);
    if (id && !asked) throw new Error(NO_ANSWER);
    return [];
  }

  /** The stays of a window, from the stored reservations: EMMA lists single days only (findForStep). */
  async findByStay(from: string, to: string): Promise<ReservationCandidate[]> {
    return this.stored ? this.stored.findByStay(from, to) : [];
  }

  /** With dates: the days around the arrival, else the departure. Without: the guest's stays by name. */
  async findForStep(_query: StayQuery, match: SearchMatch): Promise<StepAnswer> {
    const day = match.arrivalDate ?? match.departureDate;
    if (day) return { list: await this.byDay(match.arrivalDate ? 'ArrivalDate' : 'DepartureDate', day), complete: true };
    if (match.names.length && !match.similar) return this.byName(match.names);
    return { list: [], complete: true };
  }

  async contactsOf(reservationId: string): Promise<ReservationContacts> {
    const id = emmaReservationNumber(reservationId);
    const guests = id && (await this.ask(() => this.emma.guests(this.hotelId, id)))?.answer;
    if (guests && guests.length) return contactsFromGuests(guests);
    if (!this.stored && !guests) throw new Error(NO_ANSWER);
    return (await this.stored?.contactsOf?.(reservationId)) ?? { names: [], mails: [] };
  }

  private async byDay(which: StayDay, day: string): Promise<ReservationCandidate[]> {
    // By number: a row that comes twice is still one reservation.
    const out = new Map<string, ReservationCandidate>();
    for (let n = -DATE_TOLERANCE_DAYS; n <= DATE_TOLERANCE_DAYS; n++) {
      const d = addDays(day, n);
      for (const c of candidatesFrom((await this.list(`${which} ${d}`, () => this.emma.staysOn(this.hotelId, which, d))) ?? [])) out.set(c.reservationId, c);
    }
    return [...out.values()];
  }

  private async byName(names: string[]): Promise<StepAnswer> {
    const found = new Map<string, ReservationCandidate>();
    let complete = true;
    for (const name of names) {
      /** Rows of each query that found this guest. */
      const sizes: number[] = [];
      for (const q of nameQueries(name)) {
        const rows = (await this.list(`name ${q}`, () => this.emma.staysOfName(this.hotelId, q))) ?? [];
        // A name EMMA does not know brings any reservations: only those of this guest count.
        const fits = candidatesFrom(rows).filter((c) => sameGuest(name, c.guestNames));
        for (const c of fits) found.set(c.reservationId, c);
        if (fits.length) sizes.push(rows.length);
      }
      if (sizes.length && sizes.every((n) => n >= MANY_OF_A_NAME)) complete = false;
    }
    return { list: [...found.values()], complete };
  }

  private async byInvoice(value: string): Promise<ReservationCandidate[]> {
    const number = emmaInvoiceNumber(value);
    if (!number) return [];
    const id = emmaReservationNumber((await this.must(() => this.emma.reservationOfInvoice(this.hotelId, number))) ?? '');
    const c = id && candidateFromEmma(await this.must(() => this.emma.reservation(this.hotelId, id)), id);
    return c ? [c] : [];
  }

  /** The search field looks at more than the booking number: each hit is opened and the number compared. */
  private async byBookingNumber(value: string): Promise<ReservationCandidate[]> {
    for (const q of bookingNumberQueries(value)) {
      const rows = await this.must(() => this.emma.staysOfNumber(this.hotelId, q));
      if (rows.length > MAX_ROOMS_PER_BOOKING) throw new Error('EMMA: zu viele Treffer zu dieser Buchungsnummer.');
      const out: ReservationCandidate[] = [];
      for (const { reservationId: id } of candidatesFrom(rows)) {
        const c = candidateFromEmma(await this.must(() => this.emma.reservation(this.hotelId, id)), id);
        if (c && sameReference(bareReference(value), c.references)) out.push(c);
      }
      if (out.length) return out;
    }
    return [];
  }

  private async list(key: string, read: () => Promise<EmmaRow[]>): Promise<EmmaRow[] | null> {
    const known = this.lists.get(key) ?? this.ask(read).then((r) => r?.answer ?? null);
    this.lists.set(key, known);
    const rows = await known;
    // Not an answer to keep: the next request that needs this list has to notice too that it is missing.
    if (!rows) this.lists.delete(key);
    if (!rows && !this.stored) throw new Error(NO_ANSWER);
    return rows;
  }

  /** Where the stored reservations cannot help: without an answer the step has failed, it has not "found nothing". */
  private async must<T>(read: () => Promise<T>): Promise<T> {
    const r = await this.ask(read);
    if (!r) throw new Error(NO_ANSWER);
    return r.answer;
  }

  /** Null when EMMA does not answer, or was asked enough for this ticket. */
  private async ask<T>(read: () => Promise<T>): Promise<{ answer: T } | null> {
    if (this.down) return null;
    if (this.reads >= this.maxReads) {
      this.leftOut++;
      return null;
    }
    this.reads++;
    try {
      const answer = await read();
      this.answered = true;
      return { answer };
    } catch (e) {
      this.down = true;
      this.onError(e);
      return null;
    }
  }
}
