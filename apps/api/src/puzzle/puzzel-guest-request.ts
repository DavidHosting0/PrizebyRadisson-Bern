/**
 * What a guest asks for in a Puzzel ticket, as the AI reads it: one entry per
 * invoice or booking, with everything that helps to find the reservation and
 * the changes wanted on the invoice. Also the rules for finding the
 * reservation from those details. Pure functions, no database, no network.
 */

export const INVOICE_ACTIONS = [
  'resend_only',
  'correct_and_reissue',
  'new_or_additional_invoice',
  'vat_tax_legal',
  'payment_refund',
  'invoice_question',
  'other_billing',
  'unclear',
] as const;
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
  'reservationNumber',
  'bookingReference',
  'bookingPlatform',
  'arrivalDate',
  'departureDate',
  'datesText',
  'roomNumber',
  'invoiceNumber',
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
  changes: InvoiceChange[];
  /** Address the invoice should go to, when the sender names another one. */
  sendTo: string | null;
};

export const URGENCIES = ['critical', 'high', 'normal', 'low'] as const;
export const CONFIDENCES = ['high', 'medium', 'low'] as const;

/** The analysis details as stored (schemaVersion 2) and sent to the page. */
export type AnalysisDetails = {
  schemaVersion: 2;
  /** Action of the first request; kept for filters and older pages. */
  invoiceAction: InvoiceAction;
  urgency: (typeof URGENCIES)[number];
  issueLabel: string;
  requests: GuestRequest[];
  /** What is missing to finish the request (German). */
  missingInfo: string[];
  otherDetails: string[];
  guestLanguage: string;
  /** Null for analyses made before prepared replies existed. */
  replyKind: ReplyKind | null;
  rationale: string;
  confidence: (typeof CONFIDENCES)[number];
};

export const MAX_REQUESTS = 8;
const MAX_CHANGES = 12;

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
  return out;
}

export function coerceRequest(raw: unknown): GuestRequest {
  const r = record(raw);
  const changes = Array.isArray(r.changes)
    ? r.changes.slice(0, MAX_CHANGES).map((c) => {
        const o = record(c);
        return {
          field: oneOf(o.field, CHANGE_FIELDS, 'other'),
          value: strOrNull(o.value, 500),
          note: strOrNull(o.note, 300),
        };
      })
    : [];
  return {
    action: oneOf(r.action, INVOICE_ACTIONS, 'unclear'),
    label: str(r.label, 120),
    reservation: coerceReservation(r.reservation),
    changes: changes.filter((c) => c.value || c.note || c.field !== 'other'),
    sendTo: emailOrNull(r.sendTo),
  };
}

const hasAnyKey = (r: ReservationKeys) => RESERVATION_FIELDS.some((f) => r[f]);

/**
 * Details in the current shape. Analyses from before prepared replies
 * (schemaVersion 1: one "booking" and "companyBilling") become one request.
 */
export function normalizeAnalysisDetails(raw: unknown): AnalysisDetails {
  const d = record(raw);
  const base = {
    schemaVersion: 2 as const,
    urgency: oneOf(d.urgency, URGENCIES, 'normal'),
    issueLabel: str(d.issueLabel, 120),
    otherDetails: stringList(d.otherDetails, 12),
    guestLanguage: str(d.guestLanguage, 12) || 'de',
    rationale: str(d.rationale, 1200),
    confidence: oneOf(d.confidence, CONFIDENCES, 'low'),
  };
  if (d.schemaVersion === 2) {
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
    guestName: strOrNull(booking.guestName),
    reservationNumber: strOrNull(booking.reservationNumber),
    bookingReference: null,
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
  const requests = action !== 'unclear' || hasAnyKey(reservation) ? [{ action, label: base.issueLabel, reservation, changes, sendTo: null }] : [];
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

/** Requests whose answer needs an invoice PDF (a copy, a corrected or a new one). */
export function requestsNeedingInvoice(requests: GuestRequest[]): GuestRequest[] {
  return requests.filter(
    (r) =>
      r.action === 'resend_only' ||
      r.action === 'correct_and_reissue' ||
      r.action === 'new_or_additional_invoice' ||
      (r.action === 'vat_tax_legal' && r.changes.length > 0),
  );
}

/** The reply goes out with an invoice. */
export const replyNeedsInvoice = (kind: ReplyKind | null): boolean => kind === 'invoice_attached';
