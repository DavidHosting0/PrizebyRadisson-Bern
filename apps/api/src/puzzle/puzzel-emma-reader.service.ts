import { isNightAuditWindow } from '@housekeeping/shared';
import { Injectable, Logger } from '@nestjs/common';
import { EmmaCookieJar } from '../emma/emma-cookie-jar';
import { emmaServerRoot } from '../emma/emma-login-types';
import { EMMA_DEFAULT_SAP_CLIENT, EMMA_ODATA_RSRVS_SRV, emmaODataStringLiteral, parseODataEntityJson, parseODataResultsJson } from '../emma/emma-odata-client';
import { EmmaService } from '../emma/emma.service';
import { SettingsService } from '../settings/settings.service';
import { safeErrorText } from './puzzel-sync-logic';

/**
 * Finds and reads reservations in EMMA for the Puzzel tickets.
 *
 * It can only read: every call is a GET, and there is one method per thing
 * that is read, no way to ask for any other address. No draft is opened, so
 * nothing is locked for colleagues. It uses the EMMA sign-in the app already
 * has (Admin → EMMA) and is switched off with it. During the night audit EMMA
 * is left alone.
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
  /** What EMMA's search field finds for a platform's booking number. */
  staysOfNumber(hotelId: string, number: string): Promise<EmmaRow[]>;
  /** The reservation an invoice belongs to; null when EMMA has no such invoice. */
  reservationOfInvoice(hotelId: string, invoiceNumber: string): Promise<string | null>;
}

export type StayDay = 'ArrivalDate' | 'DepartureDate';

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
/** Rows asked for by name or number. EMMA gives fewer, unless it knows nothing and lists just anything. */
export const LOOKUP_ROWS = 100;

type Session = { jar: EmmaCookieJar; root: string; sapClient: string };

/** EMMA answers without a sign-in: 401, a redirect to the sign-in page, or that page itself. */
export function needsSignIn(status: number, contentType: string | null): boolean {
  return status === 401 || (status >= 300 && status < 400) || (status === 200 && !/json/i.test(contentType ?? ''));
}

@Injectable()
export class PuzzelEmmaReaderService implements EmmaReservationReader {
  private readonly log = new Logger(PuzzelEmmaReaderService.name);
  private renewing: Promise<void> | null = null;
  private renewedAt = 0;

  constructor(
    private readonly settings: SettingsService,
    private readonly emma: EmmaService,
  ) {}

  async isAvailable(now = new Date()): Promise<boolean> {
    if (process.env.EMMA_AUTO_SYNC === 'false' || isNightAuditWindow(now)) return false;
    if (!(await this.settings.isEmmaIntegrationEnabled())) return false;
    return !!(await this.settings.getEmmaHttpSession())?.cookies?.length;
  }

  async reservation(hotelId: string, reservationId: string): Promise<EmmaRow | null> {
    const body = await this.get(this.key(hotelId, reservationId), {});
    return body === null ? null : parseODataEntityJson(body);
  }

  async guests(hotelId: string, reservationId: string): Promise<EmmaRow[]> {
    const body = await this.get(`${this.key(hotelId, reservationId)}/Guests`, { $select: GUEST_FIELDS });
    return body === null ? [] : parseODataResultsJson(body);
  }

  async staysOn(hotelId: string, which: StayDay, day: string): Promise<EmmaRow[]> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('EMMA: ungültiges Datum.');
    // One day at a time: of a range ("ge … and le …") EMMA takes only the first day, without an error.
    const filter = `${which} eq datetime'${day}T00:00:00'`;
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
    const body = await this.get(`Invoice(InvoiceNumber=${emmaODataStringLiteral(invoiceNumber)},HotelId=${emmaODataStringLiteral(hotelId)})`, {});
    const id = body === null ? null : parseODataEntityJson(body)?.ReservationId;
    return typeof id === 'string' && /[1-9]/.test(id) ? id.trim() : null;
  }

  private async list(hotelId: string, ask: { filter?: string; search?: string; top: number; skip?: number }): Promise<EmmaRow[]> {
    const body = await this.get('Reservations', {
      ...(ask.search ? { search: ask.search } : {}),
      $filter: [`HotelId eq ${emmaODataStringLiteral(hotelId)}`, ask.filter].filter(Boolean).join(' and '),
      $select: LIST_FIELDS,
      $top: String(ask.top),
      ...(ask.skip ? { $skip: String(ask.skip) } : {}),
    });
    return body === null ? [] : parseODataResultsJson(body);
  }

  private key(hotelId: string, reservationId: string): string {
    if (!/^\d{10}$/.test(reservationId)) throw new Error('EMMA: ungültige Reservierungsnummer.');
    return `Reservations(HotelId=${emmaODataStringLiteral(hotelId)},ReservationId=${emmaODataStringLiteral(reservationId)})`;
  }

  /** Null when EMMA does not know it (404). */
  private async get(path: string, query: Record<string, string>): Promise<string | null> {
    let answer = await this.send(await this.session(), path, query);
    if (needsSignIn(answer.status, answer.type)) {
      await this.renew();
      answer = await this.send(await this.session(), path, query);
      if (needsSignIn(answer.status, answer.type)) throw new Error('EMMA: Anmeldung abgelaufen.');
    }
    if (answer.status === 404) return null;
    // Without EMMA's text: it may name a guest.
    if (answer.status !== 200) throw new Error(`EMMA antwortet mit HTTP ${answer.status}.`);
    return answer.body;
  }

  private async send(s: Session, path: string, query: Record<string, string>): Promise<{ status: number; type: string | null; body: string }> {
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
        Cookie: s.jar.headerFor(url),
      },
    });
    return { status: res.status, type: res.headers.get('content-type'), body: await res.text() };
  }

  private async session(): Promise<Session> {
    const [stored, login] = await Promise.all([this.settings.getEmmaHttpSession(), this.settings.getEmmaLoginSecrets()]);
    if (!stored?.cookies?.length) throw new Error('EMMA: keine Anmeldung gespeichert.');
    return {
      jar: EmmaCookieJar.fromJSON(stored.cookies),
      root: emmaServerRoot({ baseUrl: login?.baseUrl }),
      sapClient: login?.sapClient?.trim() || process.env.EMMA_SAP_CLIENT?.trim() || EMMA_DEFAULT_SAP_CLIENT,
    };
  }

  /** Sign in again with the app's own EMMA sign-in: once for all who wait, and not again and again. */
  private renew(): Promise<void> {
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
