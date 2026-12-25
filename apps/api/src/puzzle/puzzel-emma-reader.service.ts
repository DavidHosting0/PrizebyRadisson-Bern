import { isNightAuditWindow } from '@housekeeping/shared';
import { Injectable, Logger } from '@nestjs/common';
import { EmmaCookieJar } from '../emma/emma-cookie-jar';
import { emmaServerRoot } from '../emma/emma-login-types';
import { EMMA_DEFAULT_SAP_CLIENT, EMMA_ODATA_RSRVS_SRV, emmaODataStringLiteral, parseODataEntityJson, parseODataResultsJson } from '../emma/emma-odata-client';
import { EmmaService } from '../emma/emma.service';
import { SettingsService } from '../settings/settings.service';
import { safeErrorText } from './puzzel-sync-logic';

/**
 * Reads single reservations from EMMA for the Puzzel tickets.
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
}

const READ_TIMEOUT_MS = 15_000;
/** After a sign-in, wait this long before the next one: a wrong password must not lock the account. */
export const RENEW_PAUSE_MS = 10 * 60_000;
/** The same browser name the app signs in to EMMA with (BROWSER_UA in emma-http-auth.ts): one sign-in, one browser. */
export const EMMA_BROWSER =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const GUEST_FIELDS = ['Name', 'FirstName', 'Surname', 'Mail'].join(',');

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
