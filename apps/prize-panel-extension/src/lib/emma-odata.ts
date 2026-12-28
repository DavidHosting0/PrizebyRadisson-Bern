/**
 * Read-only access to the EMMA reservation OData service from an EMMA tab.
 * Runs with the user's own EMMA session (same-origin fetch, cookies included).
 */
import { findHrsBillingAddress, type HrsBillingAddress } from '@housekeeping/shared';
import { parseODataDate } from './emma-dates';
import { isEmmaPage } from './emma-page';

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
  /** Everyone in the room, children and babies included: each gets a ticket. */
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

  // NumPax1–4 (" 2") hold adults, children and babies. TotalPax comes back "0" in the
  // Check-In service; the higher number wins, so children are never left out.
  let sum = 0;
  for (const key of ['NumPax1', 'NumPax2', 'NumPax3', 'NumPax4']) sum += toCount(row[key]) ?? 0;
  const pax = Math.max(sum, toCount(row.TotalPax) ?? 0) || null;

  return {
    guestName,
    from: parseODataDate(row.ArrivalDate),
    to: parseODataDate(row.DepartureDate),
    pax,
    guestPlaceholder,
  };
}

export async function getReservationEntity(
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

/** One reservation with the given fields. Status 0 = not on EMMA, no connection or no answer in time. */
async function readReservation(
  booking: string,
  select: string,
  timeoutMs: number,
): Promise<{ status: number; row: Record<string, unknown> | null }> {
  if (!isEmmaPage() || !/^\d{6,}$/.test(booking.trim())) return { status: 0, row: null };
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await getReservationEntity(booking, select, ctrl.signal);
    // A field missing from this EMMA release makes $select fail with 400: read the whole entity.
    return !res.row && res.status === 400 ? await getReservationEntity(booking, null, ctrl.signal) : res;
  } catch {
    return { status: 0, row: null };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Guest name, stay dates and pax for one booking, straight from EMMA.
 * Null when not on EMMA, not logged in, or the request fails — callers fall back to the DOM.
 */
export async function fetchEmmaStayDefaults(
  booking: string,
  timeoutMs = 6000,
): Promise<EmmaStayDefaults | null> {
  const { row } = await readReservation(booking, STAY_SELECT, timeoutMs);
  return row ? stayDefaultsFromReservation(row, booking) : null;
}

const HRS_SELECT = 'ReservationId,MainClientName,TMS4CRemark';

/** Billing address from HRS in the reservation remark; null = there is none, undefined = EMMA did not answer. */
export async function fetchEmmaHrsAddress(
  booking: string,
  timeoutMs = 8000,
): Promise<HrsBillingAddress | null | undefined> {
  const { status, row } = await readReservation(booking, HRS_SELECT, timeoutMs);
  if (!row) return status === 404 ? null : undefined;
  if (stripZeros(String(row.ReservationId ?? '').trim()) !== stripZeros(booking.trim())) return null;
  return findHrsBillingAddress(String(row.TMS4CRemark ?? ''), String(row.MainClientName ?? ''));
}
