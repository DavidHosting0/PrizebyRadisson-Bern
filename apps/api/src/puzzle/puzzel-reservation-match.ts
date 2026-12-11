import {
  lookupGap,
  reservationLookup,
  type LookupKind,
  type ReservationKeys,
} from './puzzel-guest-request';

/**
 * Finding the reservation a guest means: by the hotel's reservation number
 * (or an invoice or booking number), or by the guest's name with the arrival
 * or departure date, so a guest does not have to know the number.
 *
 * The hotel system only lists reservations, by number or by dates. Which one
 * fits is decided here, the same way for every hotel system: names are
 * compared loosely (accents, order, titles), dates may be off by a day, and a
 * number that belongs to someone else is not taken. When in doubt, a person
 * chooses. Pure logic plus the two read-only calls of a ReservationSource.
 */

/** Numbers the hotel system can look up directly. */
export type NumberKind = 'reservationNumber' | 'invoiceNumber' | 'bookingReference';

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
}

export type ReservationSearch =
  /** One reservation fits; "note" says how it was found when that is worth checking. */
  | { status: 'found'; match: ReservationCandidate; via: LookupKind; note: string | null }
  /** Not clear: a person picks one of the candidates (or another one). */
  | { status: 'choose'; candidates: ReservationCandidate[]; note: string }
  | { status: 'not_found'; note: string };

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

// ---------------------------------------------------------------------------
// The search
// ---------------------------------------------------------------------------

const NUMBER_KINDS: readonly LookupKind[] = ['reservationNumber', 'invoiceNumber', 'bookingReference'];
const isNumberKind = (k: LookupKind): k is NumberKind => NUMBER_KINDS.includes(k);

/** German, for staff. */
export const LOOKUP_KIND_LABEL: Record<LookupKind, string> = {
  reservationNumber: 'Reservierungsnummer',
  invoiceNumber: 'Rechnungsnummer',
  bookingReference: 'Buchungsnummer',
  guestArrival: 'Name und Anreise',
  guestDeparture: 'Name und Abreise',
  roomArrival: 'Zimmer und Anreise',
  companyArrival: 'Firma und Anreise',
  guestName: 'Name',
};

/** The candidate fits the details this key searches with. */
function fitsKey(kind: LookupKind, c: ReservationCandidate, r: ReservationKeys): boolean {
  if (!stayFits(r, c)) return false;
  switch (kind) {
    case 'guestArrival':
    case 'guestDeparture':
    case 'guestName':
      return !!r.guestName && sameGuest(r.guestName, c.guestNames);
    case 'roomArrival':
      return sameRoom(r.roomNumber, c.roomNumber);
    case 'companyArrival':
      return !!r.companyName && !!c.companyName && sameCompany(r.companyName, c.companyName);
    default:
      return false;
  }
}

/** The name or the dates from the mail speak against this reservation. Only what both sides know is compared. */
function contradicts(c: ReservationCandidate, r: ReservationKeys): boolean {
  const names = c.guestNames.filter((n) => !isPlaceholderName(n));
  if (r.guestName && names.length && !sameGuest(r.guestName, names)) return true;
  return !stayFits(r, c);
}

/** Several fit: keep those that also match the room, the company or the exact dates, as long as one is left. */
function narrow(list: ReservationCandidate[], r: ReservationKeys): ReservationCandidate[] {
  let out = list;
  const keep = (f: (c: ReservationCandidate) => boolean) => {
    const next = out.filter(f);
    if (next.length) out = next;
  };
  if (r.roomNumber) keep((c) => sameRoom(r.roomNumber, c.roomNumber));
  if (r.companyName) keep((c) => !!c.companyName && sameCompany(r.companyName!, c.companyName));
  if (r.arrivalDate) keep((c) => c.arrivalDate === r.arrivalDate);
  if (r.departureDate) keep((c) => c.departureDate === r.departureDate);
  return out;
}

const sentence = (parts: string[]) => `${parts.join('; ')}.`;

/**
 * Find the reservation for the details from the mail. Tries the keys best
 * first: the numbers, then name with arrival or departure, then room or
 * company with arrival. Takes a reservation only when exactly one fits and
 * nothing speaks against it; otherwise a person chooses.
 */
export async function findReservation(source: ReservationSource, r: ReservationKeys): Promise<ReservationSearch> {
  const lookup = reservationLookup(r);
  if (!lookup.keys.length) return { status: 'not_found', note: 'Keine Angaben, um die Reservierung zu finden.' };

  const notes: string[] = [];
  /** Found by a number, but the name or dates are different. */
  const doubtful = new Map<string, ReservationCandidate>();
  const window = stayWindow(r);
  let stays: ReservationCandidate[] | null = null;

  for (const key of lookup.keys) {
    const via = LOOKUP_KIND_LABEL[key.kind];
    let what = via;
    let hits: ReservationCandidate[];
    if (isNumberKind(key.kind)) {
      const value = r[key.kind] as string;
      what = `${via} ${value}`;
      hits = await source.findByNumber(key.kind, value);
      if (!hits.length) {
        notes.push(`${what} nicht gefunden`);
        continue;
      }
    } else {
      if (!window) continue; // a name alone: nothing to search with
      stays ??= await source.findByStay(window.from, window.to);
      hits = stays.filter((c) => fitsKey(key.kind, c, r));
      if (!hits.length) continue;
    }

    const fitting = hits.filter((c) => !contradicts(c, r));
    for (const c of hits) if (!fitting.includes(c)) doubtful.set(c.reservationId, c);
    if (!fitting.length) {
      notes.push(`${what} gehört zu einer Reservierung mit anderem Namen oder anderen Daten`);
      continue;
    }

    const best = narrow(fitting, r);
    if (best.length === 1 && key.strength !== 'weak' && !doubtful.size) {
      const plain = key.kind === 'reservationNumber' || key.kind === 'invoiceNumber';
      return {
        status: 'found',
        match: best[0],
        via: key.kind,
        note: plain && !notes.length ? null : sentence([`Gefunden über ${via}`, ...notes]),
      };
    }
    const why =
      key.strength === 'weak'
        ? `Nur über ${via} gefunden, das reicht nicht sicher`
        : best.length > 1
          ? `Mehrere Reservierungen passen zu ${via}`
          : `Über ${via} gefunden, aber die Angaben widersprechen sich`;
    const candidates = [...best, ...[...doubtful.values()].filter((c) => !best.includes(c))];
    return { status: 'choose', candidates, note: sentence([...notes, why]) };
  }

  if (doubtful.size) return { status: 'choose', candidates: [...doubtful.values()], note: sentence(notes) };
  if (!lookup.enough && !notes.length && !stays) return { status: 'not_found', note: `Zu wenig Angaben, es fehlt: ${lookupGap(r)}.` };
  return { status: 'not_found', note: sentence([...notes, 'Keine passende Reservierung gefunden']) };
}
