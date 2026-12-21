import type { SearchNumberKind } from './puzzel-guest-request';

/**
 * Finding the reservation a guest means: by the hotel's reservation number
 * (or an invoice or booking number), or by the guest's name with the arrival
 * or departure date, so a guest does not have to know the number.
 *
 * The hotel system only lists reservations, by number or by dates. Which one
 * fits is decided here, the same way for every hotel system: names are
 * compared loosely (accents, order, titles), dates may be off by a day, and a
 * number that belongs to someone else is not taken. When in doubt, a person
 * chooses. The order of the searches is the search plan
 * (puzzel-search-plan); this file holds the comparisons and the two
 * read-only calls a ReservationSource offers.
 */

/** Numbers the hotel system can look up directly. */
export type NumberKind = SearchNumberKind;

/** A reservation as the hotel system lists it. */
export type ReservationCandidate = {
  /** Id in the hotel system. */
  reservationId: string;
  /** Short text for staff, e.g. "Muster, 12.–14.03.2027, Zimmer 512". */
  label: string;
  /** Every name on the reservation: main guest, other guests, booker. Placeholders such as "WEB GUEST" are ignored. */
  guestNames: string[];
  /** YYYY-MM-DD */
  arrivalDate: string | null;
  /** YYYY-MM-DD */
  departureDate: string | null;
  roomNumber?: string | null;
  companyName?: string | null;
  /** Booking numbers of a platform, a company or a group on the reservation. */
  references?: string[];
};

/** The two searches the hotel system offers. Both only read. */
export interface ReservationSource {
  /** Reservations with exactly this number: the hotel's reservation number, an invoice number, or a platform or company booking number. */
  findByNumber(kind: NumberKind, value: string): Promise<ReservationCandidate[]>;
  /**
   * Reservations whose stay touches from..to (arrival on or before "to",
   * departure on or after "from"; dates as YYYY-MM-DD). May be many: names
   * are compared here, not in the hotel system.
   */
  findByStay(from: string, to: string): Promise<ReservationCandidate[]>;
  /** False when this source cannot search by that kind of number (the step is then skipped). Default: it can. */
  canFindByNumber?(kind: NumberKind): boolean;
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

const TITLES = new Set([
  'herr', 'frau', 'hr', 'fr', 'mr', 'mrs', 'ms', 'miss', 'mx', 'dr', 'prof', 'sir', 'madam', 'madame', 'mme',
  'mlle', 'monsieur', 'sig', 'signor', 'signora', 'sra', 'sr', 'dott', 'familie', 'family', 'fam',
]);

/**
 * The words of a name in a comparable form: lower case, no accents, no
 * titles; "Müller", "Mueller" and "Muller" become the same word.
 */
export function nameWords(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .split(/[^\p{L}]+/u)
    .filter((w) => w && !TITLES.has(w))
    .map((w) => w.replace(/([aou])e/g, '$1'));
}

const PLACEHOLDERS = new Set(
  ['web guest', 'guest', 'hotel guest', 'gast', 'unknown', 'unbekannt', 'no name', 'noname', 'tba', 'tbd', 'n a', 'na', 'xx', 'xxx'].map((p) =>
    nameWords(p).join(' '),
  ),
);

/** "WEB GUEST" and the like: the hotel system does not know the name yet. */
export function isPlaceholderName(name: string): boolean {
  const words = nameWords(name);
  return !words.some((w) => w.length > 1) || PLACEHOLDERS.has(words.join(' '));
}

/**
 * Every word of the shorter name is in the longer one (an initial matches a
 * word with that first letter), and at least one is a whole word. "Anna
 * Muster" fits "MUSTER, ANNA", "Muster" and "A. Muster", not "Peter Muster".
 */
function sameWords(a: string[], b: string[]): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (!short.some((w) => w.length > 1)) return false;
  return short.every((w) => (w.length > 1 ? long.includes(w) : long.some((l) => l.startsWith(w))));
}

/** The name from the mail is one of the names on the reservation. */
export function sameGuest(given: string, names: string[]): boolean {
  const g = nameWords(given);
  return names.some((n) => !isPlaceholderName(n) && sameWords(g, nameWords(n)));
}

const LEGAL_FORMS = new Set(['ag', 'gmbh', 'sa', 'sarl', 'sagl', 'ltd', 'limited', 'inc', 'llc', 'co', 'kg', 'se', 'plc', 'bv', 'nv', 'spa', 'srl', 'the']);

/** "Beispiel AG" fits "Beispiel"; the legal form does not count. */
export function sameCompany(a: string, b: string): boolean {
  const words = (s: string) => nameWords(s).filter((w) => !LEGAL_FORMS.has(w));
  const x = words(a);
  const y = words(b);
  return x.length > 0 && y.length > 0 && sameWords(x, y);
}

/** A booking number in a comparable form: letters and digits only, upper case, no leading zeros. */
export const referenceKey = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^0+(?=.)/, '');

/** The booking number from the mail is one of the reservation's numbers. */
export const sameReference = (given: string, refs: string[] | undefined): boolean => {
  const g = referenceKey(given);
  return g.length >= 4 && !!refs?.some((r) => referenceKey(r) === g);
};

const roomKey = (s: string) => {
  const parts = s.toLowerCase().match(/\d+[a-z]?/g);
  return (parts ? parts[parts.length - 1] : s.trim().toLowerCase()).replace(/^0+(?=\d)/, '');
};

/** "Zimmer 0512" is room "512". */
export const sameRoom = (a: string | null | undefined, b: string | null | undefined): boolean => !!a && !!b && roomKey(a) === roomKey(b);

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

/** How many days a date from the mail may be off: guests count nights and the check-out day differently. */
export const DATE_TOLERANCE_DAYS = 1;

const DAY_MS = 86_400_000;
const dayNo = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / DAY_MS;
const isoOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** The date n days later (earlier for a negative n), YYYY-MM-DD. */
export const addDays = (iso: string, n: number): string => isoOf(dayNo(iso) + n);

/** Days from a to b. */
export const daysBetween = (a: string, b: string): number => dayNo(b) - dayNo(a);

type Stay = { arrivalDate: string | null; departureDate: string | null };

/**
 * The dates from the mail fit the stay: arrival and departure each on the
 * day or one day off. A single date may also lie inside the stay ("I was
 * there on the 13th"). Dates one side does not know are not compared.
 */
export function stayFits(given: Stay, stay: Stay): boolean {
  const near = (a: string, b: string | null) => !b || Math.abs(dayNo(a) - dayNo(b)) <= DATE_TOLERANCE_DAYS;
  const inside = (d: string) =>
    !!stay.arrivalDate && !!stay.departureDate && dayNo(stay.arrivalDate) <= dayNo(d) && dayNo(d) <= dayNo(stay.departureDate);
  const { arrivalDate: a, departureDate: d } = given;
  if (a && d) return near(a, stay.arrivalDate) && near(d, stay.departureDate);
  if (a) return near(a, stay.arrivalDate) || inside(a);
  if (d) return near(d, stay.departureDate) || inside(d);
  return true;
}

/** The days to ask the hotel system for, with the tolerance on both sides; null without any date. */
export function stayWindow(given: Stay): { from: string; to: string } | null {
  const days = [given.arrivalDate, given.departureDate].filter((x): x is string => !!x).map(dayNo);
  if (!days.length) return null;
  return { from: isoOf(Math.min(...days) - DATE_TOLERANCE_DAYS), to: isoOf(Math.max(...days) + DATE_TOLERANCE_DAYS) };
}
