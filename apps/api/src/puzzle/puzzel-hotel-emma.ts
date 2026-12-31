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

/**
 * Other ids this hotel may have in EMMA when it shows nothing for the one that
 * was entered: a hotel EMMA itself named, and the shared user without its
 * ending, because "chbrnprf2" is a user of CHBRNPR. Never one that is taken.
 */
export function otherHotelIds(login: HotelEmmaLogin, named: string[], taken: TakenEmma[]): string[] {
  const withoutEnding = (s?: string) => /^([A-Z0-9]{4,10})F\d{0,2}$/i.exec(s?.trim() ?? '')?.[1] ?? '';
  const ids = [...named, withoutEnding(login.sapUser), withoutEnding(login.hotelId)].map((id) => id.trim().toUpperCase());
  return [...new Set(ids)].filter((id) => /^[A-Z0-9]{4,10}$/.test(id) && !same(id, login.hotelId) && !taken.some((t) => same(t.hotelId, id)));
}

/** What EMMA said to an operator step it answered with 200, in one short line; null when that tells nothing. */
export function operatorAnswer(step: string, answer: { sapMessage: string | null; body: string }): string | null {
  const said: string[] = [];
  const read = (o: unknown, depth: number): void => {
    if (!o || typeof o !== 'object' || depth > 4) return;
    for (const [k, v] of Object.entries(o)) {
      if (k === '__metadata') continue;
      if (typeof v === 'object') read(v, depth + 1);
      else if (/message|text|type|severity|return|success|valid|error|status/i.test(k) && String(v).trim()) said.push(`${k}: ${String(v).trim()}`);
    }
  };
  for (const text of [answer.sapMessage, answer.body]) {
    try {
      read(JSON.parse(text ?? ''), 0);
    } catch {
      // Not JSON: nothing to tell.
    }
  }
  // "Done" explains nothing when the hotel still does not show.
  const kinds = said.flatMap((s) => /^(?:type|severity): (.+)$/i.exec(s)?.[1].toLowerCase() ?? []);
  if (kinds.length && kinds.every((k) => ['s', 'success', 'i', 'info', 'information'].includes(k))) return null;
  return said.length ? `${step}: ${said.join(', ')}`.slice(0, 200) : null;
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

/** One sign-in tries this often: EMMA sometimes shows the hotel only at the second or third go. */
export const MAX_ATTEMPTS = 5;
/** Not longer than this for all tries together, and no new try in the last part of it. */
export const SIGN_IN_LIMIT_MS = 6 * 60_000;
export const LAST_TRY_MS = 90_000;

/** EMMA could not be reached at all; that says nothing about the password. */
const NOT_REACHED = /fetch failed|time(d )?out|aborted|ECONN|ENOTFOUND|EAI_AGAIN|socket|network/i;
/** Got lost on the way, or let in without seeing the hotel: no password was refused. */
const GOT_LOST = /Login unvollständig(?!.*MFA)|SAML-Weiterleitung|XSRF missing|CSRF|zu viele Redirects|gibt keine Daten|Anmeldung abgelaufen|zeigt .* keine Reservierung/i;
/** The logon page came back without a word: a wrong password, or EMMA lost the first go. */
const WITHOUT_REASON = /SAP-Logon (abgelehnt \(HTTP 200|wiederholt sich)/i;
/** The operator step repeats EMMA's answer, which can say anything: it always counts as refused. */
export const wasRefused = (error: string): boolean => /Property step/i.test(error) || !(NOT_REACHED.test(error) || GOT_LOST.test(error));
/** Is it worth trying again at once? Not after a clear refusal. */
export const worthAnotherTry = (error: string): boolean => !wasRefused(error) || (!/Property step/i.test(error) && WITHOUT_REASON.test(error));

export type SignInState = { failedLogins: number; loginBlockedUntil: Date | null; lastLoginAt: Date | null };

/** Stopped until a person has looked: saved the sign-in again or tested it. */
export const isStopped = (s: Pick<SignInState, 'failedLogins'>): boolean => s.failedLogins >= MAX_REFUSED;

/** Paused or stopped after failures: EMMA is not asked for this hotel. */
export const isBlocked = (s: Pick<SignInState, 'failedLogins' | 'loginBlockedUntil'>, now: Date): boolean => isStopped(s) || (!!s.loginBlockedUntil && s.loginBlockedUntil > now);

/** May the server sign in by itself now? */
export const maySignIn = (s: SignInState, now: Date): boolean => !isBlocked(s, now) && !(s.lastLoginAt && now.getTime() - s.lastLoginAt.getTime() < SIGN_IN_PAUSE_MS);

/** After a sign-in that failed. refused: how often a password was turned down meanwhile. */
export function afterFailure(s: Pick<SignInState, 'failedLogins'>, refused: number, now: Date): Pick<SignInState, 'failedLogins'> & { loginBlockedUntil: Date } {
  const failedLogins = s.failedLogins + refused;
  return { failedLogins, loginBlockedUntil: new Date(now.getTime() + (failedLogins >= 2 ? SECOND_PAUSE_MS : SIGN_IN_PAUSE_MS)) };
}
