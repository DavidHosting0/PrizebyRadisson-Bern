import {
  RESERVATION_FIELDS,
  isoDate,
  lookupGap,
  type InvoiceAction,
  type LookupStrength,
  type ReservationKeys,
  type SearchMatch,
  type SearchQuery,
  type SearchStep,
  type SearchStepKind,
  type SearchStepRun,
} from './puzzel-guest-request';
import {
  DATE_TOLERANCE_DAYS,
  addDays,
  daysBetween,
  hasCompany,
  isPlaceholderName,
  nameWords,
  sameGuest,
  sameReference,
  sameRoom,
  similarGuest,
  stayFits,
  stayWindow,
  type ReservationCandidate,
  type ReservationSource,
} from './puzzel-reservation-match';

/**
 * The search plan: for one reservation from a guest's mail, the ways to find
 * it in the hotel system, best first, with fallbacks. A wrong or missing
 * reservation number falls back to the name with the dates, then to the name
 * in an approximate period, then to the name in the months before the mail
 * (invoice requests are mostly about a stay in the three months before), and
 * so on.
 *
 * The plan is plain data. Each step says what to ask the hotel system for
 * (a number, or the stays in a date window, optionally with a last name or
 * room to type into the search) and what a listed reservation must match.
 * runSearchPlan follows it with a ReservationSource; a script in EMMA's
 * "Search Reservation" can follow the same steps (docs/PUZZEL-RESERVATION-SEARCH.md).
 */

/** Invoice questions are mostly about a stay in about the three months before the first mail. */
export const MAIL_WINDOW_DAYS = 92;
/** After that, the name is still looked for up to a year back, but only offered to a person. */
export const EARLIER_WINDOW_DAYS = 365;
/** Cancellations and changes are about a stay after the mail. */
export const AHEAD_WINDOW_DAYS = 365;
/** A weak step with more results than this does not stop the search: too many to offer. */
export const MAX_CHOICES = 5;

const AHEAD_ACTIONS: readonly InvoiceAction[] = ['cancellation', 'booking_change'];

export type PlanContext = {
  /** Day of the guest's first mail in the ticket, YYYY-MM-DD in hotel time. */
  mailDay?: string | null;
  /** What the guest wants; cancellations and changes search after the mail instead of before. */
  action?: InvoiceAction;
};

export type SearchPlan = {
  steps: SearchStep[];
  /** The details the plan searches with (a missing date filled in from the nights). */
  keys: ReservationKeys;
};

export type ReservationSearch =
  /** One reservation fits; "note" says how it was found when that is worth checking. */
  | { status: 'found'; match: ReservationCandidate; via: SearchStepKind; note: string | null; steps: SearchStepRun[] }
  /** Not clear: a person picks one of the candidates (or another one). */
  | { status: 'choose'; candidates: ReservationCandidate[]; note: string; steps: SearchStepRun[] }
  | { status: 'not_found'; note: string; steps: SearchStepRun[] };

/** German, for staff: "Gefunden über …". */
export const STEP_KIND_LABEL: Record<SearchStepKind, string> = {
  reservationNumber: 'Reservierungsnummer',
  invoiceNumber: 'Rechnungsnummer',
  bookingReference: 'Buchungsnummer',
  bookingReferenceStay: 'Buchungsnummer im Zeitraum',
  guestArrival: 'Name und Anreise',
  guestDeparture: 'Name und Abreise',
  otherGuestStay: 'Mitreisende und Daten',
  roomArrival: 'Zimmer und Daten',
  companyArrival: 'Firma und Daten',
  guestPeriod: 'Name im genannten Zeitraum',
  guestMailWindow: 'Name in den 3 Monaten vor der E-Mail',
  guestAfterMail: 'Name in Reservierungen nach der E-Mail',
  otherGuestMailWindow: 'Mitreisende rund um das E-Mail-Datum',
  companyMailWindow: 'Firma rund um das E-Mail-Datum',
  similarStay: 'Ähnlicher Name und Daten',
  guestEarlier: 'Name 3 bis 12 Monate vor der E-Mail',
  similarPeriod: 'Ähnlicher Name im Zeitraum',
};

// ---------------------------------------------------------------------------
// Building the plan
// ---------------------------------------------------------------------------

type Window = { from: string; to: string };

const NO_MATCH: SearchMatch = { names: [], companyName: null, roomNumber: null, reference: null, arrivalDate: null, departureDate: null };

/** "12.03.2027" */
const de = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
const range = (w: Window) => `${de(w.from)} bis ${de(w.to)}`;

/** First and last name: enough to take a single hit in a wide window. */
const isFullName = (name: string) => nameWords(name).filter((w) => w.length > 1).length >= 2;

/** The last name, as typed into a name search: "BEISPIEL, MIA" and "Frau Mia Beispiel" give "BEISPIEL" and "Beispiel". */
export function lastNameOf(name: string): string | null {
  const part = name.includes(',') ? name.split(',')[0] : name;
  const tokens = part
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}\p{M}'-]/gu, ''))
    .filter((t) => nameWords(t).some((w) => w.length > 1));
  return tokens.length ? tokens[tokens.length - 1] : null;
}

/** Other guests of the same reservation, separated by ";" or line breaks. */
function otherNames(r: ReservationKeys): string[] {
  return (r.otherGuestNames ?? '')
    .split(/[;\n]/)
    .map((n) => n.trim())
    .filter((n) => n && !isPlaceholderName(n) && !(r.guestName && sameGuest(n, [r.guestName])))
    .slice(0, 3);
}

/** A missing arrival or departure from the other date and the nights. */
function withNights(r: ReservationKeys): ReservationKeys {
  const n = r.nights ? Number(r.nights) : 0;
  if (!n || n > 60) return r;
  if (r.arrivalDate && !r.departureDate) return { ...r, departureDate: addDays(r.arrivalDate, n) };
  if (r.departureDate && !r.arrivalDate) return { ...r, arrivalDate: addDays(r.departureDate, -n) };
  return r;
}

function periodWindow(r: ReservationKeys): Window | null {
  const from = r.periodFrom ?? r.periodTo;
  const to = r.periodTo ?? r.periodFrom;
  return from && to ? { from: addDays(from, -DATE_TOLERANCE_DAYS), to: addDays(to, DATE_TOLERANCE_DAYS) } : null;
}

/**
 * Build the search plan for one reservation. Needs no hotel system: the same
 * details always give the same plan.
 */
export function buildSearchPlan(raw: ReservationKeys, ctx: PlanContext = {}): SearchPlan {
  const r = withNights(raw);
  const steps: SearchStep[] = [];
  const add = (kind: SearchStepKind, strength: LookupStrength, query: SearchQuery, match: Partial<SearchMatch>, text: string) => {
    const step: SearchStep = { kind, strength, query, match: { ...NO_MATCH, ...match }, text };
    const same = JSON.stringify([step.query, step.match]);
    if (!steps.some((s) => JSON.stringify([s.query, s.match]) === same)) steps.push(step);
  };
  const byNumber = (numberKind: 'reservationNumber' | 'invoiceNumber' | 'bookingReference', value: string): SearchQuery => ({
    by: 'number',
    numberKind,
    value,
  });
  const byStay = (w: Window, name: string | null = null, room: string | null = null): SearchQuery => ({
    by: 'stay',
    from: w.from,
    to: w.to,
    lastName: name ? lastNameOf(name) : null,
    roomNumber: room,
  });

  const guest = r.guestName && !isPlaceholderName(r.guestName) ? r.guestName : null;
  const others = otherNames(r);
  const dates = { arrivalDate: r.arrivalDate, departureDate: r.departureDate };
  const datesText = [r.arrivalDate && `Anreise ${de(r.arrivalDate)}`, r.departureDate && `Abreise ${de(r.departureDate)}`]
    .filter(Boolean)
    .join(', ');
  const stay = stayWindow(r);
  const period = periodWindow(r);
  const mailDay = isoDate(ctx.mailDay);
  const ahead = !!ctx.action && AHEAD_ACTIONS.includes(ctx.action);
  const mail: Window | null = mailDay
    ? ahead
      ? { from: addDays(mailDay, -DATE_TOLERANCE_DAYS), to: addDays(mailDay, AHEAD_WINDOW_DAYS) }
      : { from: addDays(mailDay, -MAIL_WINDOW_DAYS), to: addDays(mailDay, DATE_TOLERANCE_DAYS) }
    : null;
  const earlier: Window | null =
    mailDay && !ahead ? { from: addDays(mailDay, -EARLIER_WINDOW_DAYS), to: addDays(mailDay, -MAIL_WINDOW_DAYS - 1) } : null;

  // 1. Numbers: one search, one answer.
  if (r.reservationNumber) {
    add('reservationNumber', 'exact', byNumber('reservationNumber', r.reservationNumber), {}, `Reservierungsnummer ${r.reservationNumber} suchen`);
  }
  if (r.invoiceNumber) add('invoiceNumber', 'exact', byNumber('invoiceNumber', r.invoiceNumber), {}, `Rechnungsnummer ${r.invoiceNumber} suchen`);
  if (r.bookingReference) {
    const platform = r.bookingPlatform ? ` (${r.bookingPlatform})` : '';
    add('bookingReference', 'strong', byNumber('bookingReference', r.bookingReference), {}, `Buchungsnummer ${r.bookingReference}${platform} suchen`);
    // Where the hotel system cannot search by it: look through the stays of the time in question.
    const w = stay ?? period ?? mail;
    if (w) {
      add('bookingReferenceStay', 'strong', byStay(w), { reference: r.bookingReference }, `Reservierungen vom ${range(w)} nach der Buchungsnummer ${r.bookingReference} durchsehen`);
    }
  }

  // 2. Name, room or company with the dates from the mail (each date may be one day off).
  if (stay) {
    if (guest) {
      add(r.arrivalDate ? 'guestArrival' : 'guestDeparture', 'strong', byStay(stay, guest), { names: [guest], ...dates }, `Name «${guest}» mit ${datesText} suchen (±1 Tag)`);
    }
    for (const n of others) add('otherGuestStay', 'strong', byStay(stay, n), { names: [n], ...dates }, `Mitreisende «${n}» mit ${datesText} suchen (±1 Tag)`);
    if (r.roomNumber) {
      add('roomArrival', 'strong', byStay(stay, null, r.roomNumber), { roomNumber: r.roomNumber, ...dates }, `Zimmer ${r.roomNumber} mit ${datesText} suchen (±1 Tag)`);
    }
    if (r.companyName) {
      add('companyArrival', 'weak', byStay(stay), { companyName: r.companyName, ...dates }, `Firma «${r.companyName}» mit ${datesText} suchen (±1 Tag)`);
    }
  }

  // 3. The name in the approximate period the guest names ("im März").
  if (period && guest) {
    add('guestPeriod', isFullName(guest) ? 'strong' : 'weak', byStay(period, guest), { names: [guest] }, `Name «${guest}» im Zeitraum ${range(period)} suchen`);
  }

  // 4. Around the mail: before it for invoices and complaints, after it for cancellations and changes.
  if (mail) {
    if (guest) {
      add(
        ahead ? 'guestAfterMail' : 'guestMailWindow',
        isFullName(guest) ? 'strong' : 'weak',
        byStay(mail, guest),
        { names: [guest] },
        ahead
          ? `Name «${guest}» in Reservierungen vom ${range(mail)} suchen (nach der E-Mail)`
          : `Name «${guest}» in Aufenthalten vom ${range(mail)} suchen (3 Monate vor der E-Mail)`,
      );
    }
    for (const n of others) add('otherGuestMailWindow', 'weak', byStay(mail, n), { names: [n] }, `Mitreisende «${n}» in Aufenthalten vom ${range(mail)} suchen`);
    if (r.companyName) {
      add('companyMailWindow', 'weak', byStay(mail), { companyName: r.companyName }, `Firma «${r.companyName}» in Aufenthalten vom ${range(mail)} suchen`);
    }
  }
  // 5. The name spelled differently, with the dates. After the exact name at other times, so a person sees both.
  if (stay && guest) {
    add('similarStay', 'weak', byStay(stay), { names: [guest], similar: true, ...dates }, `Ähnlich geschriebenen Namen wie «${guest}» mit ${datesText} suchen (±1 Tag)`);
  }
  if (earlier && guest) {
    add('guestEarlier', 'weak', byStay(earlier, guest), { names: [guest] }, `Name «${guest}» in Aufenthalten vom ${range(earlier)} suchen (3 bis 12 Monate vor der E-Mail)`);
  }
  // 6. Last resort without dates: the name spelled differently. A last name alone would fit too many.
  const around = period ?? mail;
  if (!stay && around && guest && isFullName(guest)) {
    add('similarPeriod', 'weak', byStay(around), { names: [guest], similar: true }, `Ähnlich geschriebenen Namen wie «${guest}» in Aufenthalten vom ${range(around)} suchen`);
  }

  return { steps, keys: r };
}

// ---------------------------------------------------------------------------
// Following the plan
// ---------------------------------------------------------------------------

/** The reservation matches what the step looks for. */
export function stepMatches(m: SearchMatch, c: ReservationCandidate): boolean {
  if (!stayFits(m, c)) return false;
  const withDates = !!(m.arrivalDate || m.departureDate);
  const fits = (n: string) => (m.similar ? similarGuest(n, c.guestNames, withDates) : sameGuest(n, c.guestNames));
  if (m.names.length && !m.names.some(fits)) return false;
  if (m.roomNumber && !sameRoom(m.roomNumber, c.roomNumber)) return false;
  if (m.companyName && !hasCompany(m.companyName, c.companyNames)) return false;
  if (m.reference && !sameReference(m.reference, c.references)) return false;
  return true;
}

/** The names or the dates from the mail speak against this reservation. Only what both sides know is compared. */
function contradicts(c: ReservationCandidate, r: ReservationKeys, mailNames: string[], similar = false): boolean {
  const names = c.guestNames.filter((n) => !isPlaceholderName(n));
  const fits = (n: string) => (similar ? similarGuest(n, names) : sameGuest(n, names));
  if (mailNames.length && names.length && !mailNames.some(fits)) return true;
  return !stayFits(r, c);
}

/** Several fit: keep those that also match the booking number, room, company, exact dates or nights, as long as one is left. */
function narrow(list: ReservationCandidate[], r: ReservationKeys): ReservationCandidate[] {
  let out = list;
  const keep = (f: (c: ReservationCandidate) => boolean) => {
    const next = out.filter(f);
    if (next.length) out = next;
  };
  if (r.bookingReference) keep((c) => sameReference(r.bookingReference!, c.references));
  if (r.roomNumber) keep((c) => sameRoom(r.roomNumber, c.roomNumber));
  if (r.companyName) keep((c) => hasCompany(r.companyName!, c.companyNames));
  if (r.arrivalDate) keep((c) => c.arrivalDate === r.arrivalDate);
  if (r.departureDate) keep((c) => c.departureDate === r.departureDate);
  if (r.nights) keep((c) => !!c.arrivalDate && !!c.departureDate && daysBetween(c.arrivalDate, c.departureDate) === Number(r.nights));
  return out;
}

const touches = (c: ReservationCandidate, w: Window) => (!c.arrivalDate || c.arrivalDate <= w.to) && (!c.departureDate || c.departureDate >= w.from);
const sentence = (parts: string[]) => `${parts.join('; ')}.`;

/**
 * Follow the plan. Takes a reservation only when exactly one fits a step that
 * is sure enough and nothing speaks against it; otherwise a person chooses.
 * The first step with fitting results decides, except a weak step with too
 * many. A step that fails is noted and the next one is tried.
 */
export async function runSearchPlan(source: ReservationSource, plan: SearchPlan): Promise<ReservationSearch> {
  const r = plan.keys;
  const steps: SearchStepRun[] = plan.steps.map((s) => ({ ...s, outcome: 'skipped', hits: 0 }));
  if (!steps.length) {
    const any = RESERVATION_FIELDS.some((f) => r[f]);
    return { status: 'not_found', note: any ? `Zu wenig Angaben, es fehlt: ${lookupGap(r)}.` : 'Keine Angaben, um die Reservierung zu finden.', steps };
  }

  const mailNames = [r.guestName, ...otherNames(r)].filter((n): n is string => !!n && !isPlaceholderName(n));
  const notes: string[] = [];
  /** Found, but the name or dates are different. */
  const doubtful = new Map<string, ReservationCandidate>();
  /** Each date window is asked for once; a wider one answers the narrower ones. */
  const fetched: (Window & { list: ReservationCandidate[] })[] = [];
  const stays = async (w: Window) => {
    const cover = fetched.find((f) => f.from <= w.from && f.to >= w.to);
    if (cover) return cover.list.filter((c) => touches(c, w));
    const list = await source.findByStay(w.from, w.to);
    fetched.push({ ...w, list });
    return list;
  };
  let failed = 0;

  for (const step of steps) {
    const label = STEP_KIND_LABEL[step.kind];
    const q = step.query;
    const what = q.by === 'number' ? `${label} ${q.value}` : label;
    let hits: ReservationCandidate[];
    try {
      if (q.by === 'number') {
        if (source.canFindByNumber && !source.canFindByNumber(q.numberKind)) {
          step.outcome = 'unsupported';
          continue;
        }
        hits = await source.findByNumber(q.numberKind, q.value);
      } else {
        hits = (await stays(q)).filter((c) => stepMatches(step.match, c));
      }
    } catch {
      step.outcome = 'error';
      failed++;
      continue;
    }
    step.hits = hits.length;
    if (!hits.length) {
      step.outcome = 'none';
      if (q.by === 'number') notes.push(`${what} nicht gefunden`);
      continue;
    }

    const fitting = hits.filter((c) => !contradicts(c, r, mailNames, step.match.similar));
    // Many stays of the company under other names say nothing about this guest.
    const others = hits.filter((c) => !fitting.includes(c));
    if (step.match.names.length || step.strength !== 'weak' || others.length <= MAX_CHOICES) {
      for (const c of others) doubtful.set(c.reservationId, c);
    }
    if (!fitting.length) {
      step.outcome = 'conflict';
      notes.push(`${what} gehört zu einer Reservierung mit anderem Namen oder anderen Daten`);
      continue;
    }

    const best = narrow(fitting, r);
    step.outcome = best.length > 1 ? 'several' : 'found';
    if (step.strength === 'weak' && best.length > MAX_CHOICES) {
      notes.push(`${label}: ${best.length} Treffer, zu viele für einen Vorschlag`);
      continue;
    }
    if (best.length === 1 && step.strength !== 'weak' && !doubtful.size) {
      const plain = step.kind === 'reservationNumber' || step.kind === 'invoiceNumber';
      return {
        status: 'found',
        match: best[0],
        via: step.kind,
        note: plain && !notes.length ? null : sentence([`Gefunden über ${label}`, ...notes]),
        steps,
      };
    }
    const why =
      step.strength === 'weak'
        ? `Nur über ${label} gefunden, das reicht nicht sicher`
        : best.length > 1
          ? `Mehrere Reservierungen passen zu ${label}`
          : `Über ${label} gefunden, aber die Angaben widersprechen sich`;
    const candidates = [...best, ...[...doubtful.values()].filter((c) => !best.includes(c))];
    return { status: 'choose', candidates, note: sentence([...notes, why]), steps };
  }

  if (failed) notes.push(`${failed} Suchschritt${failed > 1 ? 'e' : ''} fehlgeschlagen`);
  if (doubtful.size) return { status: 'choose', candidates: [...doubtful.values()], note: sentence(notes), steps };
  return { status: 'not_found', note: sentence([...notes, 'Keine passende Reservierung gefunden']), steps };
}

/**
 * Find the reservation for the details from the mail: build the plan and
 * follow it. With the day of the mail, the name alone is searched in the
 * months before it (after it for cancellations and changes).
 */
export function findReservation(source: ReservationSource, r: ReservationKeys, ctx: PlanContext = {}): Promise<ReservationSearch> {
  return runSearchPlan(source, buildSearchPlan(r, ctx));
}
