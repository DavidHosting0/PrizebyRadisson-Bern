/**
 * BernTicket lookup per booking, with an in-memory cache.
 * Used by the EMMA check-in toolbar, the check-in list and room status.
 *
 * It keeps a short summary of the ticket (code, state, persons, dates), not just
 * the code, so EMMA can show a cancelled or redeemed ticket for what it is.
 * A failed lookup is an error, never "no ticket": that would invite a second ticket.
 */
import {
  btSearchTickets,
  btSignedIn,
  isTicketClosed,
  pickTicketForBooking,
  type BtTicket,
} from './bernticket-api';
import { STORAGE_KEYS } from './storage';

const CACHE_TTL_MS = 5 * 60 * 1000;
/** Errors are retried sooner, but not on every SAP re-render. */
const ERROR_TTL_MS = 30 * 1000;

export type BtBookingTicket = {
  code: string | null;
  guestName: string;
  ticketsAmount: number;
  validFrom: string | null;
  validTo: string | null;
  status: BtTicket['status'];
  platformState: BtTicket['platformState'];
  redeemedAt: string | null;
  /** Cancelled here or on Puma. */
  closed: boolean;
};

export type BtLookup =
  | { kind: 'ticket'; ticket: BtBookingTicket }
  | { kind: 'none' }
  | { kind: 'signedOut' }
  | { kind: 'error'; message: string };

type CacheEntry = { result: BtLookup; at: number };

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<BtLookup>>();

export function normalizeBooking(raw: string): string {
  return raw.replace(/^0+/, '') || raw;
}

export function summarizeTicket(t: BtTicket): BtBookingTicket {
  return {
    code: t.activationCode ?? null,
    guestName: t.guestName,
    ticketsAmount: t.ticketsAmount,
    validFrom: t.validFrom,
    validTo: t.validTo,
    status: t.status,
    platformState: t.platformState,
    redeemedAt: t.redeemedAt,
    closed: isTicketClosed(t),
  };
}

function fresh(entry: CacheEntry | undefined): entry is CacheEntry {
  if (!entry) return false;
  const ttl = entry.result.kind === 'error' ? ERROR_TTL_MS : CACHE_TTL_MS;
  return Date.now() - entry.at < ttl;
}

/** Cached result for a booking while it is fresh, else null. */
export function peekBookingTicket(booking: string): BtLookup | null {
  const hit = cache.get(normalizeBooking(booking));
  return fresh(hit) ? hit.result : null;
}

/** After creating a ticket: show it at once, without asking the API again. */
export function putBookingTicket(booking: string, ticket: BtTicket) {
  cache.set(normalizeBooking(booking), { result: { kind: 'ticket', ticket: summarizeTicket(ticket) }, at: Date.now() });
}

export function forgetBooking(booking: string) {
  cache.delete(normalizeBooking(booking));
}

/**
 * True when someone signed in to or out of the panel (the access token came or
 * went), not on every token refresh. The bt* keys are from the old gateway login.
 */
export function signInChanged(changes: Record<string, chrome.storage.StorageChange>): boolean {
  const access = changes[STORAGE_KEYS.accessToken];
  if (access && Boolean(access.oldValue) !== Boolean(access.newValue)) return true;
  return Boolean(changes[STORAGE_KEYS.btAccessToken] || changes[STORAGE_KEYS.btRefreshToken]);
}

export function clearBtCodeCache() {
  cache.clear();
  inflight.clear();
}

export async function resolveBookingTicket(booking: string): Promise<BtLookup> {
  const key = normalizeBooking(booking);
  const hit = cache.get(key);
  if (fresh(hit)) return hit.result;

  let pending = inflight.get(key);
  if (!pending) {
    pending = (async (): Promise<BtLookup> => {
      let result: BtLookup;
      try {
        if (!(await btSignedIn())) {
          result = { kind: 'signedOut' };
        } else {
          const ticket = pickTicketForBooking(await btSearchTickets(key), key);
          result = ticket ? { kind: 'ticket', ticket: summarizeTicket(ticket) } : { kind: 'none' };
        }
      } catch (e) {
        result = { kind: 'error', message: e instanceof Error ? e.message : '' };
      } finally {
        inflight.delete(key);
      }
      cache.set(key, { result, at: Date.now() });
      return result;
    })();
    inflight.set(key, pending);
  }
  return pending;
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}
