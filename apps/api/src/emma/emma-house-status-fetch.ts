import type {
  MorningBriefFigures,
  MorningBriefHighlights,
  MorningBriefVipArrival,
} from '@housekeeping/shared';
import type { EmmaCookieJar } from './emma-cookie-jar';
import { emmaHttpFetchCsrfToken, emmaHttpPostBatch } from './emma-http-auth';
import type { EmmaSyncDebug } from './emma-sync-debug';
import {
  buildODataBatchBody,
  EMMA_DEFAULT_HOTEL_ID,
  EMMA_DEFAULT_SAP_CLIENT,
  parseODataBatchResponse,
} from './emma-odata-client';
import { normalizeEmmaRoomNumber } from './emma-room-status-sync';

/** House Status Dashboard (Fiori app `zrh_dashboard`). Read-only. */
export const EMMA_ODATA_DASHBOARD_SRV = 'ZRH_FO_DSH_SRV';

/** Statistic item ids of the dashboard's "7 Days Statistics". */
const ITEM_AVAILABILITY = 'S001';
const ITEM_ARRIVALS = 'S002';
const ITEM_GROUP_ARRIVALS = 'S004';
const ITEM_DEPARTURES = 'S005';
const ITEM_GROUP_DEPARTURES = 'S007';
const ITEM_OCCUPANCY = 'S009';

/** Check-in / check-out tile ids. */
const TILE_EARLY_CHECK_IN = 'H002';
const TILE_LATE_CHECK_OUT = 'H006';

/** VIP levels listed in the brief (R1 Club is left out: too many). */
const VIP_LEVELS_SHOWN = /^R[23]\b/i;

function addDaysIso(iso: string, deltaDays: number): string {
  const d = new Date(`${iso}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

/**
 * Same request the dashboard sends for its 7-day statistics and occupancy chart
 * (`housestatusdashboard.har`): local noon of the first day, sent as `T11:00:00`.
 */
export function houseStatusStatisticsBatchPath(
  hotelId: string,
  sapClient: string,
  fromIso: string,
  days = 7,
): string {
  const from = `${fromIso}T11:00:00`;
  const to = `${addDaysIso(fromIso, days - 1)}T11:00:00`;
  const keyFrom = from.replace(/:/g, '%3A');
  const filterFrom = from.replace(/:/g, '%3a');
  const filterTo = to.replace(/:/g, '%3a');
  return (
    `StatisticsSet(HotelId='${hotelId}',Mode='01',DateFrom=datetime'${keyFrom}')` +
    `?sap-client=${sapClient}` +
    `&$expand=BarChartSet%2COccupancyStatisticsSet` +
    `&$filter=DateFrom%20eq%20datetime%27${filterFrom}%27%20and%20DateTo%20eq%20datetime%27${filterTo}%27`
  );
}

/** Today's VIP arrivals (the dashboard also expands departures and in-house; not needed here). */
export function houseStatusVipArrivalsBatchPath(hotelId: string, sapClient: string): string {
  return `VIPSet('${hotelId}')?sap-client=${sapClient}&$expand=VIPArrivalsSet`;
}

export function houseStatusRemarksBatchPath(hotelId: string, sapClient: string): string {
  return `RemarksSet('${hotelId}')?sap-client=${sapClient}`;
}

export function houseStatusCheckInOutBatchPath(hotelId: string, sapClient: string): string {
  return (
    `CheckInOutSet('${hotelId}')?sap-client=${sapClient}` +
    `&$expand=CheckInOutAllSet%2CCheckInOutAllSet%2FCheckInOutAllCISet%2CCheckInOutAllSet%2FCheckInOutAllCOSet`
  );
}

/** `/Date(1797033600000)/` → `2026-12-12` */
export function emmaODataDateToIso(value: unknown): string | null {
  const m = /\/Date\((-?\d+)/.exec(String(value ?? ''));
  if (!m) return null;
  const d = new Date(Number(m[1]));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

type StatRow = { ItemId?: unknown; ParentId?: unknown; Value?: unknown; Date?: unknown };
type BarRow = { Date?: unknown; OccupancyRate?: unknown };
type ODataEntity = Record<string, unknown>;

function resultsOf<T>(v: unknown): T[] {
  if (Array.isArray(v)) return v as T[];
  const r = (v as { results?: unknown } | null)?.results;
  return Array.isArray(r) ? (r as T[]) : [];
}

function statValue(
  rows: StatRow[],
  dateIso: string,
  itemId: string,
  level: 'top' | 'child',
): number | null {
  const row = rows.find(
    (r) =>
      String(r.ItemId ?? '') === itemId &&
      (level === 'top' ? String(r.ParentId ?? '') === '' : String(r.ParentId ?? '') !== '') &&
      emmaODataDateToIso(r.Date) === dateIso,
  );
  if (!row) return null;
  const n = Number(row.Value);
  return Number.isFinite(n) ? n : null;
}

function occupancyRate(rows: StatRow[], bars: BarRow[], dateIso: string): number | null {
  const bar = bars.find((b) => emmaODataDateToIso(b.Date) === dateIso);
  let rate = bar ? Number(bar.OccupancyRate) : NaN;
  if (!Number.isFinite(rate)) {
    const occupied = statValue(rows, dateIso, ITEM_OCCUPANCY, 'top');
    const available = statValue(rows, dateIso, ITEM_AVAILABILITY, 'top');
    const sellable = occupied == null || available == null ? 0 : available + occupied;
    rate = sellable > 0 ? occupied! / sellable : NaN;
  }
  return Number.isFinite(rate) ? Math.round(rate * 10000) / 100 : null;
}

/**
 * Today's figures from the `StatisticsSet` entity (`d` of the OData response).
 * Occupancy % is the chart value (rooms occupied ÷ sellable rooms, blocked rooms excluded).
 */
export function parseHouseStatusStatistics(
  d: ODataEntity,
  todayIso: string,
): MorningBriefFigures | null {
  const rows = resultsOf<StatRow>(d.OccupancyStatisticsSet);
  const bars = resultsOf<BarRow>(d.BarChartSet);
  const arrivals = statValue(rows, todayIso, ITEM_ARRIVALS, 'top');
  const departures = statValue(rows, todayIso, ITEM_DEPARTURES, 'top');
  const occupiedRooms = statValue(rows, todayIso, ITEM_OCCUPANCY, 'top');
  if (arrivals == null || departures == null || occupiedRooms == null) return null;
  const occupancyPercent = occupancyRate(rows, bars, todayIso);
  if (occupancyPercent == null) return null;

  return {
    arrivals,
    departures,
    stayovers: Math.max(0, occupiedRooms - arrivals),
    departuresTomorrow: statValue(rows, addDaysIso(todayIso, 1), ITEM_DEPARTURES, 'top'),
    occupiedRooms,
    occupancyPercent,
  };
}

/** R3 / R2 arrivals of today, one per reservation, with the app's room number. */
export function parseVipArrivals(d: ODataEntity, todayIso: string): MorningBriefVipArrival[] {
  const seen = new Set<string>();
  const out: MorningBriefVipArrival[] = [];
  for (const r of resultsOf<ODataEntity>(d.VIPArrivalsSet)) {
    const label = String(r.VipDesc ?? '').trim();
    if (!VIP_LEVELS_SHOWN.test(label)) continue;
    const arrival = emmaODataDateToIso(r.ArrivalDate);
    if (arrival && arrival !== todayIso) continue;
    const key = String(r.ReservationId ?? '').trim() || `${label}|${String(r.Room ?? '')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const roomRaw = String(r.Room ?? '').trim();
    out.push({ label, room: roomRaw ? normalizeEmmaRoomNumber(roomRaw) : null });
  }
  return out;
}

function tileValue(set: unknown, id: string): number | null {
  const tile = resultsOf<ODataEntity>(set).find((t) => String(t.Id ?? '') === id);
  if (!tile) return null;
  const n = Number(tile.Value);
  return Number.isFinite(n) ? n : null;
}

/** "Heute wichtig": groups, free rooms and tomorrow from the statistics; VIP, check-in/out, remark when read. */
export function parseHouseStatusHighlights(
  parts: {
    statistics: ODataEntity;
    vip: ODataEntity | null;
    remarks: ODataEntity | null;
    checkInOut: ODataEntity | null;
  },
  todayIso: string,
): MorningBriefHighlights {
  const rows = resultsOf<StatRow>(parts.statistics.OccupancyStatisticsSet);
  const bars = resultsOf<BarRow>(parts.statistics.BarChartSet);

  const upcomingGroupArrivals: MorningBriefHighlights['upcomingGroupArrivals'] = [];
  for (let i = 1; i <= 6; i++) {
    const dateIso = addDaysIso(todayIso, i);
    const arrivals = statValue(rows, dateIso, ITEM_GROUP_ARRIVALS, 'child') ?? 0;
    if (arrivals > 0) upcomingGroupArrivals.push({ dateIso, arrivals });
  }

  const tomorrowIso = addDaysIso(todayIso, 1);
  const tomorrowArrivals = statValue(rows, tomorrowIso, ITEM_ARRIVALS, 'top');

  const allSet = parts.checkInOut
    ? (resultsOf<ODataEntity>(parts.checkInOut.CheckInOutAllSet)[0] ??
      (parts.checkInOut.CheckInOutAllSet as ODataEntity | undefined) ??
      null)
    : null;

  const remark = parts.remarks ? String(parts.remarks.Remark ?? '').trim() : '';

  return {
    vipArrivals: parts.vip ? parseVipArrivals(parts.vip, todayIso) : null,
    groupsToday: {
      arrivals: statValue(rows, todayIso, ITEM_GROUP_ARRIVALS, 'child') ?? 0,
      departures: statValue(rows, todayIso, ITEM_GROUP_DEPARTURES, 'child') ?? 0,
    },
    upcomingGroupArrivals,
    freeRoomsTonight: statValue(rows, todayIso, ITEM_AVAILABILITY, 'top'),
    tomorrow:
      tomorrowArrivals == null
        ? null
        : { arrivals: tomorrowArrivals, occupancyPercent: occupancyRate(rows, bars, tomorrowIso) },
    earlyCheckIns: allSet ? tileValue(allSet.CheckInOutAllCISet, TILE_EARLY_CHECK_IN) : null,
    lateCheckOuts: allSet ? tileValue(allSet.CheckInOutAllCOSet, TILE_LATE_CHECK_OUT) : null,
    remark: remark || null,
  };
}

export type EmmaHouseStatus = {
  figures: MorningBriefFigures;
  highlights: MorningBriefHighlights;
};

function entityOf(part: { status: number; body: string } | undefined): ODataEntity | null {
  if (!part || part.status < 200 || part.status >= 300) return null;
  try {
    return (JSON.parse(part.body) as { d?: ODataEntity }).d ?? null;
  } catch {
    return null;
  }
}

export async function fetchEmmaHouseStatusFromJar(
  jar: EmmaCookieJar,
  baseUrl: string,
  opts: { todayIso: string; hotelId?: string; sapClient?: string; debug?: EmmaSyncDebug },
): Promise<EmmaHouseStatus> {
  const hotelId = opts.hotelId?.trim() || EMMA_DEFAULT_HOTEL_ID;
  const sapClient = opts.sapClient?.trim() || EMMA_DEFAULT_SAP_CLIENT;
  const csrf = await emmaHttpFetchCsrfToken(jar, baseUrl, sapClient, EMMA_ODATA_DASHBOARD_SRV);
  const parts = [
    { path: houseStatusStatisticsBatchPath(hotelId, sapClient, opts.todayIso) },
    { path: houseStatusVipArrivalsBatchPath(hotelId, sapClient) },
    { path: houseStatusRemarksBatchPath(hotelId, sapClient) },
    { path: houseStatusCheckInOutBatchPath(hotelId, sapClient) },
  ];
  const { body, contentType } = buildODataBatchBody(parts, csrf);
  const raw = await emmaHttpPostBatch(
    jar,
    baseUrl,
    EMMA_ODATA_DASHBOARD_SRV,
    sapClient,
    csrf,
    body,
    contentType,
    { label: 'dashboard.morningBrief', debug: opts.debug, parts },
  );
  const answers = parseODataBatchResponse(raw);
  const statistics = entityOf(answers[0]);
  if (!statistics) {
    const first = answers[0];
    throw new Error(
      `EMMA House Status Dashboard: HTTP ${first?.status ?? 'missing'} ${first?.body?.slice(0, 200) ?? ''}`,
    );
  }
  const figures = parseHouseStatusStatistics(statistics, opts.todayIso);
  if (!figures) {
    throw new Error(`EMMA House Status Dashboard: keine Zahlen für ${opts.todayIso}.`);
  }
  const highlights = parseHouseStatusHighlights(
    {
      statistics,
      vip: entityOf(answers[1]),
      remarks: entityOf(answers[2]),
      checkInOut: entityOf(answers[3]),
    },
    opts.todayIso,
  );
  return { figures, highlights };
}
