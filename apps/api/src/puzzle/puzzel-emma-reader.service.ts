import { isNightAuditWindow } from '@housekeeping/shared';
import { Injectable, Logger } from '@nestjs/common';
import { EmmaCookieJar } from '../emma/emma-cookie-jar';
import { emmaServerRoot } from '../emma/emma-login-types';
import { EMMA_DEFAULT_HOTEL_ID, EMMA_DEFAULT_SAP_CLIENT, EMMA_ODATA_RSRVS_SRV, emmaODataStringLiteral, parseODataEntityJson, parseODataResultsJson } from '../emma/emma-odata-client';
import { EmmaService } from '../emma/emma.service';
import { SettingsService } from '../settings/settings.service';
import { safeErrorText } from './puzzel-sync-logic';

/**
 * Finds and reads reservations in EMMA for the Puzzel tickets.
 *
 * It can only read: every call is a GET, and there is one method per thing
 * that is read, no way to ask for any other address. No draft is opened, so
 * nothing is locked for colleagues. During the night audit EMMA is left alone.
 *
 * Each hotel has its own sign-in (EmmaAccess) and its own reader, which
 * refuses to read any other hotel. PuzzelEmmaReaderService is the one of the
 * home hotel (Bern): it uses the EMMA sign-in the app already has (Admin →
 * EMMA) and is switched off with it. The others: puzzel-hotel-emma.service.
 */

export type EmmaRow = Record<string, unknown>;

export interface EmmaReservationReader {
  /** Can EMMA be asked now? */
  isAvailable(now?: Date): Promise<boolean>;
  /** One reservation by its ten-digit number; null when EMMA has none. */
  reservation(hotelId: string, reservationId: string): Promise<EmmaRow | null>;
  /** The guests of one reservation: names and mail addresses only. */
  guests(hotelId: string, reservationId: string): Promise<EmmaRow[]>;
  /** Every reservation that arrives, or departs, on this one day (YYYY-MM-DD), past or to come. */
  staysOn(hotelId: string, which: StayDay, day: string): Promise<EmmaRow[]>;
  /**
   * Reservations of a main guest, over all years. "Beispiel, Mia*" and "Mia
   * Beispiel" both work. EMMA looks at about 50 guests at most, and lists
   * any reservations when it knows no such name: compare the names.
   */
  staysOfName(hotelId: string, name: string): Promise<EmmaRow[]>;
  /** What EMMA's search field finds for a booking number, or a booking code of letters and digits. */
  staysOfNumber(hotelId: string, number: string): Promise<EmmaRow[]>;
  /** The reservation an invoice belongs to; null when EMMA has no such invoice. */
  reservationOfInvoice(hotelId: string, invoiceNumber: string): Promise<string | null>;
}

export type StayDay = 'ArrivalDate' | 'DepartureDate';

/** What a session shows of its hotel just now (EmmaReader.look). */
export type HotelLook = {
  /** At least one reservation of this hotel. */
  shown: boolean;
  /** Reservations that arrive today, without cancelled and declined ones. Null when they were not counted. */
  arrivals: number | null;
  /** Hotels EMMA listed reservations of although this one was asked for. */
  others: string[];
};

const READ_TIMEOUT_MS = 15_000;
/** After a sign-in, wait this long before the next one: a wrong password must not lock the account. */
export const RENEW_PAUSE_MS = 10 * 60_000;
/** The same browser name the app signs in to EMMA with (BROWSER_UA in emma-http-auth.ts): one sign-in, one browser. */
export const EMMA_BROWSER =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const GUEST_FIELDS = ['Name', 'FirstName', 'Surname', 'Mail'].join(',');
/** What the search compares. The platform's number (Voucher) is empty in lists; only the single reservation has it. */
const LIST_FIELDS = ['ReservationId', 'ArrivalDate', 'DepartureDate', 'RoomId', 'MainGuestName', 'MainClientName', 'GroupName', 'GroupId', 'BookingFileId', 'Status'].join(',');
/** Reservations per page of a day; a full house arriving on one day is about 200, with declined web bookings. */
const DAY_PAGE = 500;
const MAX_DAY_PAGES = 4;
/** How EMMA's page "Search Reservations" names itself. Without it the search field finds no booking codes. */
const SEARCH_PAGE = { 'tms-fioriapp': 'Reservations', 'tms-filtertab': 'Overview' };
/** Rows asked for by name or number. EMMA gives fewer, unless it knows nothing and lists just anything. */
export const LOOKUP_ROWS = 100;

type ListAsk = { filter?: string; search?: string; top: number; skip?: number };

/** One day at a time: of a range ("ge … and le …") EMMA takes only the first day, without an error. */
const dayFilter = (which: StayDay, day: string): string => `${which} eq datetime'${day}T00:00:00'`;

export type EmmaSession = { jar: EmmaCookieJar; root: string; sapClient: string; savedAt: string };

/** The sign-in to the EMMA of one hotel. */
export interface EmmaAccess {
  /** The only hotel that is read with it. */
  readonly hotelId: string;
  /** Switched on and usable now? */
  isOn(): Promise<boolean>;
  session(): Promise<EmmaSession>;
  /** This session has run out: get a new one. */
  signInAgain(expired: EmmaSession): Promise<void>;
}

/** The home hotel in EMMA (Bern). */
export const homeHotelId = (): string => process.env.EMMA_HOTEL_ID?.trim() || EMMA_DEFAULT_HOTEL_ID;

const sameHotel = (a: string, b: string): boolean => a.trim().toUpperCase() === b.trim().toUpperCase();

/** The hotel a row belongs to: its own field, else the key in its address. Null when neither is there. */
export function hotelOfRow(row: EmmaRow): string | null {
  if (typeof row.HotelId === 'string' && row.HotelId.trim()) return row.HotelId.trim();
  const uri = (row.__metadata as { uri?: unknown } | undefined)?.uri;
  return (typeof uri === 'string' && /HotelId=(?:'|%27)([^'%]+)/.exec(uri)?.[1]) || null;
}

/** EMMA answers without a sign-in: 401, a redirect to the sign-in page, or that page itself. */
export function needsSignIn(status: number, contentType: string | null): boolean {
  return status === 401 || (status >= 300 && status < 400) || (status === 200 && !/json/i.test(contentType ?? ''));
}

/** Lost or declined, no show, cancelled: these guests do not arrive. */
const NOT_COMING = new Set(['04', '05', '06']);
/** A day before or after a day (YYYY-MM-DD). */
const dayPlus = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Reads the EMMA of one hotel, with the sign-in of that hotel. */
export class EmmaReader implements EmmaReservationReader {
  constructor(private readonly access: EmmaAccess) {}

  async isAvailable(now = new Date()): Promise<boolean> {
    if (process.env.EMMA_AUTO_SYNC === 'false' || isNightAuditWindow(now)) return false;
    return this.access.isOn();
  }

  async reservation(hotelId: string, reservationId: string): Promise<EmmaRow | null> {
    const body = await this.get(this.key(hotelId, reservationId), {});
    const row = body === null ? null : parseODataEntityJson(body);
    return row && this.ofThisHotel(row) ? row : null;
  }

  async guests(hotelId: string, reservationId: string): Promise<EmmaRow[]> {
    const body = await this.get(`${this.key(hotelId, reservationId)}/Guests`, { $select: GUEST_FIELDS });
    return body === null ? [] : parseODataResultsJson(body);
  }

  async staysOn(hotelId: string, which: StayDay, day: string): Promise<EmmaRow[]> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('EMMA: ungültiges Datum.');
    const filter = dayFilter(which, day);
    const rows: EmmaRow[] = [];
    for (let page = 0; page < MAX_DAY_PAGES; page++) {
      const next = await this.list(hotelId, { filter, top: DAY_PAGE, skip: page * DAY_PAGE });
      rows.push(...next);
      if (next.length < DAY_PAGE) return rows;
    }
    throw new Error('EMMA: zu viele Reservierungen an einem Tag.');
  }

  staysOfName(hotelId: string, name: string): Promise<EmmaRow[]> {
    return this.list(hotelId, { filter: `MainGuestName eq ${emmaODataStringLiteral(name)}`, top: LOOKUP_ROWS });
  }

  staysOfNumber(hotelId: string, number: string): Promise<EmmaRow[]> {
    return this.list(hotelId, { search: number, top: LOOKUP_ROWS });
  }

  async reservationOfInvoice(hotelId: string, invoiceNumber: string): Promise<string | null> {
    if (!/^[A-Z0-9]{10}$/.test(invoiceNumber)) throw new Error('EMMA: ungültige Rechnungsnummer.');
    const body = await this.get(`Invoice(InvoiceNumber=${emmaODataStringLiteral(invoiceNumber)},HotelId=${this.hotel(hotelId)})`, {});
    const row = body === null ? null : parseODataEntityJson(body);
    const id = row && this.ofThisHotel(row) ? row.ReservationId : null;
    return typeof id === 'string' && /[1-9]/.test(id) ? id.trim() : null;
  }

  /**
   * Does this session really show its hotel? EMMA answers a hotel it does not
   * know, and a sign-in that has not got all the way, with empty lists and no
   * error: then every reservation would count as "not found". A hotel has
   * guests who come or go on one of three days, so no row at all means that
   * EMMA is not showing it.
   */
  async look(today: string, count = false): Promise<HotelLook> {
    const { hotelId } = this.access;
    const days: [StayDay, string][] = [['ArrivalDate', today], ['DepartureDate', today], ['ArrivalDate', dayPlus(today, -1)], ['DepartureDate', dayPlus(today, 1)]];
    const others = new Set<string>();
    let arrivals: number | null = null;
    for (const [i, [which, day]] of days.entries()) {
      const counting = count && i === 0;
      const rows = await this.rows(hotelId, { filter: dayFilter(which, day), top: counting ? DAY_PAGE : 5 });
      for (const row of rows) if (!this.ofThisHotel(row)) others.add(hotelOfRow(row)!.trim().toUpperCase());
      const own = rows.filter((row) => row.ReservationId && this.ofThisHotel(row));
      if (counting) arrivals = new Set(own.filter((r) => !NOT_COMING.has(String(r.Status ?? ''))).map((r) => String(r.ReservationId))).size;
      if (own.length) return { shown: true, arrivals, others: [...others] };
    }
    return { shown: false, arrivals, others: [...others] };
  }

  /** The hotels EMMA lists when none is asked for: where this sign-in stands. Only their ids, nothing about a guest. */
  async hotelsListed(today: string): Promise<string[]> {
    const body = await this.get('Reservations', { $filter: dayFilter('ArrivalDate', today), $select: 'HotelId,ReservationId', $top: '5' });
    const ids = (body === null ? [] : parseODataResultsJson(body)).map((row) => hotelOfRow(row)?.trim().toUpperCase());
    return [...new Set(ids.filter((id): id is string => !!id))];
  }

  private async list(hotelId: string, ask: ListAsk): Promise<EmmaRow[]> {
    // EMMA ignores some filters without an error. The number of rows stays: staysOn counts them to turn the pages.
    return (await this.rows(hotelId, ask)).map((row) => (this.ofThisHotel(row) ? row : {}));
  }

  private async rows(hotelId: string, ask: ListAsk): Promise<EmmaRow[]> {
    const query = {
      ...(ask.search ? { search: ask.search } : {}),
      $filter: [`HotelId eq ${this.hotel(hotelId)}`, ask.filter].filter(Boolean).join(' and '),
      $select: LIST_FIELDS,
      $top: String(ask.top),
      ...(ask.skip ? { $skip: String(ask.skip) } : {}),
    };
    const body = await this.get('Reservations', query, ask.search ? SEARCH_PAGE : {});
    return body === null ? [] : parseODataResultsJson(body);
  }

  private key(hotelId: string, reservationId: string): string {
    if (!/^\d{10}$/.test(reservationId)) throw new Error('EMMA: ungültige Reservierungsnummer.');
    return `Reservations(HotelId=${this.hotel(hotelId)},ReservationId=${emmaODataStringLiteral(reservationId)})`;
  }

  /** The hotel for the address. With this sign-in only its own hotel is asked for. */
  private hotel(hotelId: string): string {
    if (!sameHotel(hotelId, this.access.hotelId)) throw new Error('EMMA: Diese Anmeldung gehört zu einem anderen Hotel.');
    return emmaODataStringLiteral(hotelId);
  }

  private ofThisHotel(row: EmmaRow): boolean {
    const hotel = hotelOfRow(row);
    return !hotel || sameHotel(hotel, this.access.hotelId);
  }

  /** Null when EMMA does not know it (404). */
  private async get(path: string, query: Record<string, string>, page: Record<string, string> = {}): Promise<string | null> {
    const session = await this.access.session();
    let answer = await this.send(session, path, query, page);
    if (needsSignIn(answer.status, answer.type)) {
      await this.access.signInAgain(session);
      answer = await this.send(await this.access.session(), path, query, page);
      if (needsSignIn(answer.status, answer.type)) throw new Error('EMMA: Anmeldung abgelaufen.');
    }
    if (answer.status === 404) return null;
    // Without EMMA's text: it may name a guest.
    if (answer.status !== 200) throw new Error(`EMMA antwortet mit HTTP ${answer.status}.`);
    return answer.body;
  }

  private async send(s: EmmaSession, path: string, query: Record<string, string>, page: Record<string, string>): Promise<{ status: number; type: string | null; body: string }> {
    const url = new URL(`${s.root}/sap/opu/odata/sap/${EMMA_ODATA_RSRVS_SRV}/${path}`);
    url.search = [['sap-client', s.sapClient], ...Object.entries(query)].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
      headers: {
        Accept: 'application/json',
        'User-Agent': EMMA_BROWSER,
        'X-Requested-With': 'XMLHttpRequest',
        DataServiceVersion: '2.0',
        MaxDataServiceVersion: '2.0',
        ...page,
        Cookie: s.jar.headerFor(url),
      },
    });
    return { status: res.status, type: res.headers.get('content-type'), body: await res.text() };
  }
}

/** The sign-in of the home hotel: the one the whole app uses. */
class HomeEmmaAccess implements EmmaAccess {
  readonly hotelId = homeHotelId();
  private readonly log = new Logger(PuzzelEmmaReaderService.name);
  private renewing: Promise<void> | null = null;
  private renewedAt = 0;

  constructor(
    private readonly settings: SettingsService,
    private readonly emma: EmmaService,
  ) {}

  async isOn(): Promise<boolean> {
    if (!(await this.settings.isEmmaIntegrationEnabled())) return false;
    return !!(await this.settings.getEmmaHttpSession())?.cookies?.length;
  }

  async session(): Promise<EmmaSession> {
    const [stored, login] = await Promise.all([this.settings.getEmmaHttpSession(), this.settings.getEmmaLoginSecrets()]);
    if (!stored?.cookies?.length) throw new Error('EMMA: keine Anmeldung gespeichert.');
    return {
      jar: EmmaCookieJar.fromJSON(stored.cookies),
      root: emmaServerRoot({ baseUrl: login?.baseUrl }),
      sapClient: login?.sapClient?.trim() || process.env.EMMA_SAP_CLIENT?.trim() || EMMA_DEFAULT_SAP_CLIENT,
      savedAt: stored.savedAt,
    };
  }

  /** Once for all who wait, and not again and again. */
  signInAgain(): Promise<void> {
    if (this.renewing) return this.renewing;
    if (Date.now() - this.renewedAt < RENEW_PAUSE_MS) return Promise.reject(new Error('EMMA: Anmeldung abgelaufen.'));
    this.renewedAt = Date.now();
    this.renewing = this.emma
      .refreshHttpSession()
      .then(() => undefined)
      .catch((e: unknown) => {
        this.log.warn(`[Puzzel] EMMA-Anmeldung nicht erneuert: ${safeErrorText(e)}`);
        throw new Error('EMMA: Anmeldung abgelaufen.');
      })
      .finally(() => {
        this.renewing = null;
      });
    return this.renewing;
  }
}

/** The reader of the home hotel. */
@Injectable()
export class PuzzelEmmaReaderService extends EmmaReader {
  constructor(settings: SettingsService, emma: EmmaService) {
    super(new HomeEmmaAccess(settings, emma));
  }
}
