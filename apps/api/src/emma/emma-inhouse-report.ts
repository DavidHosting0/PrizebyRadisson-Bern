import { hotelLocalHour, NIGHT_AUDIT_START_HOUR, NIGHT_AUDIT_TIMEZONE } from '@housekeeping/shared';
import type { EmmaCookieJar } from './emma-cookie-jar';
import { emmaHttpFetchCsrfToken, emmaHttpPostBatch } from './emma-http-auth';
import { EMMA_ODATA_REPORTS_SRV } from './emma-occupancy-fetch';
import {
  buildODataBatchBody,
  EMMA_DEFAULT_HOTEL_ID,
  EMMA_DEFAULT_SAP_CLIENT,
  encodeODataFilter,
  parseODataBatchResponse,
  parseODataResultsJson,
  type ODataBatchPartSpec,
} from './emma-odata-client';
import type { EmmaSyncDebug } from './emma-sync-debug';

/**
 * EMMA Reports → In House (Fiori app zey_rp_inhouse), read-only.
 *
 * HotelOverview.InHouse can be 0 while guests are in the house, so the in-house
 * number comes from this report instead. The report has one row per guest:
 * a second guest in the same room is an extra row (with Rooms = 0), so rooms
 * are counted, not rows.
 */
const INHOUSE_REPORT_SELECT = ['Room', 'Reservation', 'Rooms'].join(',');

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const PAGE_SIZE = 500;
const MAX_ROWS = 5_000;

/** Same filter the browser sends when the In House report opens for one day (HAR, Dec 2026). */
export function inHouseReportBatchPath(
  hotelId: string,
  sapClient: string,
  dateIso: string,
  skip: number,
  top: number,
): string {
  if (!DATE_KEY.test(dateIso)) throw new Error('In-house date must be YYYY-MM-DD');
  const day = `datetime'${dateIso}T00:00:00'`;
  const filter = encodeODataFilter(
    `(DateInHouse ge ${day} and DateInHouse le ${day}) and HotelId eq '${hotelId.replace(/'/g, "''")}'`,
  ).replace(/%3A/g, '%3a');
  return (
    `InHouse?sap-client=${encodeURIComponent(sapClient)}&$skip=${skip}&$top=${top}` +
    `&$orderby=Room%20asc&$filter=${filter}` +
    `&$select=${encodeURIComponent(INHOUSE_REPORT_SELECT).replace(/%2C/g, '%2c')}`
  );
}

/** Occupied rooms: every room counts once, however many guests sleep in it. */
export function countInHouseRooms(rows: Record<string, unknown>[]): number {
  const keys = new Set<string>();
  for (const row of rows) {
    const room = String(row.Room ?? '').trim();
    if (room) {
      keys.add(`room:${room}`);
      continue;
    }
    // A row without a room number still stands for one booked room.
    const reservation = String(row.Reservation ?? '').trim();
    if (reservation) keys.add(`reservation:${reservation}`);
  }
  return keys.size;
}

/**
 * Hotel night to count. Until the night audit starts (02:00 hotel time) the
 * reception still works on the previous day, so after midnight the guests
 * of the night that is running are counted, not those of the next one.
 */
export function inHouseReportDateIso(now: Date = new Date(), timeZone = NIGHT_AUDIT_TIMEZONE): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
  if (hotelLocalHour(now, timeZone) >= NIGHT_AUDIT_START_HOUR) return today;
  const d = new Date(`${today}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export type EmmaInHouseCount = {
  /** Night counted (YYYY-MM-DD). */
  dateIso: string;
  /** Occupied rooms (what the reception shows as "In house"). */
  rooms: number;
  /** Guest rows EMMA returned (more than rooms when rooms are shared). */
  guestRows: number;
};

/** Reads the In House report for one night and counts occupied rooms. No locks, no writes in EMMA. */
export async function fetchEmmaInHouseRoomCount(
  jar: EmmaCookieJar,
  baseUrl: string,
  opts: { hotelId?: string; sapClient?: string; dateIso?: string; debug?: EmmaSyncDebug } = {},
): Promise<EmmaInHouseCount> {
  const hotelId = opts.hotelId?.trim() || EMMA_DEFAULT_HOTEL_ID;
  const sapClient = opts.sapClient?.trim() || EMMA_DEFAULT_SAP_CLIENT;
  const dateIso = opts.dateIso?.trim() || inHouseReportDateIso();
  const csrf = await emmaHttpFetchCsrfToken(jar, baseUrl, sapClient, EMMA_ODATA_REPORTS_SRV);

  const rows: Record<string, unknown>[] = [];
  for (let skip = 0; skip < MAX_ROWS; skip += PAGE_SIZE) {
    const parts: ODataBatchPartSpec[] = [
      { path: inHouseReportBatchPath(hotelId, sapClient, dateIso, skip, PAGE_SIZE) },
    ];
    const { body, contentType } = buildODataBatchBody(parts, csrf);
    const raw = await emmaHttpPostBatch(jar, baseUrl, EMMA_ODATA_REPORTS_SRV, sapClient, csrf, body, contentType, {
      label: 'reports.inhouse',
      debug: opts.debug,
      parts,
    });
    const part = parseODataBatchResponse(raw)[0];
    if (!part || part.status < 200 || part.status >= 300) {
      throw new Error(
        `EMMA in-house report failed (HTTP ${part?.status ?? 'missing'}): ${part?.body?.slice(0, 200) ?? ''}`,
      );
    }
    const page = parseODataResultsJson(part.body);
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }

  return { dateIso, rooms: countInHouseRooms(rows), guestRows: rows.length };
}
