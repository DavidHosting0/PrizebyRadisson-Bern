import type { EmmaService } from '../emma/emma.service';
import type { UpdateHotelEmmaDto } from './dto/update-hotel-emma.dto';
import type { EmmaReservationReader } from './puzzel-emma-reader.service';

/**
 * EMMA of a hotel other than Bern, for that hotel's Puzzel tickets only.
 *
 * Signing in starts the same way as in Bern (the person's mail address,
 * password and 2FA code, from Admin → EMMA). What comes after is the other
 * hotel's own: the shared user with its password, and the operator with code
 * and password. Those are entered under Admin → Puzzel and kept apart from
 * Bern's (puzzel-hotel-emma.service). Pure functions.
 */

/** Reads invoices from the EMMA of one hotel. EmmaService does it for Bern. */
export type EmmaInvoiceReads = Pick<EmmaService, 'isReady' | 'fetchReservationInvoices' | 'fetchInvoicePdfs'>;

/** The EMMA a ticket's reservations and invoices come from. */
export type HotelEmma = {
  /** The hotel in EMMA, e.g. "CHBRNPR". */
  hotelId: string;
  /** For staff, e.g. "Hamburg-City". */
  label: string;
  /** Bern: PrizeBern also keeps its reservations, so they can be searched while EMMA does not answer. */
  home: boolean;
  reader: EmmaReservationReader;
  invoices: EmmaInvoiceReads;
};

/** What is entered for a hotel. Stored as one encrypted text. */
export type HotelEmmaLogin = {
  hotelId?: string;
  sapUser?: string;
  sapPassword?: string;
  operatorCode?: string;
  operatorPassword?: string;
};

const FIELDS = ['hotelId', 'sapUser', 'sapPassword', 'operatorCode', 'operatorPassword'] as const;

const same = (a: string | null | undefined, b: string | null | undefined): boolean => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** The decrypted text of a stored sign-in. One that cannot be read is empty: it has to be entered again. */
export function hotelEmmaLoginFrom(plain: string | null): HotelEmmaLogin {
  let raw: unknown;
  try {
    raw = plain && JSON.parse(plain);
  } catch {
    return {};
  }
  if (!raw || typeof raw !== 'object') return {};
  const o = raw as Record<string, unknown>;
  return Object.fromEntries(FIELDS.flatMap((k) => (typeof o[k] === 'string' && o[k] ? [[k, o[k]]] : [])));
}

/** What the page entered, on top of what is stored. Another user or operator needs their own password. */
export function mergeHotelEmma(prev: HotelEmmaLogin, dto: UpdateHotelEmmaDto): HotelEmmaLogin {
  const password = (entered: string | undefined, user: string | undefined, before: string | undefined, stored: string | undefined) =>
    user ? entered || (same(user, before) ? stored : undefined) : undefined;
  const sapUser = dto.sapUser.trim() || undefined;
  const operatorCode = dto.operatorCode?.trim() || undefined;
  return {
    hotelId: dto.hotelId.trim().toUpperCase() || undefined,
    sapUser,
    sapPassword: password(dto.sapPassword, sapUser, prev.sapUser, prev.sapPassword),
    operatorCode,
    operatorPassword: password(dto.operatorPassword, operatorCode, prev.operatorCode, prev.operatorPassword),
  };
}

/** A hotel that already has its sign-in: Bern, or another team. */
export type TakenEmma = { hotel: string; hotelId?: string | null; sapUser?: string | null };

/**
 * Why this sign-in cannot be used, in German for the admin page; null when it
 * can. The hotel or the user of another hotel would mix the two up: signing in
 * sets the hotel of the user in EMMA.
 */
export function hotelEmmaProblem(login: HotelEmmaLogin | null | undefined, taken: TakenEmma[]): string | null {
  if (!login) return 'Für dieses Hotel ist noch kein EMMA-Zugang eingetragen.';
  if (!login.hotelId) return 'Die Hotel-Kennung aus EMMA fehlt.';
  if (!/^[A-Z0-9]{4,10}$/.test(login.hotelId)) return 'Die Hotel-Kennung hat nur Buchstaben und Ziffern, wie CHBRNPR für Bern.';
  const sameId = taken.find((t) => same(t.hotelId, login.hotelId));
  if (sameId) return `Das ist die Hotel-Kennung von ${sameId.hotel}. Hier gehört die eigene Kennung dieses Hotels hin.`;
  if (!login.sapUser) return 'Der SAP-Benutzer (Shared User) fehlt.';
  const sameUser = taken.find((t) => same(t.sapUser, login.sapUser));
  if (sameUser) return `Das ist der SAP-Benutzer von ${sameUser.hotel}. Hier gehört der eigene Benutzer dieses Hotels hin.`;
  if (!login.sapPassword) return 'Das SAP-Passwort fehlt.';
  if (login.operatorCode && !login.operatorPassword) return 'Das Operator-Passwort fehlt.';
  return null;
}

/** EMMA's own words can repeat what was sent: no password in an error that is stored and shown. */
export function withoutSecrets(text: string, secrets: (string | undefined)[]): string {
  return secrets.filter((s): s is string => !!s && s.length > 2).reduce((t, s) => t.replaceAll(s, '***').replaceAll(encodeURIComponent(s), '***'), text);
}

// ---------------------------------------------------------------------------
// Signing in by itself
// ---------------------------------------------------------------------------

/** EMMA locks a user after a few wrong passwords, and the hotel's staff work with this one. After so many refusals in a row a person has to look. */
export const MAX_REFUSED = 3;
/** Not more often than this by itself, also after a sign-in that worked. */
export const SIGN_IN_PAUSE_MS = 10 * 60_000;
const SECOND_PAUSE_MS = 60 * 60_000;

/** EMMA could not be reached at all; that says nothing about the password. */
const NOT_REACHED = /fetch failed|time(d )?out|aborted|ECONN|ENOTFOUND|EAI_AGAIN|socket|network/i;
/** The operator step repeats EMMA's answer, which can say anything: it always counts as refused. */
export const wasRefused = (error: string): boolean => /Property step/i.test(error) || !NOT_REACHED.test(error);

export type SignInState = { failedLogins: number; loginBlockedUntil: Date | null; lastLoginAt: Date | null };

/** Stopped until a person has looked: saved the sign-in again or tested it. */
export const isStopped = (s: Pick<SignInState, 'failedLogins'>): boolean => s.failedLogins >= MAX_REFUSED;

/** Paused or stopped after failures: EMMA is not asked for this hotel. */
export const isBlocked = (s: Pick<SignInState, 'failedLogins' | 'loginBlockedUntil'>, now: Date): boolean => isStopped(s) || (!!s.loginBlockedUntil && s.loginBlockedUntil > now);

/** May the server sign in by itself now? */
export const maySignIn = (s: SignInState, now: Date): boolean => !isBlocked(s, now) && !(s.lastLoginAt && now.getTime() - s.lastLoginAt.getTime() < SIGN_IN_PAUSE_MS);

/** After a sign-in that failed. */
export function afterFailure(s: Pick<SignInState, 'failedLogins'>, error: string, now: Date): Pick<SignInState, 'failedLogins'> & { loginBlockedUntil: Date } {
  const failedLogins = s.failedLogins + (wasRefused(error) ? 1 : 0);
  return { failedLogins, loginBlockedUntil: new Date(now.getTime() + (failedLogins >= 2 ? SECOND_PAUSE_MS : SIGN_IN_PAUSE_MS)) };
}
