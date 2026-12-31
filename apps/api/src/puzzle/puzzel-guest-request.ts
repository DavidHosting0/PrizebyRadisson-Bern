/**
 * What a guest asks for in a Puzzel ticket, as the AI reads it: what the
 * ticket is about (invoice, complaint, refund, ...), one entry per
 * reservation or invoice, with everything that helps to find the reservation
 * and the changes wanted on the invoice. Also the rules for finding the
 * reservation from those details. Pure functions, no database, no network.
 */

import { onlyFirstName } from './puzzel-reservation-match';

/** What a ticket is about, most important first. Several are possible ("complaint" and "refund"). */
export const TICKET_TOPICS = [
  'invoice',
  'payment',
  'refund',
  'complaint',
  'cancellation',
  'booking',
  'reconfirmation',
  'lost_and_found',
  'tax',
  'information',
  'advertising',
  'other',
] as const;
export type TicketTopic = (typeof TICKET_TOPICS)[number];
export const MAX_TOPICS = 3;

export const INVOICE_ACTIONS = [
  'resend_only',
  'correct_and_reissue',
  'new_or_additional_invoice',
  'vat_tax_legal',
  'payment_refund',
  'invoice_question',
  'other_billing',
  // Not about the invoice, but still about one reservation.
  'complaint',
  'cancellation',
  'booking_change',
  'lost_item',
  'general_question',
  'unclear',
] as const;
/** What the guest wants for one reservation (the name stays from when only invoices were read). */
export type InvoiceAction = (typeof INVOICE_ACTIONS)[number];

/** What should be different on the invoice. */
export const CHANGE_FIELDS = [
  'recipient_name',
  'company_name',
  'address',
  'vat_number',
  'guest_name',
  'reference',
  'billing_email',
  'split',
  /** One invoice for several reservations. The hotel has none: every reservation has its own invoice. */
  'combined',
  'remove_charge',
  'amount',
  'payment',
  'stay_dates',
  'other',
] as const;
export type ChangeField = (typeof CHANGE_FIELDS)[number];

/** What the prepared reply does. */
export const REPLY_KINDS = ['invoice_attached', 'ask_for_details', 'answer_only', 'decline'] as const;
export type ReplyKind = (typeof REPLY_KINDS)[number];

/** Details that help to find the reservation in the hotel system. */
export const RESERVATION_FIELDS = [
  'guestName',
  'otherGuestNames',
  'guestEmail',
  'reservationNumber',
  'bookingReference',
  'bookingPlatform',
  'arrivalDate',
  'departureDate',
  'periodFrom',
  'periodTo',
  'datesText',
  'nights',
  'roomNumber',
  'invoiceNumber',
  'amount',
  'companyName',
] as const;
export type ReservationField = (typeof RESERVATION_FIELDS)[number];
export type ReservationKeys = Record<ReservationField, string | null>;

export type InvoiceChange = { field: ChangeField; value: string | null; note: string | null };

export type GuestRequest = {
  action: InvoiceAction;
  /** Short German line, e.g. "Rechnung 4711 mit Firmenadresse neu ausstellen". */
  label: string;
  reservation: ReservationKeys;
  /**
   * Not one reservation, but all that fit: every stay of a guest in a period
   * (periodFrom, periodTo), or all rooms of one booking. False in older analyses.
   */
  allStays: boolean;
  /** The sender wants to know something that stands on the invoice (ON_THE_INVOICE). False in older analyses. */
  question: boolean;
  changes: InvoiceChange[];
  /** Address the invoice should go to, when the sender names another one. */
  sendTo: string | null;
};

export const URGENCIES = ['critical', 'high', 'normal', 'low'] as const;
export const CONFIDENCES = ['high', 'medium', 'low'] as const;

/** The analysis details as stored (schemaVersion 3) and sent to the page. */
export type AnalysisDetails = {
  schemaVersion: 3;
  /** What the ticket is about, most important first; empty for analyses from before topics. */
  topics: TicketTopic[];
  /** Action of the first request; kept for filters and older pages. */
  invoiceAction: InvoiceAction;
  urgency: (typeof URGENCIES)[number];
  issueLabel: string;
  requests: GuestRequest[];
  /** Reservations the mail names beyond MAX_REQUESTS: they are not in requests, a person has to look after them. */
  requestsLeftOut: number;
  /** What is missing to finish the request (German). */
  missingInfo: string[];
  otherDetails: string[];
  guestLanguage: string;
  /** Who wrote the newest mail, as they sign it (not who stayed); both null in older analyses. */
  sender: { name: string | null; company: string | null };
  /** Kind of the prepared reply; null as long as none is written (and in analyses from before prepared replies). */
  replyKind: ReplyKind | null;
  /**
   * What was known about the reservations when the reply was written (see
   * puzzel-reply). Null: not written yet. Undefined: an analysis from before
   * replies were written after the search; its reply came with the analysis.
   */
  replyBasis?: string | null;
  rationale: string;
  confidence: (typeof CONFIDENCES)[number];
  /** Result of the automatic search in the stored hotel reservations (see puzzel-reservation-search). */
  reservationSearch: StoredReservationSearch | null;
  /** Confirmed stays with an invoice that a booking platform sends, as last seen in the hotel system (see puzzel-reply). */
  platformInvoices: PlatformInvoice[];
  /** Confirmed stays whose invoice cannot be sent as the guest wants it, as last seen in the hotel system (see puzzel-reply). */
  invoiceGaps: InvoiceGap[];
};

/** none: there is no invoice yet. ask: what only the guest can tell, like the address of the company (German). */
export type InvoiceGap = { reservationId: string; none: boolean; ask: string[] };

/** ours: the hotel has an invoice for the guest too, e.g. for the city tax paid on arrival. */
export type PlatformInvoice = { reservationId: string; platform: string; ours: boolean };

/** One reservation the search found or offers, as stored with the analysis. */
export type SearchHit = {
  reservationId: string;
  label: string;
  /** What the page shows of it; null for searches from before December 2026, and for a number typed in that the search does not know. */
  stay: ReservationFacts | null;
  /** Does the sender fit this one? Only where several belong to one request, so it can differ. */
  sender?: SenderCheck | null;
};

/** The reservation as staff need it to compare with the mail. */
export type ReservationFacts = {
  guestName: string | null;
  arrivalDate: string | null;
  departureDate: string | null;
  roomNumber: string | null;
  /** Company, group or booking channel it is booked for. */
  companies: string[];
  /** Booking numbers of a platform, a company or a group. */
  references: string[];
};

/** Numbers the hotel system can look a reservation up by. */
export const SEARCH_NUMBER_KINDS = ['reservationNumber', 'invoiceNumber', 'bookingReference'] as const;
export type SearchNumberKind = (typeof SEARCH_NUMBER_KINDS)[number];

/**
 * The kinds of steps in a search plan (see puzzel-search-plan), roughly best
 * first. "MailWindow" steps search the months around the guest's e-mail.
 */
export const SEARCH_STEP_KINDS = [
  'reservationNumber',
  'invoiceNumber',
  'bookingReference',
  'bookingReferenceStay',
  'guestArrival',
  'guestDeparture',
  'otherGuestStay',
  'roomArrival',
  'addressStay',
  'companyArrival',
  'guestPeriod',
  'guestMailWindow',
  'guestAfterMail',
  'addressPeriod',
  'addressName',
  'otherGuestMailWindow',
  'companyMailWindow',
  'similarStay',
  'guestEarlier',
  'similarPeriod',
] as const;
export type SearchStepKind = (typeof SEARCH_STEP_KINDS)[number];

/** What to ask the hotel system for in one step. */
export type SearchQuery =
  /** One number, e.g. the reservation number. */
  | { by: 'number'; numberKind: SearchNumberKind; value: string }
  /**
   * Reservations whose stay touches from..to (arrival on or before "to",
   * departure on or after "from"). lastName and roomNumber may narrow the
   * search in the hotel system; the result is checked with "match" anyway.
   */
  | { by: 'stay'; from: string; to: string; lastName: string | null; roomNumber: string | null }
  /** Reservations with this mail address on one of the guests, whose stay touches from..to. */
  | { by: 'address'; address: string; from: string; to: string };

/** What a listed reservation must match to count for the step; empty fields are not compared. */
export type SearchMatch = {
  /** One of these names is on the reservation (compared loosely). */
  names: string[];
  /** The names may also be spelled differently ("Meyer" and "MEIER"); only in weak steps. */
  similar?: boolean;
  companyName: string | null;
  roomNumber: string | null;
  /** A booking number of a platform or company on the reservation. */
  reference: string | null;
  /** Arrival and departure, each may be one day off. */
  arrivalDate: string | null;
  departureDate: string | null;
};

export type SearchStep = {
  kind: SearchStepKind;
  /** exact or strong: one reservation that fits is taken; weak: only offered to a person. */
  strength: LookupStrength;
  query: SearchQuery;
  match: SearchMatch;
  /** What the step does, German, for staff. */
  text: string;
};

export const STEP_OUTCOMES = ['found', 'several', 'conflict', 'none', 'unsupported', 'error', 'skipped'] as const;
/**
 * found: one reservation fits; several: more than one; conflict: found, but
 * the name or the dates from the mail speak against it; none; unsupported:
 * this hotel source cannot search that way; error; skipped: not run because
 * an earlier step decided.
 */
export type StepOutcome = (typeof STEP_OUTCOMES)[number];

export type SearchStepRun = SearchStep & { outcome: StepOutcome; hits: number };

export const SENDER_REASONS = ['hotel', 'email', 'colleague', 'company', 'name', 'code', 'name_only', 'other_email', 'last_name', 'stranger'] as const;
/**
 * Why the sender of the mail fits the reservation, or why not:
 * hotel: a colleague of the hotel wrote (forwarded mail); email: their address
 * is on the reservation; colleague: same company mail domain as an address on
 * it; company: they write for a company on it; name: the guest's name, and the
 * mail knows the number, the dates or the room; code: they wrote the code of
 * the booking confirmation themselves.
 * Not enough: name_only: the same name, but nothing else shows it is them;
 * other_email: the same name, but the reservation has another address and the
 * mail knows no date or number; last_name: only the last name is the same.
 * stranger: nothing in common. Counts as fitting: assistants and accounting
 * departments write like that every day (the hotel's decision, 2026-12-31).
 */
export type SenderReason = (typeof SENDER_REASONS)[number];

/** Whether the person who gets the reply belongs to the reservation (see puzzel-sender-check). */
export type SenderCheck = {
  fits: boolean;
  /** Null for people who may not see reservations. */
  reason: SenderReason | null;
};

export type StoredSearchResult = {
  requestIndex: number;
  status: 'found' | 'choose' | 'not_found' | 'skipped';
  /** The step that found the reservation. */
  via: SearchStepKind | null;
  match: SearchHit | null;
  /** Further reservations a person confirmed for the same request, after match by arrival; mostly none. */
  more: SearchHit[];
  /** A person said that this is the one; it was not searched for. */
  confirmed: boolean;
  /** Reservation numbers a person has said are not for this request; another one of the ticket can have them. */
  notThis?: string[];
  candidates: SearchHit[];
  /** Only for a found reservation; null when it was not compared (searches from before the check). With several: one that does not fit, if there is one. */
  sender: SenderCheck | null;
  /** German, for staff. */
  note: string | null;
  /** The whole plan with what each step brought: the instructions for a script in EMMA's Search Reservation. */
  steps: SearchStepRun[];
};

export type StoredReservationSearch = {
  searchedAt: string;
  /** Where it searched, e.g. "Gespeicherte EMMA-Reservierungen". */
  source: string;
  /** Day of the guest's first e-mail in the ticket (hotel time), which the plan counted from. */
  mailDay: string | null;
  results: StoredSearchResult[];
};

export const MAX_REQUESTS = 12;
/** Reservations of one request that are offered to a person, and that a person can confirm in one go. */
export const MAX_STAYS = 15;
const MAX_CHANGES = 12;

/**
 * The search as a person without the right to see reservations gets it: what
 * was searched and whether it was found, but not which reservation. They still
 * learn that the sender does not fit (they may be the one who sends the
 * invoice), but not why: that would tell what is on the reservation.
 */
export function hideReservationDetails(search: StoredReservationSearch): StoredReservationSearch {
  return {
    ...search,
    results: search.results.map((r) => ({ ...r, match: null, more: [], candidates: [], notThis: undefined, sender: r.sender && { fits: r.sender.fits, reason: null } })),
  };
}

// ---------------------------------------------------------------------------
// Reading untrusted values
// ---------------------------------------------------------------------------

export const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const strOrNull = (v: unknown, max = 300): string | null => {
  const s = str(v, max);
  return s ? s : null;
};
export const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
export const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
export const stringList = (v: unknown, maxItems: number, maxLen = 200): string[] =>
  Array.isArray(v) ? v.map((x) => str(x, maxLen)).filter(Boolean).slice(0, maxItems) : [];

/** A calendar date as YYYY-MM-DD, or null when it is not one. */
export function isoDate(v: unknown): string | null {
  const s = str(v, 20);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3])
    ? s
    : null;
}

/** An email address, or null. */
export function emailOrNull(v: unknown): string | null {
  const s = str(v, 200);
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(s) ? s : null;
}

export function coerceReservation(raw: unknown): ReservationKeys {
  const r = record(raw);
  const out = Object.fromEntries(RESERVATION_FIELDS.map((f) => [f, strOrNull(r[f], 200)])) as ReservationKeys;
  out.arrivalDate = isoDate(r.arrivalDate);
  out.departureDate = isoDate(r.departureDate);
  out.periodFrom = isoDate(r.periodFrom);
  out.periodTo = isoDate(r.periodTo);
  // A period only counts in the right order; one side alone is kept as given.
  if (out.periodFrom && out.periodTo && out.periodFrom > out.periodTo) [out.periodFrom, out.periodTo] = [out.periodTo, out.periodFrom];
  out.guestEmail = emailOrNull(r.guestEmail);
  const nights = str(r.nights, 10).match(/\d{1,3}/)?.[0];
  out.nights = nights && Number(nights) > 0 ? String(Number(nights)) : null;
  return out;
}

export function coerceTopics(raw: unknown): TicketTopic[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: TicketTopic[] = [];
  for (const v of list) {
    if (typeof v === 'string' && (TICKET_TOPICS as readonly string[]).includes(v) && !out.includes(v as TicketTopic)) out.push(v as TicketTopic);
  }
  return out.slice(0, MAX_TOPICS);
}

const SEARCH_STATUSES = ['found', 'choose', 'not_found', 'skipped'] as const;
const STRENGTHS = ['exact', 'strong', 'weak'] as const;
const MAX_STEPS = 24;

function coerceHit(raw: unknown): SearchHit | null {
  const h = record(raw);
  const reservationId = str(h.reservationId, 40);
  if (!reservationId) return null;
  const sender = coerceSenderCheck(h.sender);
  return { reservationId, label: str(h.label, 200), stay: coerceFacts(h.stay), ...(sender ? { sender } : {}) };
}

const coerceHits = (raw: unknown): SearchHit[] => (Array.isArray(raw) ? raw : []).map(coerceHit).filter((h): h is SearchHit => !!h).slice(0, MAX_STAYS);

function coerceFacts(raw: unknown): ReservationFacts | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = record(raw);
  return {
    guestName: strOrNull(s.guestName, 200),
    arrivalDate: isoDate(s.arrivalDate),
    departureDate: isoDate(s.departureDate),
    roomNumber: strOrNull(s.roomNumber, 20),
    companies: stringList(s.companies, 3),
    references: stringList(s.references, 3, 80),
  };
}

function coerceSenderCheck(raw: unknown): SenderCheck | null {
  const c = record(raw);
  if (typeof c.fits !== 'boolean') return null;
  const known = typeof c.reason === 'string' && (SENDER_REASONS as readonly string[]).includes(c.reason);
  // Searches stored before 2026-12-31 say that a stranger does not fit.
  return { fits: c.fits || c.reason === 'stranger', reason: known ? (c.reason as SenderReason) : null };
}

function coerceQuery(raw: unknown): SearchQuery | null {
  const q = record(raw);
  if (q.by === 'number') {
    const value = str(q.value, 80);
    return value ? { by: 'number', numberKind: oneOf(q.numberKind, SEARCH_NUMBER_KINDS, 'reservationNumber'), value } : null;
  }
  const from = isoDate(q.from);
  const to = isoDate(q.to);
  if (q.by === 'address') {
    const address = emailOrNull(q.address);
    return address && from && to ? { by: 'address', address, from, to } : null;
  }
  return q.by === 'stay' && from && to
    ? { by: 'stay', from, to, lastName: strOrNull(q.lastName, 80), roomNumber: strOrNull(q.roomNumber, 20) }
    : null;
}

function coerceStep(raw: unknown): SearchStepRun | null {
  const s = record(raw);
  const query = coerceQuery(s.query);
  if (!query || typeof s.kind !== 'string' || !(SEARCH_STEP_KINDS as readonly string[]).includes(s.kind)) return null;
  const m = record(s.match);
  return {
    kind: s.kind as SearchStepKind,
    strength: oneOf(s.strength, STRENGTHS, 'weak'),
    query,
    match: {
      names: stringList(m.names, 4, 200),
      ...(m.similar === true ? { similar: true } : {}),
      companyName: strOrNull(m.companyName, 200),
      roomNumber: strOrNull(m.roomNumber, 20),
      reference: strOrNull(m.reference, 80),
      arrivalDate: isoDate(m.arrivalDate),
      departureDate: isoDate(m.departureDate),
    },
    text: str(s.text, 300),
    outcome: oneOf(s.outcome, STEP_OUTCOMES, 'skipped'),
    hits: typeof s.hits === 'number' && s.hits > 0 ? Math.floor(s.hits) : 0,
  };
}

const FIRST_NAME_STEPS: readonly SearchStepKind[] = ['guestArrival', 'guestDeparture', 'otherGuestStay'];

/**
 * A first name and a day fit any Laura of these days. When the sender has
 * nothing in common with the reservation either, it is offered and not taken.
 */
export function offerFirstName(r: StoredSearchResult, guestNames: string[]): StoredSearchResult {
  if (r.status !== 'found' || r.confirmed || !r.match || !r.via || r.sender?.reason !== 'stranger' || !FIRST_NAME_STEPS.includes(r.via)) return r;
  const names = r.steps.find((s) => s.kind === r.via && s.outcome === 'found')?.match.names ?? [];
  if (!names.length || !names.every((n) => onlyFirstName(n, guestNames))) return r;
  return { ...r, status: 'choose', via: null, match: null, candidates: [r.match], sender: null, note: 'Nur der Vorname und die Tage passen, das reicht nicht sicher.' };
}

/** The stored search result, or null when there is none or it is unreadable. */
export function coerceReservationSearch(raw: unknown): StoredReservationSearch | null {
  const o = record(raw);
  if (!Array.isArray(o.results)) return null;
  return {
    searchedAt: str(o.searchedAt, 40),
    source: str(o.source, 80),
    mailDay: isoDate(o.mailDay),
    results: o.results.slice(0, MAX_REQUESTS).map((x) => {
      const r = record(x);
      const [match, more] = [coerceHit(r.match), coerceHits(r.more)];
      // With several stays an older search kept only the first doubt here, maybe the one that no longer counts.
      const doubt = [match, ...more].find((h) => h?.sender?.fits === false)?.sender;
      const result: StoredSearchResult = {
        requestIndex: typeof r.requestIndex === 'number' && r.requestIndex >= 0 ? Math.floor(r.requestIndex) : 0,
        status: oneOf(r.status, SEARCH_STATUSES, 'not_found'),
        via: typeof r.via === 'string' && (SEARCH_STEP_KINDS as readonly string[]).includes(r.via) ? (r.via as SearchStepKind) : null,
        match,
        more,
        confirmed: r.confirmed === true,
        candidates: coerceHits(r.candidates),
        ...(Array.isArray(r.notThis) && r.notThis.length ? { notThis: stringList(r.notThis, MAX_STAYS, 40) } : {}),
        sender: doubt ?? coerceSenderCheck(r.sender),
        note: strOrNull(r.note, 600),
        steps: (Array.isArray(r.steps) ? r.steps : []).slice(0, MAX_STEPS).map(coerceStep).filter((t): t is SearchStepRun => !!t),
      };
      // Stored before 2026-12-31: the doubt about the sender stopped it.
      return record(r.sender).fits === false ? offerFirstName(result, [match?.stay?.guestName ?? '']) : result;
    }),
  };
}

function coercePlatformInvoices(raw: unknown): PlatformInvoice[] {
  return (Array.isArray(raw) ? raw : []).slice(0, MAX_REQUESTS * MAX_STAYS).flatMap((x) => {
    const o = record(x);
    const [reservationId, platform] = [str(o.reservationId, 40), str(o.platform, 60)];
    return reservationId && platform ? [{ reservationId, platform, ours: o.ours === true }] : [];
  });
}

function coerceInvoiceGaps(raw: unknown): InvoiceGap[] {
  return (Array.isArray(raw) ? raw : []).slice(0, MAX_REQUESTS * MAX_STAYS).flatMap((x) => {
    const o = record(x);
    const reservationId = str(o.reservationId, 40);
    const gap = { reservationId, none: o.none === true, ask: stringList(o.ask, 5) };
    return reservationId && (gap.none || gap.ask.length) ? [gap] : [];
  });
}

/** "One invoice for the whole booking" is no splitting: analyses from before "combined" have it there. */
const COMBINED = /gesamtrechnung|sammelrechnung|zusammen(?:gefasst|fassen|legen)|\beine? (?:einzige |gemeinsame )?rechnung für (?:alle|die (?:ganze|gesamte)|beide)|\b(?:one|a single|1) invoice\b|\bcombined?\b/i;
const changeField = (field: ChangeField, ...texts: (string | null)[]): ChangeField => (field === 'split' && texts.some((t) => t && COMBINED.test(t)) ? 'combined' : field);

/** "All invoices from … to …": the dates are the ends of the period, not of one stay. */
const datesAsPeriod = (r: ReservationKeys): ReservationKeys => ({
  ...r,
  arrivalDate: null,
  departureDate: null,
  nights: null,
  periodFrom: r.periodFrom ?? r.arrivalDate,
  periodTo: r.periodTo ?? r.departureDate,
});

export function coerceRequest(raw: unknown): GuestRequest {
  const r = record(raw);
  const reservation = coerceReservation(r.reservation);
  const changes = Array.isArray(r.changes)
    ? r.changes.slice(0, MAX_CHANGES).map((c) => {
        const o = record(c);
        const [value, note] = [strOrNull(o.value, 500), strOrNull(o.note, 300)];
        return { field: changeField(oneOf(o.field, CHANGE_FIELDS, 'other'), value, note), value, note };
      })
    : [];
  return {
    action: oneOf(r.action, INVOICE_ACTIONS, 'unclear'),
    label: str(r.label, 120),
    reservation: r.allStays === true ? datesAsPeriod(reservation) : reservation,
    allStays: r.allStays === true,
    question: r.question === true,
    changes: changes.filter((c) => c.value || c.note || c.field !== 'other'),
    sendTo: emailOrNull(r.sendTo),
  };
}

const hasAnyKey = (r: ReservationKeys) => RESERVATION_FIELDS.some((f) => r[f]);

/** Every field empty. */
export const emptyReservation = (): ReservationKeys =>
  Object.fromEntries(RESERVATION_FIELDS.map((f) => [f, null])) as ReservationKeys;

/**
 * Details in the current shape. Analyses from before prepared replies
 * (schemaVersion 1: one "booking" and "companyBilling") become one request;
 * analyses from before topics (schemaVersion 2) have none.
 */
export function normalizeAnalysisDetails(raw: unknown): AnalysisDetails {
  const d = record(raw);
  const base = {
    schemaVersion: 3 as const,
    topics: coerceTopics(d.topics),
    reservationSearch: coerceReservationSearch(d.reservationSearch),
    platformInvoices: coercePlatformInvoices(d.platformInvoices),
    invoiceGaps: coerceInvoiceGaps(d.invoiceGaps),
    urgency: oneOf(d.urgency, URGENCIES, 'normal'),
    issueLabel: str(d.issueLabel, 120),
    requestsLeftOut: typeof d.requestsLeftOut === 'number' && d.requestsLeftOut > 0 ? Math.floor(d.requestsLeftOut) : 0,
    otherDetails: stringList(d.otherDetails, 12),
    guestLanguage: str(d.guestLanguage, 12) || 'de',
    sender: { name: strOrNull(record(d.sender).name, 120), company: strOrNull(record(d.sender).company, 200) },
    ...(d.replyBasis === null || typeof d.replyBasis === 'string' ? { replyBasis: strOrNull(d.replyBasis, 400) } : {}),
    rationale: str(d.rationale, 1200),
    confidence: oneOf(d.confidence, CONFIDENCES, 'low'),
  };
  if (d.schemaVersion === 2 || d.schemaVersion === 3) {
    const requests = Array.isArray(d.requests) ? d.requests.slice(0, MAX_REQUESTS).map(coerceRequest) : [];
    return {
      ...base,
      invoiceAction: requests[0]?.action ?? 'unclear',
      requests,
      missingInfo: stringList(d.missingInfo, 10),
      replyKind: d.replyKind === null ? null : oneOf(d.replyKind, REPLY_KINDS, 'answer_only'),
    };
  }
  // schemaVersion 1
  const booking = record(d.booking);
  const company = record(d.companyBilling);
  const extracted = record(company.extracted);
  const requested = record(company.requestedOnInvoice);
  const action = oneOf(d.invoiceAction, INVOICE_ACTIONS, 'unclear');
  const reservation: ReservationKeys = {
    ...emptyReservation(),
    guestName: strOrNull(booking.guestName),
    reservationNumber: strOrNull(booking.reservationNumber),
    bookingPlatform: strOrNull(booking.bookingPlatform),
    arrivalDate: isoDate(booking.checkInDate),
    departureDate: isoDate(booking.checkOutDate),
    datesText: [strOrNull(booking.checkInDate), strOrNull(booking.checkOutDate)].filter(Boolean).join(' – ') || null,
    roomNumber: strOrNull(booking.roomNumber),
    invoiceNumber: strOrNull(booking.invoiceNumber),
    companyName: strOrNull(extracted.companyName),
  };
  const changes: InvoiceChange[] = [];
  if (company.intent === 'yes') {
    const address = ['street', 'houseNumber', 'postalCode', 'city', 'country']
      .map((f) => strOrNull(extracted[f]))
      .filter(Boolean)
      .join(' ');
    if (requested.companyName === true && reservation.companyName) changes.push({ field: 'company_name', value: reservation.companyName, note: null });
    if (address) changes.push({ field: 'address', value: address, note: null });
    if (requested.vatNumber === true && strOrNull(extracted.vatNumber)) {
      changes.push({ field: 'vat_number', value: strOrNull(extracted.vatNumber), note: null });
    }
  }
  const requests = action !== 'unclear' || hasAnyKey(reservation) ? [{ action, label: base.issueLabel, reservation, allStays: false, question: false, changes, sendTo: null }] : [];
  return { ...base, invoiceAction: action, requests, missingInfo: [], replyKind: null };
}

// ---------------------------------------------------------------------------
// Finding the reservation
// ---------------------------------------------------------------------------

export type LookupKind =
  | 'reservationNumber'
  | 'invoiceNumber'
  | 'bookingReference'
  | 'guestArrival'
  | 'guestDeparture'
  | 'roomArrival'
  | 'companyArrival'
  | 'guestName';

/** exact: points to one reservation; strong: almost always one; weak: needs a person to pick. */
export type LookupStrength = 'exact' | 'strong' | 'weak';

export type LookupKey = { kind: LookupKind; strength: LookupStrength; values: Partial<ReservationKeys> };

export type ReservationLookup = {
  /** Best first. */
  keys: LookupKey[];
  /** True when at least one key should find the reservation on its own. */
  enough: boolean;
};

/** The ways to search for the reservation, best first. Later used by the EMMA search. */
export function reservationLookup(r: ReservationKeys): ReservationLookup {
  const keys: LookupKey[] = [];
  const add = (kind: LookupKind, strength: LookupStrength, fields: ReservationField[], optional: ReservationField[] = []) => {
    if (!fields.every((f) => r[f])) return;
    const values: Partial<ReservationKeys> = {};
    for (const f of [...fields, ...optional]) if (r[f]) values[f] = r[f];
    keys.push({ kind, strength, values });
  };
  add('reservationNumber', 'exact', ['reservationNumber']);
  add('invoiceNumber', 'exact', ['invoiceNumber']);
  add('bookingReference', 'strong', ['bookingReference'], ['bookingPlatform']);
  add('guestArrival', 'strong', ['guestName', 'arrivalDate'], ['departureDate']);
  if (!r.arrivalDate) add('guestDeparture', 'strong', ['guestName', 'departureDate']);
  add('roomArrival', 'strong', ['roomNumber', 'arrivalDate']);
  add('companyArrival', 'weak', ['companyName', 'arrivalDate']);
  if (!keys.some((k) => k.values.guestName)) add('guestName', 'weak', ['guestName'], ['datesText']);
  return { keys, enough: keys.some((k) => k.strength !== 'weak') };
}

/**
 * What to ask the guest for when the details are not enough to find the
 * reservation (German, for staff). Either the number or the name with a date
 * is enough, so only the part that is missing is asked for.
 */
export function lookupGap(r: ReservationKeys): string {
  const hasDate = !!(r.arrivalDate || r.departureDate);
  if (r.guestName && !hasDate) return 'An- oder Abreisedatum (oder Reservierungsnummer), um die Reservierung zu finden';
  if (hasDate && !r.guestName) return 'Name des Gastes (oder Reservierungsnummer), um die Reservierung zu finden';
  return 'Reservierungsnummer oder Name des Gastes mit An- oder Abreisedatum, um die Reservierung zu finden';
}

/**
 * The mail said enough to search with, and the hotel system has no such
 * reservation. tried: what it was searched with; ask: what helps to find it
 * after all (German, for staff and for the reply).
 */
export function notFoundGap(r: ReservationKeys): { tried: string; ask: string } {
  const numbers = [r.reservationNumber, r.bookingReference, r.invoiceNumber].filter((n): n is string => !!n);
  const dates = r.datesText ?? ([r.arrivalDate, r.departureDate].filter(Boolean).join(' bis ') || null);
  const tried = numbers.length ? numbers : [r.guestName, dates, r.roomNumber && `Zimmer ${r.roomNumber}`].filter((x): x is string => !!x);
  const ask = [
    r.guestName ? null : 'Name, auf den gebucht wurde',
    r.arrivalDate && r.departureDate ? null : 'An- und Abreisedatum',
    numbers.length ? null : 'Reservierungsnummer',
    r.bookingPlatform ? 'Buchungsbestätigung' : 'Buchungsbestätigung (oder wo gebucht wurde)',
  ].filter(Boolean);
  return { tried: tried.join(', '), ask: ask.join(', ') };
}

/**
 * What stands on an invoice from EMMA, for both prompts: a question that one of
 * these answers (GuestRequest.question) is answered with the invoice. The card is from the user
 * (2026-12-31), the rest was seen on real invoices. Add only what is really there:
 * the reply tells the guest to look for it.
 */
export const ON_THE_INVOICE = [
  'Empfänger mit Adresse, dazu USt-IdNr. und Firmennummer, wenn hinterlegt',
  'Rechnungsnummer und Rechnungsdatum',
  'Name des Gastes',
  'Reservierungsnummer und Buchungsnummer (Voucher)',
  'jede Leistung einzeln mit Datum und Betrag (z. B. Zimmer, City Tax)',
  'Mehrwertsteuer mit Satz und Gesamtbetrag',
  'die letzten vier Ziffern der Karte, wenn eine belastet wurde',
].join('; ');

/** Requests whose answer needs an invoice PDF (a copy, a corrected or a new one, or one that answers a question). */
export function requestsNeedingInvoice(requests: GuestRequest[]): GuestRequest[] {
  return requests.filter(
    (r) =>
      r.action === 'resend_only' ||
      r.action === 'correct_and_reissue' ||
      r.action === 'new_or_additional_invoice' ||
      (r.action === 'vat_tax_legal' && (r.changes.length > 0 || r.question)),
  );
}

/** The reply goes out with an invoice. */
export const replyNeedsInvoice = (kind: ReplyKind | null): boolean => kind === 'invoice_attached';
