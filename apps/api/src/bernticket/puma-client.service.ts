import { Injectable, Logger } from '@nestjs/common';
import { BERN_TICKET_2FA_REQUIRED, type BernTicketConnectionStatus } from '@housekeeping/shared';
import { SettingsService, type BernTicketPumaConfig } from '../settings/settings.service';
import { BtApiError } from './bernticket.types';
import { pumaFetch } from './puma-http';
import {
  PENDING_2FA_TTL_MS,
  PUMA_CLIENT_HEADERS,
  PUMA_ORIGIN_HEADERS,
  activationCodeFrom,
  bookingIdFrom,
  bookingListFrom,
  buildCreateBookingBody,
  detectsNeed2FA,
  extractCookies,
  hostIdForImport,
  hostIdFromJwt,
  hostIdFromResponse,
  importThrottleMs,
  isUnclearCreateAnswer,
  pumaApiUrl,
  pumaErrorMessage,
  toIsoDateOrNull,
  tokenFromResponse,
  workingBookingByNumber,
  type CreateTicketInput,
} from './puma-logic';

type Pending2FA = { tempToken: string; cookies: string[]; type: 'email' | 'totp'; createdAt: number };

export type PumaBookingTicket = {
  id: number | string;
  guestFirstName?: string;
  guestName?: string;
  guestBirthDate?: string;
  state?: string;
  qrCode?: string;
  nrOfTickets?: number;
};

export type PumaBooking = Record<string, unknown> & {
  id: string;
  tickets: PumaBookingTicket[];
  nrOfTickets?: number;
  ticketType?: string;
  state?: string;
};

export type PumaCreated = {
  /** Puma booking id */
  bookingId: string | undefined;
  activationCode: string | null;
  data: Record<string, unknown>;
  /** The booking was already on Puma and is kept as it is. */
  existed?: boolean;
  /** Puma id of the older booking that was cancelled for this one. */
  replacedBookingId?: string;
};

export type PumaImportRow = {
  bookingNumber: string;
  guestName: string;
  guestEmail?: string;
  validFrom: string;
  validTo: string;
  ticketsAmount: number;
  typeOfTicket?: string;
};

export type PumaImportResult = {
  created: Array<{
    bookingNumber: string;
    externalId: string;
    activationCode: string | null;
    data: Record<string, unknown>;
    /** The booking was already on Puma and is taken over as it is. */
    existed?: boolean;
  }>;
  errors: Array<{ bookingNumber: string; error: string }>;
};

const CONFIG_TTL_MS = 30_000;
/** At most this many pages of Puma's booking list. */
const LIST_MAX_PAGES = 25;
const NOT_CONFIGURED = 'BernTicket ist nicht eingerichtet (Admin → BernTicket: Puma-Zugang fehlt).';
const CONNECTION_FAILED = 'Verbindung zur Bern-Ticket-Plattform fehlgeschlagen.';

function twoFactorError(message = '2FA-Code erforderlich. Bitte den Code eingeben.'): BtApiError {
  return new BtApiError(message, 428, BERN_TICKET_2FA_REQUIRED);
}

function proxyError(message: string): BtApiError {
  return new BtApiError(message, 502, 'PROXY_ERROR');
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  const data = (await res.json().catch(() => ({}))) as unknown;
  return data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
}

/** Puma refuses the number as taken, but its search does not show the booking. */
function alreadyThereMessage(bookingNumber: string, problem: string): string {
  return `Für ${bookingNumber} gibt es auf Puma schon ein BernTicket, die Suche dort findet es aber nicht (${problem}).`;
}

function messageOf(data: Record<string, unknown>, fallback: string): string {
  const m = data.message;
  if (Array.isArray(m)) return m.map(String).join(', ');
  return typeof m === 'string' && m ? m : fallback;
}

/**
 * Session with Puma (api.bern.com) and its API, taken over from the former
 * bernticket.com gateway (bernTicketProxy.ts). One technical Puma account for
 * the whole hotel. When Puma asks for a 2FA code, the request fails with
 * BERN_TICKET_2FA_REQUIRED and any signed-in user can enter the code
 * (completeLoginWith2FA).
 *
 * With a host API token, create / update / details / import / cancel use the
 * token and never log in; adding tickets and PDFs always need the login session.
 *
 * Difference to the gateway: the login session is stored encrypted in
 * HotelSettings, so a deploy or restart does not ask for a new 2FA code, and
 * parallel requests share one login instead of each sending a 2FA mail.
 */
@Injectable()
export class PumaClientService {
  private readonly log = new Logger('BernTicket');

  private config: BernTicketPumaConfig | null = null;
  private configLoadedAt = 0;

  private cachedToken: string | null = null;
  private tokenExpiry = 0;
  private cachedHostId: string | null = null;
  private cachedCookies: string[] = [];
  private pending2FA: Pending2FA | null = null;
  private sessionLoaded = false;
  private loginInFlight: Promise<string> | null = null;
  /** Pause between two pages of the booking list. */
  listPauseMs = 500;

  constructor(private readonly settings: SettingsService) {}

  // ------------------------------------------------------------------ config

  private async cfg(): Promise<BernTicketPumaConfig> {
    if (!this.config || Date.now() - this.configLoadedAt > CONFIG_TTL_MS) {
      this.config = await this.settings.getBernTicketPumaConfig();
      this.configLoadedAt = Date.now();
    }
    if (!this.sessionLoaded) {
      this.sessionLoaded = true;
      const stored = await this.settings.getBernTicketPumaSession().catch(() => null);
      if (stored && stored.expiresAt > Date.now() && !this.cachedToken) {
        this.cachedToken = stored.token;
        this.tokenExpiry = stored.expiresAt;
        this.cachedCookies = stored.cookies;
        if (stored.hostId) this.cachedHostId = stored.hostId;
        this.log.log('Puma-Sitzung aus der Datenbank übernommen.');
      }
    }
    return this.config;
  }

  /** After Admin → BernTicket changed the Puma access: forget config and session. */
  async resetAfterConfigChange(): Promise<void> {
    this.config = null;
    this.cachedToken = null;
    this.tokenExpiry = 0;
    this.cachedCookies = [];
    this.cachedHostId = null;
    this.pending2FA = null;
    await this.persistSession();
  }

  private async persistSession(): Promise<void> {
    const session =
      this.cachedToken && this.tokenExpiry > Date.now()
        ? {
            token: this.cachedToken,
            expiresAt: this.tokenExpiry,
            cookies: this.cachedCookies,
            hostId: this.cachedHostId,
          }
        : null;
    await this.settings.saveBernTicketPumaSession(session).catch((e: Error) => {
      this.log.warn(`Puma-Sitzung nicht gespeichert: ${e.message}`);
    });
  }

  private async dropSession(): Promise<void> {
    this.cachedToken = null;
    this.tokenExpiry = 0;
    await this.persistSession();
  }

  // ------------------------------------------------------------------- state

  /** Is a 2FA code awaited? (Never with an API token, as in the gateway.) */
  async is2FARequired(): Promise<boolean> {
    const c = await this.cfg();
    if (c.apiToken) return false;
    return this.hasPending2FA();
  }

  private hasPending2FA(): boolean {
    if (!this.pending2FA) return false;
    if (Date.now() - this.pending2FA.createdAt > PENDING_2FA_TTL_MS) {
      this.log.warn('Veraltete 2FA-Session verworfen (TTL überschritten).');
      this.pending2FA = null;
      return false;
    }
    return true;
  }

  hasValidToken(): boolean {
    return !!this.cachedToken && Date.now() < this.tokenExpiry;
  }

  async status(): Promise<Omit<BernTicketConnectionStatus, 'lastSync'>> {
    const c = await this.cfg();
    const valid = this.hasValidToken();
    return {
      configured: !!(c.baseUrl && ((c.username && c.password) || c.apiToken)),
      baseUrl: c.baseUrl,
      username: c.username || null,
      apiTokenSet: !!c.apiToken,
      mode: c.apiToken ? 'API_TOKEN' : 'LOGIN',
      hostId: this.resolvedHostId(c) || null,
      tokenValid: valid,
      tokenExpiresInSeconds: valid ? Math.round((this.tokenExpiry - Date.now()) / 1000) : 0,
      pending2FA: this.hasPending2FA(),
      pending2FAType: this.pending2FA?.type ?? null,
      cycleTls: c.useCycleTls,
    };
  }

  private resolvedHostId(c: BernTicketPumaConfig): string {
    if (c.hostId) return c.hostId;
    if (this.cachedHostId) return this.cachedHostId;
    const candidate = this.cachedToken || c.apiToken || '';
    if (candidate) {
      const fromJwt = hostIdFromJwt(candidate);
      if (fromJwt) {
        this.cachedHostId = fromJwt;
        return fromJwt;
      }
    }
    return '';
  }

  // ------------------------------------------------------------------- HTTP

  private async fetch(path: string, init: RequestInit): Promise<Response | null> {
    const c = await this.cfg();
    return pumaFetch(pumaApiUrl(c.baseUrl, path), init, c.useCycleTls).catch((e: Error) => {
      this.log.warn(`Puma ${init.method ?? 'GET'} ${path}: ${e.message}`);
      return null;
    });
  }

  /** Bearer + session cookies + browser-like headers. */
  private authHeaders(token: string, extra?: Record<string, string>): Record<string, string> {
    const h: Record<string, string> = { ...PUMA_CLIENT_HEADERS, ...extra };
    if (token) h.Authorization = `Bearer ${token}`;
    if (this.cachedCookies.length > 0) h.Cookie = this.cachedCookies.join('; ');
    return { ...h, ...PUMA_ORIGIN_HEADERS };
  }

  /** Headers for the host API token (no session cookies). */
  private apiTokenHeaders(token: string, extra?: Record<string, string>): Record<string, string> {
    return { ...PUMA_CLIENT_HEADERS, ...extra, Authorization: `Bearer ${token}`, ...PUMA_ORIGIN_HEADERS };
  }

  // ------------------------------------------------------------------ login

  /** POST /api/v1/auth/login */
  private async doLogin(
    c: BernTicketPumaConfig,
    twoFactorCode?: string,
  ): Promise<{ accessToken: string; ttl?: number; hostId?: string }> {
    if (!c.baseUrl || !c.username || !c.password) {
      throw new BtApiError(NOT_CONFIGURED, 503, 'NOT_CONFIGURED');
    }
    const res = await this.fetch('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...PUMA_CLIENT_HEADERS },
      body: JSON.stringify({
        username: c.username,
        password: c.password,
        ...(twoFactorCode ? { twoFactorAuthenticationCode: twoFactorCode } : {}),
      }),
    });
    if (!res) throw proxyError(CONNECTION_FAILED);

    const cookies = extractCookies(res);
    const data = await readJson(res);
    this.log.log(`Puma-Login HTTP ${res.status}`);

    if (detectsNeed2FA(data, res.status)) {
      const type = data.isEmailAuthenticationEnabled === true ? 'email' : 'totp';
      this.pending2FA = { tempToken: tokenFromResponse(data) ?? '', cookies, type, createdAt: Date.now() };
      this.log.log(`2FA erforderlich (${type}).`);
      throw twoFactorError();
    }

    if (!res.ok) {
      throw proxyError(messageOf(data, `Login bei Bern-Ticket fehlgeschlagen (HTTP ${res.status}).`));
    }

    const token = tokenFromResponse(data);

    // 2FA switched on but no code sent: Puma may still accept the token. Only
    // ask for a code when the token is not usable yet.
    const isEmail2FA = data.isEmailAuthenticationEnabled === true;
    const isTotp2FA = data.isTwoFactorAuthenticationEnabled === true;
    if ((isEmail2FA || isTotp2FA) && !twoFactorCode) {
      let usable = false;
      if (token) {
        const probe = await this.fetch('/auth/user', { method: 'GET', headers: this.authHeaders(token) });
        usable = !!probe?.ok;
        this.log.log(`2FA-Probe /auth/user HTTP ${probe?.status ?? '–'} → Token nutzbar: ${usable}`);
      }
      if (!usable) {
        const type = isEmail2FA ? 'email' : 'totp';
        this.pending2FA = { tempToken: token ?? '', cookies, type, createdAt: Date.now() };
        throw twoFactorError(
          isEmail2FA
            ? 'E-Mail-2FA-Code erforderlich. Bitte den per E-Mail erhaltenen Code eingeben.'
            : '2FA-Code erforderlich. Bitte den Code aus der Authenticator-App eingeben.',
        );
      }
    }

    if (!token) throw proxyError('Bern-Ticket hat keinen gültigen Token zurückgegeben.');

    const hostId = hostIdFromResponse(data) ?? hostIdFromJwt(token);
    if (hostId) this.cachedHostId = hostId;
    if (!hostId && !c.hostId && !this.cachedHostId) {
      this.log.warn('hostId nicht gefunden – ggf. unter Admin → BernTicket eintragen.');
    }
    this.cachedCookies = cookies;
    this.pending2FA = null;
    return {
      accessToken: token,
      ttl: typeof data.ttl === 'number' ? data.ttl : undefined,
      hostId: hostId ?? this.cachedHostId ?? undefined,
    };
  }

  /** Log in and keep the session (one login at a time). */
  private async loginAndStore(c: BernTicketPumaConfig): Promise<string> {
    if (!this.loginInFlight) {
      this.loginInFlight = (async () => {
        const result = await this.doLogin(c);
        this.cachedToken = result.accessToken;
        const ttlSeconds = typeof result.ttl === 'number' ? result.ttl : 3600;
        this.tokenExpiry = Date.now() + ttlSeconds * 1000 - 60_000;
        if (result.hostId) this.cachedHostId = result.hostId;
        if (!this.resolvedHostId(c)) this.findHostIdInBackground(result.accessToken);
        await this.persistSession();
        return result.accessToken;
      })().finally(() => {
        this.loginInFlight = null;
      });
    }
    return this.loginInFlight;
  }

  /** Profile endpoints, in parallel with a 3 s timeout, to find the hostId. */
  private findHostIdInBackground(token: string): void {
    const endpoints = ['/auth/user', '/users/me', '/auth/me'];
    void Promise.allSettled(
      endpoints.map(async (ep) => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        try {
          const res = await this.fetch(ep, {
            method: 'GET',
            headers: this.authHeaders(token),
            signal: controller.signal,
          });
          if (!res?.ok) return null;
          return hostIdFromResponse(await readJson(res));
        } finally {
          clearTimeout(timeout);
        }
      }),
    ).then((results) => {
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value) {
          this.cachedHostId = r.value;
          this.log.log(`hostId aus Profil gefunden: ${r.value}`);
          void this.persistSession();
          return;
        }
      }
      this.log.warn('hostId auch über Profil-Endpoints nicht gefunden.');
    });
  }

  /**
   * Confirm a 2FA code.
   * E-mail 2FA: POST /api/v1/auth/2fa-email/authenticate
   * TOTP 2FA:   POST /api/v1/auth/2fa/authenticate
   */
  async completeLoginWith2FA(code: string): Promise<void> {
    const c = await this.cfg();
    const pending = this.hasPending2FA() ? this.pending2FA! : null;
    if (!pending) {
      throw new BtApiError('Kein ausstehender 2FA-Login. Bitte Aktion erneut ausführen.', 400, 'NO_PENDING_2FA');
    }
    const endpoint = pending.type === 'email' ? '/auth/2fa-email/authenticate' : '/auth/2fa/authenticate';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...PUMA_CLIENT_HEADERS,
      ...PUMA_ORIGIN_HEADERS,
    };
    if (pending.tempToken) headers.Authorization = `Bearer ${pending.tempToken}`;
    if (pending.cookies.length > 0) headers.Cookie = pending.cookies.join('; ');

    const res = await this.fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ twoFactorAuthenticationCode: code }),
    });
    if (!res) throw proxyError(CONNECTION_FAILED);
    const data = await readJson(res);
    this.log.log(`2FA-Bestätigung (${pending.type}) HTTP ${res.status}`);
    if (!res.ok) {
      throw new BtApiError(messageOf(data, '2FA-Code ungültig oder abgelaufen.'), 400, 'INVALID_2FA_CODE');
    }

    const newCookies = extractCookies(res);
    this.cachedCookies = newCookies.length > 0 ? [...pending.cookies, ...newCookies] : pending.cookies;

    const newToken = tokenFromResponse(data);
    if (newToken) this.cachedToken = newToken;
    else if (pending.tempToken) this.cachedToken = pending.tempToken;
    this.tokenExpiry = Date.now() + 3600 * 1000 - 60_000;

    const hostId = hostIdFromResponse(data) ?? (this.cachedToken ? hostIdFromJwt(this.cachedToken) : null);
    if (hostId) this.cachedHostId = hostId;
    if (!this.resolvedHostId(c) && this.cachedToken) this.findHostIdInBackground(this.cachedToken);

    this.pending2FA = null;
    await this.persistSession();
  }

  /**
   * Token for API calls: the running session, else the API token, else a new
   * login. Never starts a second login while a 2FA code is awaited (each login
   * sends a new e-mail code).
   */
  async getAccessToken(opts: { allowLogin?: boolean } = {}): Promise<string> {
    const c = await this.cfg();
    if (this.hasValidToken()) return this.cachedToken!;
    if (c.apiToken) return c.apiToken;
    if (opts.allowLogin === false) {
      throw new BtApiError('Keine gültige Puma-Sitzung (kein Login im Hintergrund).', 503, 'NO_SESSION');
    }
    if (this.hasPending2FA()) {
      throw twoFactorError('2FA-Code erforderlich. Bereits angefordert – bitte vorhandenen Code eingeben.');
    }
    return this.loginAndStore(c);
  }

  /** Login session only (adding tickets and PDFs do not work with the API token). */
  private async getSessionToken(): Promise<string> {
    const c = await this.cfg();
    if (this.hasValidToken()) return this.cachedToken!;
    if (this.hasPending2FA()) throw twoFactorError();
    return this.loginAndStore(c);
  }

  /** Puma rejected the token with a 2FA hint: log in again, which asks for the code. */
  private async reloginFor2FA(): Promise<never> {
    await this.dropSession();
    try {
      await this.getAccessToken();
    } catch {
      /* the login itself raised the 2FA request */
    }
    throw twoFactorError();
  }

  /** Is Puma configured at all? (Background jobs skip quietly when not.) */
  async isConfigured(): Promise<boolean> {
    const c = await this.cfg();
    return !!(c.baseUrl && ((c.username && c.password) || c.apiToken));
  }

  /** For the status sync: never logs in by itself (each login can send a 2FA mail). */
  async canRunWithoutLogin(): Promise<{ ok: boolean; reason?: string }> {
    const c = await this.cfg();
    if (c.apiToken) return { ok: true };
    if (this.hasPending2FA()) return { ok: false, reason: 'offene 2FA-Session (warte auf Benutzer-Eingabe)' };
    if (!this.hasValidToken()) return { ok: false, reason: 'kein gültiger Bern-Token (kein Auto-Login im Hintergrund)' };
    return { ok: true };
  }

  // ---------------------------------------------------------------- bookings

  /**
   * The working booking Puma has under exactly this number.
   * GET /api/v1/bernticket/booking filters by `bookingNumber`. The former
   * gateway sent `search`, which Puma does not document: it stays as a second try.
   * With `from` (first day of the stay) the list from that day on is the last try.
   * `problem` says why nothing was found, `asked` whether Puma answered at all.
   */
  private async findBookingByNumber(
    token: string,
    useApiToken: boolean,
    bookingNumber: string,
    from?: string,
  ): Promise<{ booking: Record<string, unknown> | null; asked: boolean; problem: string }> {
    const headers = useApiToken ? this.apiTokenHeaders(token) : this.authHeaders(token);
    const problems: string[] = [];
    let asked = false;
    for (const param of ['bookingNumber', 'search']) {
      const res = await this.fetch(`/bernticket/booking?${param}=${encodeURIComponent(bookingNumber)}`, {
        method: 'GET',
        headers,
      });
      if (!res?.ok) {
        problems.push(`${param}: ${res ? `HTTP ${res.status}` : 'keine Antwort'}`);
        continue;
      }
      asked = true;
      const list = bookingListFrom(await res.json().catch(() => null));
      const booking = workingBookingByNumber(list, bookingNumber);
      if (booking) return { booking: await this.withActivationCode(booking), asked, problem: '' };
      problems.push(`${param}: ${list.length} Buchungen, keine passt`);
    }
    if (from) {
      const list = await this.listBookings(from, (all) => !!workingBookingByNumber(all, bookingNumber));
      const booking = workingBookingByNumber(list, bookingNumber);
      if (booking) return { booking: await this.withActivationCode(booking), asked: true, problem: '' };
      problems.push(`Liste ab ${from}: ${list.length} Buchungen, keine passt`);
    }
    return { booking: null, asked, problem: problems.join(', ') };
  }

  /**
   * Puma's bookings from this day on, as far as it lists them; only reads. Its
   * paging is not documented: `page` is followed as long as new bookings come.
   * `enough` ends it early.
   */
  async listBookings(
    from: string,
    enough: (all: Array<Record<string, unknown>>) => boolean = () => false,
  ): Promise<Array<Record<string, unknown>>> {
    const c = await this.cfg();
    if (!c.baseUrl) throw new BtApiError(NOT_CONFIGURED, 503, 'NOT_CONFIGURED');
    const token = c.apiToken || (await this.getAccessToken({ allowLogin: false }));
    const headers = c.apiToken ? this.apiTokenHeaders(token) : this.authHeaders(token);
    const byId = new Map<string, Record<string, unknown>>();
    let nothingNew = 0;
    for (let page = 0; page < LIST_MAX_PAGES && nothingNew < 2; page++) {
      if (page > 0) await new Promise((r) => setTimeout(r, this.listPauseMs));
      const query = `from=${encodeURIComponent(from)}${page > 0 ? `&page=${page}` : ''}`;
      const res = await this.fetch(`/bernticket/booking?${query}`, { method: 'GET', headers });
      if (!res?.ok) {
        this.log.warn(`Buchungsliste ab ${from}, Seite ${page}: ${res ? `HTTP ${res.status}` : 'keine Antwort'}.`);
        break;
      }
      const before = byId.size;
      for (const b of bookingListFrom(await res.json().catch(() => null))) {
        if (b.id != null) byId.set(String(b.id), b);
      }
      // The first page may be number 0 or 1: one repeated page does not end it.
      nothingNew = byId.size === before ? nothingNew + 1 : 0;
      if (enough([...byId.values()])) break;
    }
    return [...byId.values()];
  }

  /** The booking list may leave out the activation code: then take it from the details. */
  async withActivationCode(booking: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (activationCodeFrom(booking)) return booking;
    const details = await this.getBooking(String(booking.id), { background: true }).catch(() => null);
    return details ? { ...booking, ...details } : booking;
  }

  /**
   * For the repair of our list: the working booking under this number, null when
   * Puma has none. Changes nothing on Puma and never logs in. Throws when Puma
   * gave no answer.
   */
  async lookupBooking(bookingNumber: string): Promise<Record<string, unknown> | null> {
    const c = await this.cfg();
    if (!c.baseUrl) throw new BtApiError(NOT_CONFIGURED, 503, 'NOT_CONFIGURED');
    const token = c.apiToken || (await this.getAccessToken({ allowLogin: false }));
    const found = await this.findBookingByNumber(token, !!c.apiToken, bookingNumber);
    if (!found.booking && !found.asked) throw proxyError(`Buchungssuche auf Puma fehlgeschlagen (${found.problem}).`);
    return found.booking;
  }

  /**
   * POST /api/v1/bernticket/booking. When the answer got lost, Puma may already
   * have the booking: asked once more, it either creates it or says so.
   */
  private async postBooking(
    body: unknown,
    headers: Record<string, string>,
  ): Promise<{ ok: boolean; status: number; data: Record<string, unknown>; text: string } | null> {
    const send = async () => {
      const res = await this.fetch('/bernticket/booking', { method: 'POST', headers, body: JSON.stringify(body) });
      if (!res) return null;
      const text = await res.text().catch(() => '');
      let data: Record<string, unknown> = {};
      try {
        const parsed = JSON.parse(text) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed as Record<string, unknown>;
      } catch {
        /* not JSON */
      }
      return { ok: res.ok, status: res.status, data, text };
    };
    const first = await send();
    if (!isUnclearCreateAnswer(first)) return first;
    this.log.warn(`Buchung erstellen: unklare Antwort (${first ? `HTTP ${first.status}` : 'keine'}), frage nochmals.`);
    const second = (await send()) ?? first;
    // "OK" without a booking is no ticket: better an error than an entry without a code.
    return second?.ok && isUnclearCreateAnswer(second) ? { ...second, ok: false } : second;
  }

  /**
   * POST /api/v1/bernticket/booking. If the booking number already exists:
   * `replace` (someone asks for a new ticket) cancels the existing booking and
   * creates it once more, `keep` (arrival check) returns the existing one, so
   * the code the guest may already have stays valid.
   */
  async createBooking(
    input: CreateTicketInput,
    opts: { onExisting?: 'replace' | 'keep' } = {},
  ): Promise<PumaCreated> {
    const c = await this.cfg();
    if (!c.baseUrl) throw new BtApiError(NOT_CONFIGURED, 503, 'NOT_CONFIGURED');
    const useApiToken = !!c.apiToken;
    const token = useApiToken ? c.apiToken : await this.getAccessToken();
    const body = buildCreateBookingBody(input, this.resolvedHostId(c));
    if (!body.hostId) this.log.warn('hostId nicht verfügbar – sende Buchung ohne hostId.');
    const headers = useApiToken
      ? this.apiTokenHeaders(token, { 'Content-Type': 'application/json' })
      : this.authHeaders(token, { 'Content-Type': 'application/json' });

    const res = await this.postBooking(body, headers);
    if (!res) throw proxyError(CONNECTION_FAILED);
    const { data } = res;
    this.log.log(`Buchung erstellen (${useApiToken ? 'API-Token' : 'Login'}) HTTP ${res.status}`);

    if (res.ok) return this.created(data);

    const message = messageOf(data, `Bern-Ticket-Fehler (HTTP ${res.status}).`);
    if (message.includes('BOOKING_ALREADY_EXISTS')) {
      const { booking: existing, problem } = await this.findBookingByNumber(
        token,
        useApiToken,
        body.bookingNumber,
        body.validFrom,
      );
      if (!existing) throw proxyError(alreadyThereMessage(body.bookingNumber, problem));
      const existingId = String(existing.id);
      if (opts.onExisting === 'keep') {
        this.log.log(`BOOKING_ALREADY_EXISTS für ${body.bookingNumber}: bestehende Buchung ${existingId} bleibt.`);
        return { ...this.created(existing), existed: true };
      }

      this.log.warn(
        `BOOKING_ALREADY_EXISTS für ${body.bookingNumber}: annulliere Buchung ${existingId} und erstelle neu.`,
      );
      const cancelRes = await this.fetch(`/bernticket/booking/${encodeURIComponent(existingId)}/cancel`, {
        method: 'POST',
        headers,
      });
      if (!cancelRes) throw proxyError('Verbindung zur Bern-Ticket-Plattform fehlgeschlagen (Annullierung).');
      const cancelData = await readJson(cancelRes);
      if (!cancelRes.ok) {
        throw proxyError(messageOf(cancelData, `Annullierung fehlgeschlagen (HTTP ${cancelRes.status}).`));
      }

      const retry = await this.postBooking(body, headers);
      if (!retry) throw proxyError('Verbindung zur Bern-Ticket-Plattform fehlgeschlagen (Retry).');
      if (!retry.ok) {
        const retryMessage = messageOf(retry.data, `Erneutes Erstellen fehlgeschlagen (HTTP ${retry.status}).`);
        // The new booking was made, only its answer got lost.
        const made = retryMessage.includes('BOOKING_ALREADY_EXISTS')
          ? (await this.findBookingByNumber(token, useApiToken, body.bookingNumber, body.validFrom)).booking
          : null;
        if (!made || String(made.id) === existingId) throw proxyError(retryMessage);
        return { ...this.created(made), replacedBookingId: existingId };
      }
      return { ...this.created(retry.data), replacedBookingId: existingId };
    }

    if (detectsNeed2FA(data, res.status)) return this.reloginFor2FA();
    throw proxyError(message);
  }

  private created(data: Record<string, unknown>): PumaCreated {
    return { bookingId: bookingIdFrom(data), activationCode: activationCodeFrom(data), data };
  }

  /** PUT /api/v1/bernticket/booking/:bookingId */
  async updateBooking(
    bookingId: string,
    payload: {
      bookingNumber?: string;
      guestName?: string;
      validFrom?: string;
      validTo?: string;
      ticketType?: string;
      nrOfTickets?: number;
    },
  ): Promise<Record<string, unknown>> {
    const c = await this.cfg();
    if (!c.baseUrl) throw new BtApiError(NOT_CONFIGURED, 503, 'NOT_CONFIGURED');
    const token = await this.getAccessToken();
    const hostId = this.cachedHostId || c.hostId;
    const body: Record<string, unknown> = { ...payload };
    if (hostId) body.hostId = hostId;
    if (payload.ticketType) body.ticketType = [payload.ticketType];

    const res = await this.fetch(`/bernticket/booking/${encodeURIComponent(bookingId)}`, {
      method: 'PUT',
      headers: this.authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    });
    if (!res) throw proxyError(CONNECTION_FAILED);
    const data = await readJson(res);
    this.log.log(`Buchung bearbeiten HTTP ${res.status}`);
    if (!res.ok) {
      if (detectsNeed2FA(data, res.status)) return this.reloginFor2FA();
      throw proxyError(messageOf(data, `Bearbeiten fehlgeschlagen (HTTP ${res.status}).`));
    }
    return data;
  }

  /**
   * GET /api/v1/bernticket/booking/:bookingId (incl. tickets).
   * `background`: for the status sync, never log in (a login can send a 2FA mail).
   */
  async getBooking(bookingId: string, opts: { background?: boolean } = {}): Promise<PumaBooking> {
    const c = await this.cfg();
    if (!c.baseUrl) throw new BtApiError(NOT_CONFIGURED, 503, 'NOT_CONFIGURED');
    const token = await this.getAccessToken({ allowLogin: !opts.background });
    const res = await this.fetch(`/bernticket/booking/${encodeURIComponent(bookingId)}`, {
      method: 'GET',
      headers: this.authHeaders(token),
    });
    if (!res) throw proxyError(CONNECTION_FAILED);
    const data = await readJson(res);
    if (!res.ok) {
      if (detectsNeed2FA(data, res.status)) {
        if (opts.background) {
          await this.dropSession();
          throw twoFactorError();
        }
        return this.reloginFor2FA();
      }
      throw proxyError(messageOf(data, `Buchungsdetails abrufen fehlgeschlagen (HTTP ${res.status}).`));
    }
    const tickets = Array.isArray(data.tickets) ? (data.tickets as PumaBookingTicket[]) : [];
    return { ...data, id: String(data.id ?? bookingId), tickets };
  }

  /** POST /api/v1/bernticket/booking/:bookingId/ticket (login session only). */
  async addTicket(
    bookingId: string,
    guest: { guestFirstName: string; guestName: string; guestBirthDate: string },
  ): Promise<string> {
    const c = await this.cfg();
    if (!c.baseUrl) throw new BtApiError(NOT_CONFIGURED, 503, 'NOT_CONFIGURED');
    const token = await this.getSessionToken();
    const res = await this.fetch(`/bernticket/booking/${encodeURIComponent(bookingId)}/ticket`, {
      method: 'POST',
      headers: this.authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(guest),
    });
    if (!res) throw proxyError(CONNECTION_FAILED);
    const data = await readJson(res);
    this.log.log(`Ticket hinzufügen HTTP ${res.status}`);
    if (!res.ok) {
      if (detectsNeed2FA(data, res.status)) return this.reloginFor2FA();
      throw proxyError(messageOf(data, `Ticket hinzufügen fehlgeschlagen (HTTP ${res.status}).`));
    }
    if (data.id == null) throw proxyError('Kein Ticket-ID in der Response erhalten.');
    return String(data.id);
  }

  /** POST /api/v1/bernticket/booking/:bookingId/ticket/:ticketId/pdf (login session only). */
  async downloadTicketPdf(bookingId: string, ticketId: string): Promise<{ pdf: Buffer; contentType: string }> {
    const c = await this.cfg();
    if (!c.baseUrl) throw new BtApiError(NOT_CONFIGURED, 503, 'NOT_CONFIGURED');
    const token = await this.getSessionToken();
    const res = await this.fetch(
      `/bernticket/booking/${encodeURIComponent(bookingId)}/ticket/${encodeURIComponent(ticketId)}/pdf`,
      { method: 'POST', headers: this.authHeaders(token) },
    );
    if (!res) throw proxyError(CONNECTION_FAILED);
    this.log.log(`PDF-Download HTTP ${res.status}`);
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(text) as Record<string, unknown>;
      } catch {
        /* not JSON */
      }
      if (detectsNeed2FA(data, res.status)) return this.reloginFor2FA();
      throw proxyError(messageOf(data, `PDF-Download fehlgeschlagen (HTTP ${res.status}).`));
    }
    return {
      pdf: Buffer.from(await res.arrayBuffer()),
      contentType: res.headers.get('content-type') ?? 'application/pdf',
    };
  }

  /** POST /api/v1/bernticket/booking/:id/cancel */
  async cancelBooking(bookingId: string): Promise<void> {
    const c = await this.cfg();
    if (!c.baseUrl) throw new BtApiError(NOT_CONFIGURED, 503, 'NOT_CONFIGURED');
    const token = await this.getAccessToken();
    const res = await this.fetch(`/bernticket/booking/${encodeURIComponent(bookingId)}/cancel`, {
      method: 'POST',
      headers: this.authHeaders(token, { 'Content-Type': 'application/json' }),
    });
    if (!res) throw proxyError(CONNECTION_FAILED);
    if (!res.ok) {
      const data = await readJson(res);
      throw proxyError(messageOf(data, 'Annullierung fehlgeschlagen.'));
    }
  }

  /**
   * Import: one POST /bernticket/booking per row (Puma's bulk import endpoint
   * answers HTTP 500), with a short pause between rows. A booking that already
   * exists is taken over as it is.
   */
  async importBookings(rows: PumaImportRow[]): Promise<PumaImportResult> {
    const c = await this.cfg();
    if (!c.baseUrl) {
      return { created: [], errors: [{ bookingNumber: '-', error: NOT_CONFIGURED }] };
    }
    const useApiToken = !!c.apiToken;
    const token = useApiToken ? c.apiToken : await this.getAccessToken();
    const hostId = this.resolvedHostId(c);
    const headers = useApiToken
      ? this.apiTokenHeaders(token, { 'Content-Type': 'application/json' })
      : this.authHeaders(token, { 'Content-Type': 'application/json' });
    this.log.log(`Import: ${rows.length} Zeile(n), ${useApiToken ? 'API-Token' : 'Login'}, hostId ${hostId || '–'}`);

    const result: PumaImportResult = { created: [], errors: [] };
    for (const [i, row] of rows.entries()) {
      const pause = importThrottleMs(i);
      if (pause > 0) await new Promise((r) => setTimeout(r, pause));

      const validFrom = toIsoDateOrNull(row.validFrom);
      const validTo = toIsoDateOrNull(row.validTo);
      if (!validFrom || !validTo) {
        result.errors.push({
          bookingNumber: row.bookingNumber,
          error: `Ungültiges Datum (validFrom=${JSON.stringify(row.validFrom)}, validTo=${JSON.stringify(row.validTo)})`,
        });
        continue;
      }

      const body: Record<string, unknown> = {
        bookingNumber: row.bookingNumber,
        guestName: row.guestName,
        validFrom,
        validTo,
        nrOfTickets: Math.max(1, row.ticketsAmount),
        ticketType: row.typeOfTicket || 'SINGLE',
      };
      if (hostId) body.hostId = hostIdForImport(hostId);
      if (row.guestEmail?.trim()) body.guestEmail = row.guestEmail.trim();

      try {
        const res = await this.postBooking(body, headers);
        if (!res) throw new Error('Netzwerkfehler');
        const { data, text } = res;
        if (!res.ok) {
          let msg = pumaErrorMessage(text, res.status);
          if (msg.includes('BOOKING_ALREADY_EXISTS')) {
            const { booking: existing, problem } = await this.findBookingByNumber(
              token,
              useApiToken,
              row.bookingNumber,
              validFrom,
            );
            if (!existing) {
              msg = alreadyThereMessage(row.bookingNumber, problem);
            } else {
              result.created.push({
                bookingNumber: row.bookingNumber,
                externalId: String(existing.id ?? ''),
                activationCode: activationCodeFrom(existing),
                data: existing,
                existed: true,
              });
              continue;
            }
          }
          result.errors.push({ bookingNumber: row.bookingNumber, error: msg });
          continue;
        }
        result.created.push({
          bookingNumber: row.bookingNumber,
          externalId: String(data.id ?? ''),
          activationCode: activationCodeFrom(data),
          data,
        });
      } catch (e) {
        result.errors.push({ bookingNumber: row.bookingNumber, error: (e as Error).message || 'Netzwerkfehler' });
      }
    }
    this.log.log(`Import fertig: ${result.created.length} erstellt, ${result.errors.length} Fehler`);
    return result;
  }
}
