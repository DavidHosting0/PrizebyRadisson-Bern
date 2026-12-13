/**
 * Read-only access to the EMMA reservation OData service from an EMMA tab.
 * Runs with the user's own EMMA session (same-origin fetch, cookies included).
 */
import { parseODataDate } from './emma-dates';

export const EMMA_HOTEL_ID = 'CHBRNPR';
export const EMMA_SAP_CLIENT = '100';
export const EMMA_RSRVS_SERVICE = 'ZEYUI_RSRVS_SRV';

/** Fields the BernTicket dialog needs (all on the Reservations entity, see the EMMA HARs). */
const STAY_SELECT = [
  'ReservationId',
  'MainGuestName',
  'ArrivalDate',
  'DepartureDate',
  'TotalPax',
  'NumPax1',
  'NumPax2',
  'NumPax3',
  'NumPax4',
].join(',');

export type EmmaStayDefaults = {
  guestName: string | null;
  /** YYYY-MM-DD */
  from: string | null;
  /** YYYY-MM-DD */
  to: string | null;
  pax: number | null;
  /** EMMA only has a placeholder ("WEB GUEST") as the guest name. */
  guestPlaceholder: boolean;
};

/**
 * Names EMMA stores until the real guest is known: web/OTA bookings arrive
 * as "WEB GUEST" (on the reservation and its Guests rows) until check-in.
 */
export function isPlaceholderGuestName(name: string): boolean {
  return /^(web\s*guest|guest|gast|walk[\s-]?in|unknown|unbekannt|tb[ad]|n\/?a)$/i.test(
    name.replace(/\s+/g, ' ').trim(),
  );
}

function stripZeros(id: string): string {
  return id.replace(/^0+/, '') || id;
}

/** EMMA keys reservations as 10-digit NUMC ("0175792544"); the UI often drops the zeros. */
export function emmaReservationKeyId(booking: string): string {
  const digits = booking.trim();
  return /^\d{1,9}$/.test(digits) ? digits.padStart(10, '0') : digits;
}

function toCount(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : parseInt(String(v).trim(), 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Map an EMMA Reservations entity to dialog defaults. Null when it is another booking. */
export function stayDefaultsFromReservation(
  row: Record<string, unknown>,
  booking: string,
): EmmaStayDefaults | null {
  const rowId = String(row.ReservationId ?? '').trim();
  if (rowId && stripZeros(rowId) !== stripZeros(booking.trim())) return null;

  const rawName = String(row.MainGuestName ?? '').replace(/\s+/g, ' ').trim();
  const guestPlaceholder = isPlaceholderGuestName(rawName);
  const guestName = /[\p{L}]/u.test(rawName) && !guestPlaceholder ? rawName : null;

  // TotalPax comes back "0" in the Check-In service; NumPax1–4 (" 2") hold the pax types.
  const total = toCount(row.TotalPax);
  let pax: number | null = total && total > 0 ? total : null;
  if (pax == null) {
    let sum = 0;
    let seen = false;
    for (const key of ['NumPax1', 'NumPax2', 'NumPax3', 'NumPax4']) {
      const n = toCount(row[key]);
      if (n != null) {
        sum += n;
        seen = true;
      }
    }
    if (seen && sum > 0) pax = sum;
  }

  return {
    guestName,
    from: parseODataDate(row.ArrivalDate),
    to: parseODataDate(row.DepartureDate),
    pax,
    guestPlaceholder,
  };
}

function isEmmaHost(): boolean {
  return /(^|\.)radissonhotels\.com$/i.test(window.location.hostname);
}

async function getReservationEntity(
  booking: string,
  select: string | null,
  signal: AbortSignal,
): Promise<{ status: number; row: Record<string, unknown> | null }> {
  const key = `Reservations(HotelId='${EMMA_HOTEL_ID}',ReservationId='${emmaReservationKeyId(booking)}')`;
  let url =
    `${window.location.origin}/sap/opu/odata/sap/${EMMA_RSRVS_SERVICE}/${key}` +
    `?sap-client=${EMMA_SAP_CLIENT}`;
  if (select) url += `&$select=${encodeURIComponent(select)}`;
  const res = await fetch(url, {
    credentials: 'include',
    signal,
    headers: {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      DataServiceVersion: '2.0',
      MaxDataServiceVersion: '2.0',
    },
  });
  if (!res.ok) return { status: res.status, row: null };
  const json = (await res.json()) as { d?: Record<string, unknown> & { results?: unknown } };
  const d = json?.d;
  if (!d || typeof d !== 'object' || Array.isArray(d.results)) return { status: res.status, row: null };
  return { status: res.status, row: d };
}

/**
 * Guest name, stay dates and pax for one booking, straight from EMMA.
 * Null when not on EMMA, not logged in, or the request fails — callers fall back to the DOM.
 */
export async function fetchEmmaStayDefaults(
  booking: string,
  timeoutMs = 6000,
): Promise<EmmaStayDefaults | null> {
  if (!isEmmaHost() || !/^\d{6,}$/.test(booking.trim())) return null;
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let res = await getReservationEntity(booking, STAY_SELECT, ctrl.signal);
    // A field missing from this EMMA release makes $select fail with 400: read the whole entity.
    if (!res.row && res.status === 400) {
      res = await getReservationEntity(booking, null, ctrl.signal);
    }
    return res.row ? stayDefaultsFromReservation(res.row, booking) : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
