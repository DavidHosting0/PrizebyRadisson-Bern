import type { EmmaCookieJar } from './emma-cookie-jar';
import { emmaHttpFetchCsrfToken, emmaHttpPostBatch } from './emma-http-auth';
import {
  buildODataBatchBody,
  EMMA_DEFAULT_HOTEL_ID,
  EMMA_DEFAULT_SAP_CLIENT,
  encodeODataFilter,
  parseODataBatchResponse,
  parseODataResultsJson,
  type ODataBatchPartSpec,
} from './emma-odata-client';

/** EMMA Reports → Occupancy (Fiori app zey_rp_occup), read-only. */
export const EMMA_ODATA_REPORTS_SRV = 'ZEY004_REPORTS_SRV_01';

/** Room and guest counts only; revenue fields of the same entity are left out on purpose. */
export const OCCUPANCY_SELECT = [
  'Date',
  'Day',
  'MinimumOccupancy',
  'Confirmed',
  'Available',
  'Tentative',
  'RoomsIn',
  'RoomsOut',
  'IndConfirmed',
  'IndProvisional',
  'GrpConfirmed',
  'GrpProvisional',
  'Blocked',
  'GuestStay',
  'GuestsIn',
  'GuestsOut',
  'AD',
  'CH',
  'IN',
].join(',');

/** One night of the forecast, as EMMA reports it. */
export type EmmaOccupancyDay = {
  /** YYYY-MM-DD (hotel calendar day). */
  date: string;
  confirmed: number;
  tentative: number;
  available: number;
  /** Rooms out of order / blocked. */
  blocked: number;
  arrivals: number;
  departures: number;
  individualConfirmed: number;
  individualProvisional: number;
  groupConfirmed: number;
  groupProvisional: number;
  occupancyPercent: number;
  /** Guests staying this night (adults + children + infants). */
  guests: number | null;
  guestsIn: number | null;
  guestsOut: number | null;
  adults: number | null;
  children: number | null;
  infants: number | null;
};

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Same query the browser sends when the occupancy report opens (HAR, Dec 2026). */
export function occupancyForecastBatchPath(
  hotelId: string,
  sapClient: string,
  fromIso: string,
  toIso: string,
): string {
  if (!DATE_KEY.test(fromIso) || !DATE_KEY.test(toIso)) throw new Error('Occupancy range must be YYYY-MM-DD');
  const days = Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000) + 1;
  if (!(days > 0 && days <= 400)) throw new Error('Occupancy range is empty or too long');
  const filter = encodeODataFilter(
    `(Date ge datetime'${fromIso}T00:00:00' and Date le datetime'${toIso}T00:00:00') and HotelId eq '${hotelId.replace(/'/g, "''")}'`,
  ).replace(/%3A/g, '%3a');
  return (
    `Occupancy?sap-client=${encodeURIComponent(sapClient)}&$skip=0&$top=${days + 5}` +
    `&$filter=${filter}&$select=${encodeURIComponent(OCCUPANCY_SELECT).replace(/%2C/g, '%2c')}`
  );
}

function toInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value);
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Math.round(Number(value));
  }
  return null;
}

/** `/Date(1797033600000)/` (UTC midnight of the hotel day) → `2026-12-12`. */
export function emmaODataDateKey(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const ms = value.match(/\/Date\((-?\d+)/)?.[1];
  if (ms) return new Date(Number(ms)).toISOString().slice(0, 10);
  return DATE_KEY.test(value.slice(0, 10)) ? value.slice(0, 10) : null;
}

/** Maps OData rows to forecast days; rows without a date or room counts are dropped. */
export function parseEmmaOccupancyRows(rows: Record<string, unknown>[]): EmmaOccupancyDay[] {
  const out = new Map<string, EmmaOccupancyDay>();
  for (const row of rows) {
    const date = emmaODataDateKey(row.Date);
    const confirmed = toInt(row.Confirmed);
    const available = toInt(row.Available);
    if (!date || confirmed == null || available == null) continue;
    const blocked = toInt(row.Blocked) ?? 0;
    const total = confirmed + available + blocked;
    out.set(date, {
      date,
      confirmed,
      tentative: toInt(row.Tentative) ?? 0,
      available,
      blocked,
      arrivals: toInt(row.RoomsIn) ?? 0,
      departures: toInt(row.RoomsOut) ?? 0,
      individualConfirmed: toInt(row.IndConfirmed) ?? 0,
      individualProvisional: toInt(row.IndProvisional) ?? 0,
      groupConfirmed: toInt(row.GrpConfirmed) ?? 0,
      groupProvisional: toInt(row.GrpProvisional) ?? 0,
      occupancyPercent: toInt(row.MinimumOccupancy) ?? (total > 0 ? Math.round((confirmed / total) * 100) : 0),
      guests: toInt(row.GuestStay),
      guestsIn: toInt(row.GuestsIn),
      guestsOut: toInt(row.GuestsOut),
      adults: toInt(row.AD),
      children: toInt(row.CH),
      infants: toInt(row.IN),
    });
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Reads the occupancy forecast for fromIso..toIso (both included). No locks, no writes in EMMA. */
export async function fetchEmmaOccupancyFromJar(
  jar: EmmaCookieJar,
  baseUrl: string,
  opts: { hotelId?: string; sapClient?: string; fromIso: string; toIso: string },
): Promise<EmmaOccupancyDay[]> {
  const hotelId = opts.hotelId?.trim() || EMMA_DEFAULT_HOTEL_ID;
  const sapClient = opts.sapClient?.trim() || EMMA_DEFAULT_SAP_CLIENT;
  const parts: ODataBatchPartSpec[] = [
    { path: occupancyForecastBatchPath(hotelId, sapClient, opts.fromIso, opts.toIso) },
  ];
  const csrf = await emmaHttpFetchCsrfToken(jar, baseUrl, sapClient, EMMA_ODATA_REPORTS_SRV);
  const { body, contentType } = buildODataBatchBody(parts, csrf);
  const raw = await emmaHttpPostBatch(jar, baseUrl, EMMA_ODATA_REPORTS_SRV, sapClient, csrf, body, contentType, {
    label: 'occupancy.forecast',
    parts,
  });
  const part = parseODataBatchResponse(raw)[0];
  if (!part || part.status < 200 || part.status >= 300) {
    throw new Error(
      `EMMA occupancy forecast failed (HTTP ${part?.status ?? 'missing'}): ${part?.body?.slice(0, 200) ?? ''}`,
    );
  }
  return parseEmmaOccupancyRows(parseODataResultsJson(part.body));
}
