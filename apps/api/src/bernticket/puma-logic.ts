/**
 * Pure helpers for the Puma API (Bern's ticket platform, api.bern.com),
 * taken over 1:1 from the former bernticket.com gateway (bernTicketProxy.ts).
 * No network, no state: the session lives in PumaClientService.
 */
import { normalizeBernTicketBookingNumber } from '@housekeeping/shared';

/**
 * Cloudflare answers "untrusted" clients with an HTML "Just a moment…" page
 * (HTTP 403) instead of JSON. Browser-like headers make that less likely.
 */
export const PUMA_CLIENT_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json',
  'Accept-Language': 'de-CH,de;q=0.9,en-US;q=0.8,en;q=0.7',
  'sec-ch-ua': '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"',
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'cross-site',
};

export const PUMA_ORIGIN_HEADERS: Record<string, string> = {
  Origin: 'https://puma.bern.com',
  Referer: 'https://puma.bern.com/',
};

/** A pending 2FA login is dropped after this long (a new login then sends a new code). */
export const PENDING_2FA_TTL_MS = 10 * 60 * 1000;

/** Pause before each import row after the first: 650–1100 ms, against Cloudflare rate limits. */
export function importThrottleMs(rowIndex: number, random: () => number = Math.random): number {
  if (rowIndex <= 0) return 0;
  return 650 + Math.floor(random() * 450);
}

export function pumaApiUrl(baseUrl: string, path: string): string {
  const base = baseUrl.replace(/\/$/, '');
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${base}/api/v1${p}`;
}

/** JWT payload without signature check (to find the hostId). */
export function decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return {};
    const payload = Buffer.from(parts[1]!, 'base64url').toString('utf-8');
    const parsed = JSON.parse(payload) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const HOST_ID_KEYS = ['hostId', 'host_id', 'hid', 'host', 'hotelId', 'hotel_id'] as const;

function hostIdValue(v: unknown): string | null {
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

/** hostId from a login / 2FA / profile response: top level, then `user`. */
export function hostIdFromResponse(data: Record<string, unknown>): string | null {
  for (const k of ['hostId', 'host_id', 'host', 'hotelId', 'hotel_id']) {
    const v = hostIdValue(data[k]);
    if (v) return v;
  }
  if (data.user && typeof data.user === 'object') {
    const u = data.user as Record<string, unknown>;
    for (const k of ['hostId', 'host_id', 'host']) {
      const v = hostIdValue(u[k]);
      if (v) return v;
    }
  }
  return null;
}

/** hostId from the claims of a Puma JWT. */
export function hostIdFromJwt(token: string): string | null {
  const jwt = decodeJwtPayload(token);
  for (const k of HOST_ID_KEYS) {
    const v = hostIdValue(jwt[k]);
    if (v) return v;
  }
  return null;
}

/** Does this login response ask for a 2FA code? */
export function detectsNeed2FA(data: Record<string, unknown>, status: number): boolean {
  if (data.requiresTwoFactor === true || data.twoFactorRequired === true) return true;
  if (data.require2fa === true || data.requires2fa === true) return true;
  if (typeof data.type === 'string' && data.type.toLowerCase().includes('2fa')) return true;
  if (typeof data.status === 'string' && data.status.toLowerCase().includes('2fa')) return true;

  const msg = typeof data.message === 'string' ? data.message.toLowerCase() : '';
  if (
    msg.includes('2fa') ||
    msg.includes('two factor') ||
    msg.includes('two-factor') ||
    msg.includes('zweifaktor')
  ) {
    return true;
  }

  // Some APIs use 202 or 428 for "action required".
  return status === 202 || status === 428;
}

/** access token from a Puma response (field names differ by endpoint). */
export function tokenFromResponse(data: Record<string, unknown>): string | undefined {
  for (const k of ['accessToken', 'access_token', 'token']) {
    const v = data[k];
    if (typeof v === 'string' && v) return v;
  }
  return undefined;
}

/** Cookie name=value pairs from a fetch response. */
export function extractCookies(res: Response): string[] {
  const cookies: string[] = [];
  try {
    const setCookies =
      (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
    for (const c of setCookies) {
      const name = c.split(';')[0];
      if (name) cookies.push(name);
    }
  } catch {
    /* getSetCookie not supported */
  }

  if (cookies.length === 0) {
    const raw = res.headers.get('set-cookie');
    if (raw) {
      for (const part of raw.split(/,(?=\s*\w+=)/)) {
        const name = part.split(';')[0]?.trim();
        if (name) cookies.push(name);
      }
    }
  }
  return cookies;
}

/**
 * YYYY-MM-DD from a Date, YYYY-MM-DD, an ISO date-time, dd.mm.yyyy (also / or -),
 * or anything Date can parse. Null when it is not a date.
 */
export function toIsoDateOrNull(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const isoDateTime = /^(\d{4}-\d{2}-\d{2})[T\s].*$/.exec(raw);
  if (isoDateTime) return isoDateTime[1]!;

  const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:\s+.*)?$/.exec(raw);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m!.padStart(2, '0')}-${d!.padStart(2, '0')}`;
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

/** Our create form (or the arrival check). */
export type CreateTicketInput = {
  guestName?: string;
  bookingNumber?: string;
  otaNumber?: string;
  validFrom?: string;
  validTo?: string;
  ticketsAmount?: number;
  guestEmail?: string;
};

/** Body of POST /api/v1/bernticket/booking. */
export type PumaCreateBookingBody = {
  hostId?: string;
  bookingNumber: string;
  guestName: string;
  guestEmail?: string;
  validFrom: string;
  validTo: string;
  ticketType?: 'SINGLE' | 'GROUP';
  nrOfTickets: number;
};

/**
 * Create body for Puma, as the gateway built it: booking number falls back to
 * the OTA number, validTo to validFrom + 30 days, always SINGLE.
 */
export function buildCreateBookingBody(
  input: CreateTicketInput,
  hostId: string,
  now: Date = new Date(),
): PumaCreateBookingBody {
  const validFrom = toIsoDateOrNull(input.validFrom) ?? now.toISOString().slice(0, 10);
  const to = new Date(validFrom);
  to.setDate(to.getDate() + 30);
  const validTo = toIsoDateOrNull(input.validTo) ?? to.toISOString().slice(0, 10);
  const body: PumaCreateBookingBody = {
    hostId,
    bookingNumber:
      input.bookingNumber?.trim() || input.otaNumber?.trim() || `Gateway-${now.getTime()}`,
    guestName: input.guestName?.trim() || 'Gast',
    guestEmail: input.guestEmail?.trim() || undefined,
    validFrom,
    validTo,
    ticketType: 'SINGLE',
    nrOfTickets: Math.max(1, Number(input.ticketsAmount) || 1),
  };
  if (!hostId) delete body.hostId;
  if (!body.guestEmail) delete body.guestEmail;
  return body;
}

/** hostId as Puma's import wants it: digits become a number. */
export function hostIdForImport(hostId: string): string | number {
  return /^\d+$/.test(hostId) ? Number(hostId) : hostId;
}

/** Readable message for a failed Puma request (JSON `message`, Cloudflare page, or HTTP status). */
export function pumaErrorMessage(text: string, status: number, fallback?: string): string {
  if (text.includes('Just a moment') || text.includes('challenges.cloudflare.com')) {
    return `HTTP ${status} (Cloudflare „Just a moment…“ – Request von Server-IP blockiert, nicht die Bern-API)`;
  }
  try {
    const parsed = JSON.parse(text) as { message?: string | string[] };
    if (Array.isArray(parsed.message)) return parsed.message.join(', ');
    if (typeof parsed.message === 'string' && parsed.message) return parsed.message;
  } catch {
    /* not JSON */
  }
  return fallback ?? `HTTP ${status}`;
}

/** Activation code of a Puma booking response, if any. */
export function activationCodeFrom(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const v = (data as Record<string, unknown>).activationCode;
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number') return String(v);
  return null;
}

/** Puma booking id (falls back to the booking number, as the gateway did). */
export function bookingIdFrom(data: Record<string, unknown>): string | undefined {
  if (data.id != null && String(data.id)) return String(data.id);
  return typeof data.bookingNumber === 'string' ? data.bookingNumber : undefined;
}

/** Puma answers its booking list in `data`; other wrappers are read as well. */
export function bookingListFrom(data: unknown): Array<Record<string, unknown>> {
  const rows = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : null;
  if (!data || typeof data !== 'object') return [];
  const direct = rows(data);
  if (direct) return direct;
  const keys = ['data', 'items', 'bookings', 'results'];
  const body = data as Record<string, unknown>;
  for (const k of keys) {
    const list = rows(body[k]);
    if (list) return list;
  }
  if (body.data && typeof body.data === 'object') {
    const inner = body.data as Record<string, unknown>;
    for (const k of keys) {
      const list = rows(inner[k]);
      if (list) return list;
    }
  }
  return [];
}

/**
 * The booking with exactly this number that still counts (a cancelled one is no
 * ticket). `anyZeros`: "0175792544" is the same reservation as "175792544".
 */
export function workingBookingByNumber(
  list: Array<Record<string, unknown>>,
  bookingNumber: string,
  anyZeros = false,
): Record<string, unknown> | null {
  const form = (v: string) => (anyZeros ? normalizeBernTicketBookingNumber(v) : v);
  const matching = list.filter(
    (b) =>
      b.id != null && form(String(b.bookingNumber ?? '').trim()) === form(bookingNumber) && b.state !== 'CANCELLED',
  );
  return matching.find((b) => b.state !== 'EXPIRED') ?? matching[0] ?? null;
}

const SWISS_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Zurich',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Day of a Puma date: a date-time in UTC counts as the day it is in Switzerland. */
function pumaDay(value: unknown): string | null {
  if (typeof value === 'string' && /T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(value.trim())) {
    const at = new Date(value.trim());
    if (!Number.isNaN(at.getTime())) return SWISS_DAY.format(at);
  }
  return toIsoDateOrNull(value);
}

/** What a booking on Puma says about itself; null where Puma does not tell. */
export function pumaBookingFacts(booking: Record<string, unknown>): {
  guestName: string | null;
  validFrom: string | null;
  validTo: string | null;
  ticketsAmount: number | null;
  state: string | null;
} {
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const persons = Number(booking.nrOfTickets);
  return {
    guestName: text(booking.guestName),
    validFrom: pumaDay(booking.validFrom),
    validTo: pumaDay(booking.validTo),
    ticketsAmount: Number.isInteger(persons) && persons > 0 ? persons : null,
    state: text(booking.state),
  };
}

/**
 * No clear answer to "create this booking": Puma may have it or not. The number
 * is unique there, so asking again is safe and gives a clear answer.
 */
export function isUnclearCreateAnswer(res: { ok: boolean; status: number; data: Record<string, unknown> } | null): boolean {
  if (!res) return true;
  if (res.ok) return Object.keys(res.data).length === 0;
  return res.status === 408 || (res.status >= 500 && Object.keys(res.data).length === 0);
}

/**
 * Ways a reservation number may be stored in our list: without zeros (now),
 * with EMMA's zeros (arrival check until December 2026).
 */
export function bookingNumberVariants(raw: string): string[] {
  const number = normalizeBernTicketBookingNumber(raw);
  return number ? [...new Set([number, `0${number}`, number.padStart(10, '0')])] : [];
}

/** Neither cancelled nor expired: the guest can use it. */
export function isWorkingTicket(t: { status: string; platformState: string | null }): boolean {
  return t.status !== 'INVALIDATED' && t.platformState !== 'CANCELLED' && t.platformState !== 'EXPIRED';
}

type TicketCover = { validFrom: string | null; validTo: string | null; ticketsAmount: number };

/**
 * An existing ticket is never changed on its own. When it does not cover the
 * stay (fewer persons, other dates), this text tells the reception to edit it.
 */
export function bernTicketGap(
  ticket: TicketCover,
  stay: { validFrom: string; validTo: string; ticketsAmount?: number },
): string | null {
  const parts: string[] = [];
  const persons = stay.ticketsAmount ?? 0;
  if (ticket.ticketsAmount < persons) parts.push(`für ${ticket.ticketsAmount} statt ${persons} Personen`);

  const from = toIsoDateOrNull(stay.validFrom);
  const to = toIsoDateOrNull(stay.validTo);
  if (from && to && ticket.validFrom && ticket.validTo && (ticket.validFrom > from || ticket.validTo < to)) {
    const day = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
    parts.push(`gültig ${day(ticket.validFrom)}–${day(ticket.validTo)} statt ${day(from)}–${day(to)}`);
  }
  return parts.length > 0 ? `BernTicket besteht schon, aber ${parts.join(' und ')} – bitte bearbeiten.` : null;
}
