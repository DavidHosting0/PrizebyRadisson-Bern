import type { SearchMatch, SearchNumberKind, SearchQuery } from './puzzel-guest-request';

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
 * (puzzel-search-plan); this file holds the comparisons and the read-only
 * calls a ReservationSource offers.
 */

/** Numbers the hotel system can look up directly. */
export type NumberKind = SearchNumberKind;

/** A reservation as the hotel system lists it. */
export type ReservationCandidate = {
  /** Id in the hotel system. */
  reservationId: string;
  /** Short text for staff, e.g. "Muster, 12.–14.03.2027, Zimmer 512". */
  label: string;
  /** The names the hotel system lists: main guest and booker, and other guests if it lists them. Placeholders such as "WEB GUEST" are ignored. */
  guestNames: string[];
  /** YYYY-MM-DD */
  arrivalDate: string | null;
  /** YYYY-MM-DD */
  departureDate: string | null;
  roomNumber?: string | null;
  /** Every company or group on the reservation: the client it is booked for, the company, the group. */
  companyNames?: string[];
  /** Booking numbers of a platform, a company or a group on the reservation. */
  references?: string[];
};

/** Names and mail addresses of all guests of a reservation, where the hotel system has them. */
export type ReservationContacts = { names: string[]; mails: string[] };

export type StayQuery = Extract<SearchQuery, { by: 'stay' }>;

/** What the hotel system itself found for a step. complete: false when it shows only some of the stays with this name. */
export type StepAnswer = { list: ReservationCandidate[]; complete: boolean };

/** The searches the hotel system offers. All of them only read. */
export interface ReservationSource {
  /** Reservations with exactly this number: the hotel's reservation number, an invoice number, or a platform or company booking number. */
  findByNumber(kind: NumberKind, value: string): Promise<ReservationCandidate[]>;
  /**
   * Reservations whose stay touches from..to (arrival on or before "to",
   * departure on or after "from"; dates as YYYY-MM-DD). May be many: names
   * are compared here, not in the hotel system.
   */
  findByStay(from: string, to: string): Promise<ReservationCandidate[]>;
  /**
   * For a hotel system that cannot list a whole window: ask it for the stays
   * of one step, by the exact days or the name. Comes on top of findByStay;
   * the result is compared with "match" either way.
   */
  findForStep?(query: StayQuery, match: SearchMatch): Promise<StepAnswer>;
  /** False when this source cannot search by that kind of number (the step is then skipped). Default: it can. */
  canFindByNumber?(kind: NumberKind): boolean;
  /** False when neither findByStay nor findForStep can find the stays of this step (it is then skipped). Default: they can. */
  canFindStays?(query: StayQuery, match: SearchMatch): boolean;
  /** Reservations with this mail address on one of the guests, whose stay touches from..to. Leave it out where the hotel system cannot search by address. */
  findByAddress?(address: string, from: string, to: string): Promise<ReservationCandidate[]>;
  /**
   * All guests of one reservation and their addresses: to compare with the
   * sender of the mail, and to tell a few similar hits apart. Reads only that
   * reservation, so the search asks for a handful at most.
   */
  contactsOf?(reservationId: string): Promise<ReservationContacts>;
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

const TITLES = new Set([
  'herr', 'frau', 'hr', 'fr', 'mr', 'mrs', 'ms', 'miss', 'mx', 'dr', 'prof', 'sir', 'madam', 'madame', 'mme',
  'mlle', 'monsieur', 'sig', 'signor', 'signora', 'sra', 'sr', 'dott', 'familie', 'family', 'fam',
]);

/** Letters that are no plain letter with an accent, as hotel systems write them ("Søren" is SOREN or SOEREN, "Paweł" PAWEL). */
export const PLAIN_LETTERS: Record<string, string> = { ß: 'ss', ł: 'l', ø: 'oe', æ: 'ae', œ: 'oe', ı: 'i', đ: 'd', ð: 'd', þ: 'th', ħ: 'h' };

/**
 * The words of a name in a comparable form: lower case, no accents, no
 * titles; "Müller", "Mueller" and "Muller" become the same word, "O'Brien"
 * is one word.
 */
export function nameWords(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[ßłøæœıđðþħ]/g, (c) => PLAIN_LETTERS[c])
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/(?<=\p{L})['’‘`´](?=\p{L})/gu, '')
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

/** Neighbouring words that the other name writes as one: "van den berg" becomes "vandenberg" when the other name has that word. */
function joinLike(words: string[], other: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length; ) {
    const n = [3, 2].find((k) => i + k <= words.length && other.includes(words.slice(i, i + k).join('')));
    out.push(n ? words.slice(i, i + n).join('') : words[i]);
    i += n ?? 1;
  }
  return out;
}

/** Both names in words, with the same words joined. */
function wordPair(a: string, b: string): [string[], string[]] {
  const x = nameWords(a);
  const y = nameWords(b);
  return [joinLike(x, y), joinLike(y, x)];
}

/** The name from the mail is one of the names on the reservation. */
export function sameGuest(given: string, names: string[]): boolean {
  return names.some((n) => !isPlaceholderName(n) && sameWords(...wordPair(given, n)));
}

// ---------------------------------------------------------------------------
// Similar names: for suggestions only, a person decides
// ---------------------------------------------------------------------------

/** Spellings that sound the same get the same letters: Meyer/Maier, Schmidt/Schmitt, Stephan/Stefan, Katharina/Catarina. */
const soundKey = (word: string): string =>
  word
    .replace(/y/g, 'i')
    .replace(/ai/g, 'ei')
    .replace(/ph/g, 'f')
    .replace(/th/g, 't')
    .replace(/dt/g, 't')
    .replace(/c(?!h)/g, 'k')
    .replace(/(.)\1+/g, '$1');

/** At most max letters added, left out, changed or swapped with their neighbour. */
function withinEdits(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2] + 1);
      next.push(d);
    }
    if (Math.min(...next) > max) return false;
    before = row;
    row = next;
  }
  return row[b.length] <= max;
}

/** The same word up to its sound; an initial fits a word with that letter. */
const soundsLike = (a: string, b: string): boolean => (a.length === 1 || b.length === 1 ? a[0] === b[0] : soundKey(a) === soundKey(b));

/** The same word up to its sound or a typing mistake: one letter, two in long words. */
function similarWord(a: string, b: string): boolean {
  if (soundsLike(a, b)) return true;
  const close = (x: string, y: string) => {
    const long = Math.max(x.length, y.length);
    return Math.min(x.length, y.length) >= 3 && long >= 4 && withinEdits(x, y, long >= 8 ? 2 : 1);
  };
  // As written too: a mistake can change the sound ("SMTIH" and "SMITH").
  return close(a, b) || close(soundKey(a), soundKey(b));
}

/** The words of the last name: before the comma, else the last word. */
function lastNameWords(name: string): string[] {
  const comma = name.indexOf(',');
  return comma > 0 ? nameWords(name.slice(0, comma)) : nameWords(name).slice(-1);
}

/** The last name of someone on the reservation is in the given name: "Lea Muster" and "MUSTER, TOM". */
export function sameLastName(given: string, names: string[]): boolean {
  return names.some((n) => {
    if (isPlaceholderName(n)) return false;
    const [g] = wordPair(given, n);
    const last = lastNameWords(n);
    return last.some((w) => w.length > 1) && (last.every((w) => g.includes(w)) || g.includes(last.join('')));
  });
}

/** The given name is this person's: like sameGuest, and the last name is part of it ("Anna" alone is not "MUSTER, ANNA"). */
export const samePerson = (given: string, names: string[]): boolean => names.some((n) => sameGuest(given, [n]) && sameLastName(given, [n]));

/** Only a first name of someone on the reservation: "Laura" and "MUSTER, LAURA". Not when the last name is unknown or part of it ("Berg" and "VAN DEN BERG, IDA"). */
export function onlyFirstName(given: string, names: string[]): boolean {
  const g = nameWords(given);
  return g.length > 0 && !sameLastName(given, names) && names.some((n) => n.includes(',') && g.every((w) => nameWords(n.slice(n.indexOf(',') + 1)).includes(w)));
}

/**
 * The name from the mail is probably one of the names on the reservation,
 * only spelled differently ("Meyer" and "MEIER", a typing mistake, another
 * second first name). Good enough to offer to a person, never to take.
 *
 * Without dates to check it with (withDates false), only the last name may
 * have a typing mistake: "Daniel" and "Daniela" are two people, and in a few
 * months of stays there is nearly always one like that.
 */
export function similarGuest(given: string, names: string[], withDates = true): boolean {
  return names.some((name) => {
    if (isPlaceholderName(name) || isPlaceholderName(given)) return false;
    const [g, n] = wordPair(given, name);
    const last = lastNameWords(name);
    const [short, long] = g.length <= n.length ? [g, n] : [n, g];
    const free = [...long];
    const hits = short.filter((w) => {
      const i = free.findIndex((l) => soundsLike(w, l) || ((withDates || last.includes(w) || last.includes(l)) && similarWord(w, l)));
      if (i >= 0) free.splice(i, 1);
      return i >= 0;
    });
    if (!hits.some((w) => w.length > 1)) return false;
    if (hits.length === short.length) return true;
    // Not every word fits: a first name and the last name have to.
    const lastNames = [...lastNameWords(given), ...last];
    return hits.length >= 2 && hits.some((w) => lastNames.some((l) => similarWord(w, l)));
  });
}

const LEGAL_FORMS = new Set(['ag', 'gmbh', 'sa', 'sarl', 'sagl', 'ltd', 'limited', 'inc', 'llc', 'co', 'kg', 'se', 'plc', 'bv', 'nv', 'spa', 'srl', 'the']);

/** The words of a company name without the legal form. */
export const companyWords = (name: string): string[] => nameWords(name).filter((w) => !LEGAL_FORMS.has(w));

/** "Beispiel AG" fits "Beispiel"; the legal form does not count. */
export function sameCompany(a: string, b: string): boolean {
  const x = companyWords(a);
  const y = companyWords(b);
  return x.length > 0 && y.length > 0 && sameWords(x, y);
}

/** The company from the mail is one of those on the reservation. */
export const hasCompany = (given: string, companies: string[] | undefined): boolean => !!companies?.some((c) => sameCompany(given, c));

/** A booking number in a comparable form: letters and digits only, upper case, no leading zeros. */
export const referenceKey = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^0+(?=.)/, '');

/** "Reservierungs-Nr.: " and the like before a number. */
const NUMBER_LABEL = /^(?:(?:hotel|reservierungs?|reservations?|res|rsv|buchungs?|booking|bestaetigungs?|bestätigungs?|confirmation|conf|nummer|number|nr|no|n°|id|code|#)(?![\p{L}\p{N}])[\s.:#°-]*|#\s*)+/iu;

/** A number as people write it, without what stands before it: "Res.-Nr. 0100000001" → "0100000001". */
export const bareReference = (value: string): string => value.trim().replace(NUMBER_LABEL, '').trim();

/**
 * A confirmation code with letters in it ("1A23B4CD"). The hotel's own
 * reservation numbers have only digits: taking the digits out of a code would
 * give the number of somebody else.
 */
export const isBookingCode = (value: string): boolean => {
  const bare = bareReference(value);
  // "R0100000001" is the hotel's number with something in front.
  return /\p{L}/u.test(bare) && /\d/.test(bare) && !/^\p{L}+[^\p{L}\p{N}]*0?\d{9}$/u.test(bare);
};

/**
 * The eight letters and digits of a booking confirmation ("1A23B4CD"). Nobody
 * guesses one. Letters in front of a number ("PO123456") are somebody's
 * counter: the next one is easy to guess.
 */
export const isConfirmationCode = (value: string): boolean => /^(?=.*\d)(?=.*[A-Z])[A-Z0-9]{8}$/i.test(value) && !/^[A-Z]+\d+$/i.test(value);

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
