import type { SecretCipherService } from '../../src/common/crypto/secret-cipher.service';
import { LOOKUP_ROWS, type EmmaReservationReader, type EmmaRow } from '../../src/puzzle/puzzel-emma-reader.service';
import { EmmaReservationSource } from '../../src/puzzle/puzzel-emma-reservations';
import { referenceKey, type ReservationCandidate, type ReservationSource } from '../../src/puzzle/puzzel-reservation-match';
import { StoredReservationSource } from '../../src/puzzle/puzzel-stored-reservations';
import { allStays, madeUpDatabase, type MadeUpStay } from './hotel';

/**
 * The made-up hotel seen in three ways: as PrizeBern has it stored; through
 * the real EmmaReservationSource, with a made-up EMMA that answers the way
 * the real one does (liveSource); and as a hotel system that can be asked for
 * everything (emmaSource), to see what the search plan could reach at best.
 */

/** Stored as plain JSON in the made-up hotel; the real cipher encrypts it. */
const cipher = { decryptSafe: (s: string) => s } as unknown as SecretCipherService;

export const storedSource = (): ReservationSource => new StoredReservationSource(madeUpDatabase(), cipher, 'CHBRNPR');

// ---------------------------------------------------------------------------
// EMMA as it answers, seen on 2026-12-26 (docs/PUZZEL-RESERVATION-SEARCH.md, section 6)
// ---------------------------------------------------------------------------

const sapDay = (iso: string) => `/Date(${Date.parse(`${iso}T00:00:00Z`)})/`;
const listRow = (s: MadeUpStay): EmmaRow => ({
  ReservationId: s.id,
  ArrivalDate: sapDay(s.arrival),
  DepartureDate: sapDay(s.departure),
  RoomId: s.room ?? '',
  MainGuestName: s.guest,
  MainClientName: s.client ?? '',
  GroupName: s.group ?? '',
  GroupId: '0000000000',
  BookingFileId: s.bookingFile ?? '',
  Status: '03',
});
/** Capitals do not matter. A "Müller" is found as "Müller" and "Mueller", not as "Muller". */
const emmaSpellings = (s: string) => [s.toLowerCase(), s.toLowerCase().replace(/[äöü]/g, (c) => c.normalize('NFD')[0] + 'e')];
/** EMMA looks at so many guests with a name, the oldest first, and does not say that there are more. */
const GUESTS_PER_NAME = 50;

/** A made-up EMMA with the ways of the real one. asked: what it was asked for. */
export function madeUpEmma(stays = allStays(), asked: string[] = []): EmmaReservationReader {
  const byArrival = [...stays].sort((a, b) => a.arrival.localeCompare(b.arrival));
  return {
    isAvailable: async () => true,
    reservation: async (_hotel, id) => {
      asked.push(`reservation ${id}`);
      const s = stays.find((x) => x.id === id);
      // An unknown number is no error: a reservation without a number.
      if (!s) return { ReservationId: '', ArrivalDate: null, DepartureDate: null };
      return { ...listRow(s), Voucher: s.platformNumber ?? '', ExternalReference: s.platformNumber ? `${s.platformNumber},${s.platformCode ?? '1A23B4CD'}` : '' };
    },
    guests: async (_hotel, id) => {
      asked.push(`guests ${id}`);
      const s = stays.find((x) => x.id === id);
      if (!s) return [];
      return [{ Name: s.guest, Mail: s.mails?.[0] ?? '' }, ...(s.others ?? []).map((Name) => ({ Name, Mail: '' }))];
    },
    staysOn: async (_hotel, which, day) => {
      asked.push(`${which} ${day}`);
      return stays.filter((s) => (which === 'ArrivalDate' ? s.arrival : s.departure) === day).map(listRow);
    },
    staysOfName: async (_hotel, name) => {
      asked.push(`name ${name}`);
      const wanted = name.toLowerCase();
      const fits = (s: MadeUpStay) =>
        emmaSpellings(s.guest).some((guest) => {
          if (wanted.endsWith('*')) return guest.startsWith(wanted.slice(0, -1));
          const words = guest.split(/[\s,]+/);
          return wanted.split(/[\s,]+/).every((w) => words.includes(w));
        });
      const found = byArrival.filter(fits).slice(0, GUESTS_PER_NAME);
      return (found.length ? found : byArrival.slice(0, LOOKUP_ROWS)).map(listRow);
    },
    staysOfNumber: async (_hotel, number) => {
      asked.push(`number ${number}`);
      return stays.filter((s) => [s.platformNumber, s.platformCode].includes(number)).map(listRow);
    },
    reservationOfInvoice: async (_hotel, number) => {
      asked.push(`invoice ${number}`);
      return stays.find((s) => s.invoices?.some((i) => i.padStart(10, '0') === number))?.id ?? null;
    },
  };
}

/** What runs in the app: EMMA first, the stored reservations behind it. */
export const liveSource = (asked?: string[]): ReservationSource => new EmmaReservationSource(madeUpEmma(allStays(), asked), storedSource(), 'CHBRNPR');

/** Also finds mail addresses, and lists any window: more than EMMA can do. */
export function emmaSource(): ReservationSource {
  const stays = allStays();
  const list = new StoredReservationSource(madeUpDatabase(stays), cipher, 'CHBRNPR');
  const numbers = (s: MadeUpStay) => [s.platformNumber, s.platformCode, s.bookingFile].filter((n): n is string => !!n);
  const open = async (found: MadeUpStay[]): Promise<ReservationCandidate[]> =>
    (await Promise.all(found.map(async (s) => (await list.findByNumber('reservationNumber', s.id)).map((c) => ({ ...c, references: numbers(s) }))))).flat();
  return {
    findByNumber: (kind, value) => {
      if (kind === 'reservationNumber') return list.findByNumber(kind, value);
      const key = referenceKey(value);
      return open(stays.filter((s) => (kind === 'invoiceNumber' ? (s.invoices ?? []) : numbers(s)).some((n) => referenceKey(n) === key)));
    },
    findByStay: (from, to) => list.findByStay(from, to),
    findByAddress: (address, from, to) => open(stays.filter((s) => s.mails?.includes(address) && s.arrival <= to && s.departure >= from)),
    contactsOf: async (id) => {
      const s = stays.find((x) => x.id === id);
      return { names: s ? [s.guest, ...(s.others ?? [])] : [], mails: s?.mails ?? [] };
    },
  };
}
