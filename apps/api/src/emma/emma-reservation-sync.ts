import { Logger } from '@nestjs/common';
import type { EmmaCookieJar } from './emma-cookie-jar';
import {
  emmaHttpFetchCsrfToken,
  emmaHttpPostBatch,
} from './emma-http-auth';
import type { EmmaSyncDebug } from './emma-sync-debug';
import { fetchEmmaInHouseRoomCount } from './emma-inhouse-report';
import {
  buildODataBatchBody,
  EMMA_DEFAULT_HOTEL_ID,
  EMMA_DEFAULT_SAP_CLIENT,
  EMMA_ODATA_HOTEL_SRV,
  EMMA_ODATA_RSRVS_SRV,
  EMMA_FIORI_APP_RESERVATIONS,
  hotelOverviewBatchPath,
  INHOUSE_STATUS_CODES,
  inHouseCheckInFallbackBatchPath,
  inHouseListBatchPath,
  inHouseStatusListBatchPath,
  parseODataBatchResponse,
  parseODataResultsJson,
  reservationListBatchPath,
  CHECKIN_TAB_FILTER_LABEL,
  type CheckInDateTab,
} from './emma-odata-client';
import { normalizeEmmaRoomNumber } from './emma-room-status-sync';
import type { SecretCipherService } from '../common/crypto/secret-cipher.service';
import {
  buildSensitivePayload,
  encryptSensitivePayload,
  parseEmmaDateOnly,
  todayIsoDate,
} from '../reservations/reservation-sensitive';

export type EmmaHotelOverview = {
  hotelId: string;
  checkInDone: number;
  checkInQueue: number;
  checkInPending: number;
  arrivals: number;
  checkOutDone: number;
  checkOutToday: number;
  inHouse: number;
  departures: number;
};

export type EmmaReservationSyncResult = {
  hotelId: string;
  syncedAt: string;
  checkInBusinessDateIso: string;
  tabs: Record<CheckInDateTab, number> & { inhouse: number };
  inhouseList: number;
  totalRows: number;
  upserted: number;
  overview: EmmaHotelOverview | null;
};

export type EmmaCheckInTabMembership = {
  checkInBusinessDateIso: string;
  arrivalsReservationIds: string[];
  /** Null when EMMA did not hand out this list: what was known before still counts. */
  queueReservationIds: string[] | null;
  checkInsDoneReservationIds: string[] | null;
};

const log = new Logger('EmmaReservationSync');

function addDaysIso(iso: string, deltaDays: number): string {
  const d = new Date(`${iso}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

/** Hotel business date for Check-In lists (may lag calendar day until night audit). */
export async function resolveEmmaCheckInDateIso(
  jar: EmmaCookieJar,
  baseUrl: string,
  hotelId: string,
  sapClient: string,
  csrfToken: string,
  overview: EmmaHotelOverview | null,
  debug?: EmmaSyncDebug,
): Promise<string> {
  const calendarToday = todayIsoDate();
  const candidates = [calendarToday, addDaysIso(calendarToday, -1)];

  for (const dateIso of candidates) {
    const [arrivals, queue, done] = await Promise.all(
      (['arrivals', 'queue', 'checkInsDone'] as const).map((tab) => {
        const list = fetchEmmaReservationsForTab(
          jar,
          baseUrl,
          hotelId,
          sapClient,
          tab,
          dateIso,
          csrfToken,
          debug,
        );
        return tab === 'arrivals' ? list : rowsOrNull(list);
      }),
    );
    // A day is only over when all of its lists say so.
    if (!arrivals || !queue || !done) return dateIso;
    const total = arrivals.length + queue.length + done.length;
    if (overview) {
      const expected =
        overview.checkInPending + overview.checkInQueue + overview.checkInDone;
      if (expected > 0 && total === expected) return dateIso;
      if (expected > 0 && total > 0) return dateIso;
    }
    if (total > 0) return dateIso;
  }

  return calendarToday;
}

function isEmmaTruthyFlag(v: unknown): boolean {
  if (v === true || v === 1) return true;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    return s === 'x' || s === 'true' || s === '1' || s === 'yes';
  }
  return false;
}

/** EMMA Status may arrive as 9, "9", or "09". */
export function normalizeEmmaReservationStatus(status: unknown): string | null {
  if (status == null || status === '') return null;
  const raw = String(status).trim();
  if (/^\d+$/.test(raw)) return String(parseInt(raw, 10)).padStart(2, '0');
  return raw;
}

function isInHouseEmmaStatus(status: unknown): boolean {
  const norm = normalizeEmmaReservationStatus(status);
  if (!norm) return false;
  return (INHOUSE_STATUS_CODES as readonly string[]).includes(norm);
}

export type ReservationUpsertRow = {
  hotelId: string;
  reservationId: string;
  arrivalDate: Date;
  departureDate: Date;
  roomId: string | null;
  checkIn: boolean;
  checkOut: boolean;
  checkInQueue: boolean;
  nightsStay: number | null;
  roomType: string | null;
  mealPlan: string | null;
  tier: string | null;
  numPax: number | null;
  sensitiveEnc: string;
  syncedAt: Date;
};

/**
 * EMMA did not hand out a list. Not the same as an empty one.
 * `reason` must not hold the content of a list: the message is stored and logged.
 */
class EmmaListError extends Error {
  constructor(label: string, reason: string) {
    super(`EMMA list ${label} not readable (${reason})`);
  }
}

/** Null instead of the rows when EMMA does not hand out this list. */
async function rowsOrNull(
  list: Promise<Record<string, unknown>[]>,
): Promise<Record<string, unknown>[] | null> {
  try {
    return await list;
  } catch (err) {
    if (!(err instanceof EmmaListError)) throw err;
    log.warn(`[Reservations] ${err.message}`);
    return null;
  }
}

/**
 * The rows of the one list in this batch answer. EMMA answers the batch itself with success even
 * when the list in it failed; read as "no rows", that would take today's arrivals off every list.
 */
function listRows(raw: string, label: string): Record<string, unknown>[] {
  const part = parseODataBatchResponse(raw)[0];
  if (!part) throw new EmmaListError(label, 'no answer');
  if (part.status < 200 || part.status >= 300) {
    throw new EmmaListError(label, `HTTP ${part.status}: ${part.body.slice(0, 200)}`);
  }
  let parsed: { d?: { results?: unknown }; value?: unknown } | null = null;
  try {
    parsed = JSON.parse(part.body);
  } catch {
    /* cut off or not JSON */
  }
  if (!Array.isArray(parsed?.d?.results) && !Array.isArray(parsed?.value)) {
    throw new EmmaListError(label, 'not a list');
  }
  return parseODataResultsJson(part.body);
}

export async function fetchEmmaReservationsForTab(
  jar: EmmaCookieJar,
  baseUrl: string,
  hotelId: string,
  sapClient: string,
  tab: CheckInDateTab | 'inhouse',
  arrivalDateIso: string,
  csrfToken: string,
  debug?: EmmaSyncDebug,
): Promise<Record<string, unknown>[]> {
  const pageSize = tab === 'arrivals' || tab === 'checkInsDone' ? 999 : 500;
  const all: Record<string, unknown>[] = [];

  for (let skip = 0; skip < 10_000; skip += pageSize) {
    const path = reservationListBatchPath(hotelId, sapClient, tab, arrivalDateIso, skip, pageSize);
    const filterTab =
      tab === 'inhouse' ? 'InHouse' : CHECKIN_TAB_FILTER_LABEL[tab as CheckInDateTab];
    const { body, contentType } = buildODataBatchBody([{ path, checkInApp: true }], csrfToken);
    const raw = await emmaHttpPostBatch(
      jar,
      baseUrl,
      EMMA_ODATA_RSRVS_SRV,
      sapClient,
      csrfToken,
      body,
      contentType,
      {
        label: `reservations.${tab}`,
        debug,
        parts: [{ path, checkInApp: true }],
        tmsFioriApp: 'CheckIn',
        tmsFilterTab: filterTab,
      },
    );
    const batch = listRows(raw, tab);
    all.push(...batch);
    if (batch.length < pageSize) break;
  }

  return all;
}

/** EMMA Search Reservations In House list (openinhouse.com.har). */
async function fetchEmmaInHouseListPages(
  jar: EmmaCookieJar,
  baseUrl: string,
  sapClient: string,
  csrfToken: string,
  pathForPage: (skip: number, top: number) => string,
  label: string,
  debug?: EmmaSyncDebug,
): Promise<Record<string, unknown>[]> {
  const pageSize = 500;
  const all: Record<string, unknown>[] = [];
  const partSpec = {
    tmsFioriApp: EMMA_FIORI_APP_RESERVATIONS,
    tmsFilterTab: 'InHouse',
  };

  for (let skip = 0; skip < 10_000; skip += pageSize) {
    const path = pathForPage(skip, pageSize);
    const { body, contentType } = buildODataBatchBody([{ path, ...partSpec }], csrfToken);
    const raw = await emmaHttpPostBatch(
      jar,
      baseUrl,
      EMMA_ODATA_RSRVS_SRV,
      sapClient,
      csrfToken,
      body,
      contentType,
      {
        label,
        debug,
        parts: [{ path, ...partSpec }],
        tmsFioriApp: EMMA_FIORI_APP_RESERVATIONS,
        tmsFilterTab: 'InHouse',
      },
    );
    const batch = listRows(raw, label);
    all.push(...batch);
    if (batch.length < pageSize) break;
  }

  return all;
}

export async function fetchEmmaInHouseList(
  jar: EmmaCookieJar,
  baseUrl: string,
  hotelId: string,
  sapClient: string,
  csrfToken: string,
  debug?: EmmaSyncDebug,
): Promise<Record<string, unknown>[]> {
  const sources = [
    { label: 'reservations.inhouse-list', path: inHouseListBatchPath },
    { label: 'reservations.inhouse-list.status', path: inHouseStatusListBatchPath },
    { label: 'reservations.inhouse-list.fallback', path: inHouseCheckInFallbackBatchPath },
  ];
  let missing = false;
  for (const { label, path } of sources) {
    const rows = await rowsOrNull(
      fetchEmmaInHouseListPages(
        jar,
        baseUrl,
        sapClient,
        csrfToken,
        (skip, top) => path(hotelId, sapClient, skip, top),
        label,
        debug,
      ),
    );
    if (rows && rows.length > 0) return rows;
    if (rows) log.warn(`[Reservations] ${label} returned 0 rows`);
    else missing = true;
  }
  // Nobody in the house only counts when every list says so.
  if (missing) throw new EmmaListError('reservations.inhouse-list', 'some of its lists failed, the others are empty');
  return [];
}

export async function fetchEmmaHotelOverview(
  jar: EmmaCookieJar,
  baseUrl: string,
  hotelId: string,
  sapClient: string,
  csrfToken: string,
  debug?: EmmaSyncDebug,
): Promise<EmmaHotelOverview | null> {
  const path = hotelOverviewBatchPath(hotelId, sapClient);
  const { body, contentType } = buildODataBatchBody([{ path, checkInApp: true }], csrfToken);
  const raw = await emmaHttpPostBatch(
    jar,
    baseUrl,
    EMMA_ODATA_HOTEL_SRV,
    sapClient,
    csrfToken,
    body,
    contentType,
    {
      label: 'reservations.hotelOverview',
      debug,
      parts: [{ path, checkInApp: true }],
      tmsFioriApp: 'CheckIn',
    },
  );
  const parts = parseODataBatchResponse(raw);
  for (const part of parts) {
    if (part.status < 200 || part.status >= 300) continue;
    try {
      const parsed = JSON.parse(part.body) as { d?: Record<string, unknown> };
      const d = parsed.d;
      if (!d) continue;
      const num = (k: string) => parseInt(String(d[k] ?? '0'), 10) || 0;
      return {
        hotelId,
        checkInDone: num('CheckInDone'),
        checkInQueue: num('CheckInQueue'),
        checkInPending: num('CheckInPending'),
        arrivals: num('Arrivals'),
        checkOutDone: num('CheckOutDone'),
        checkOutToday: num('CheckOutToday'),
        inHouse: num('InHouse'),
        departures: num('Departures'),
      };
    } catch {
      /* next part */
    }
  }
  return null;
}

/**
 * HotelOverview.InHouse can be 0 while guests are in the house; the In House
 * report counted per room is what the reception means. If the report cannot
 * be read, EMMA's own number stays.
 */
async function withInHouseRoomCount(
  jar: EmmaCookieJar,
  baseUrl: string,
  hotelId: string,
  sapClient: string,
  overview: EmmaHotelOverview | null,
  debug?: EmmaSyncDebug,
): Promise<EmmaHotelOverview | null> {
  try {
    const count = await fetchEmmaInHouseRoomCount(jar, baseUrl, { hotelId, sapClient, debug });
    log.log(
      `[Reservations] in-house report ${count.dateIso}: rooms=${count.rooms} guestRows=${count.guestRows} (HotelOverview.InHouse=${overview?.inHouse ?? 'n/a'})`,
    );
    return {
      ...(overview ?? {
        hotelId,
        checkInDone: 0,
        checkInQueue: 0,
        checkInPending: 0,
        arrivals: 0,
        checkOutDone: 0,
        checkOutToday: 0,
        departures: 0,
      }),
      inHouse: count.rooms,
    };
  } catch (err) {
    log.warn(`[Reservations] in-house report failed, keeping HotelOverview.InHouse: ${(err as Error).message}`);
    return overview;
  }
}

export function mapEmmaReservationRowToUpsert(
  row: Record<string, unknown>,
  cipher: SecretCipherService,
  syncedAt: Date,
  inHouseSourceIds: ReadonlySet<string> = new Set(),
): ReservationUpsertRow | null {
  const hotelId = String(row.HotelId ?? '').trim();
  const reservationId = String(row.ReservationId ?? '').trim();
  if (!hotelId || !reservationId) return null;

  const arrivalDate = parseEmmaDateOnly(row.ArrivalDate);
  const departureDate = parseEmmaDateOnly(row.DepartureDate);
  if (!arrivalDate || !departureDate) return null;

  const numPax1 = row.NumPax1 ?? row.TotalPax;
  let numPax: number | null = null;
  if (typeof numPax1 === 'number') numPax = numPax1;
  else if (numPax1 != null) {
    const n = parseInt(String(numPax1), 10);
    if (Number.isFinite(n)) numPax = n;
  }

  const roomRaw = row.RoomId;
  const roomId =
    roomRaw != null && String(roomRaw).trim() !== ''
      ? normalizeEmmaRoomNumber(String(roomRaw).trim())
      : null;

  const fromInHouseSource = inHouseSourceIds.has(reservationId);

  const sensitive = buildSensitivePayload(row, log);

  return {
    hotelId,
    reservationId,
    arrivalDate,
    departureDate,
    roomId,
    // The status alone does not say it: a confirmed arrival (03) counts among the in-house codes too.
    checkIn:
      fromInHouseSource ||
      (row.CheckIn != null ? isEmmaTruthyFlag(row.CheckIn) : isInHouseEmmaStatus(row.Status)),
    checkOut: isEmmaTruthyFlag(row.CheckOut),
    checkInQueue: isEmmaTruthyFlag(row.CheckInQueue),
    nightsStay:
      typeof row.NightsStay === 'number'
        ? row.NightsStay
        : parseInt(String(row.NightsStay ?? ''), 10) || null,
    roomType: row.RoomType != null ? String(row.RoomType) : null,
    mealPlan: row.MealPlan != null ? String(row.MealPlan) : null,
    tier: row.Tier != null ? String(row.Tier) : null,
    numPax,
    sensitiveEnc: encryptSensitivePayload(cipher, sensitive),
    syncedAt,
  };
}

export async function syncEmmaReservationsFromJar(
  jar: EmmaCookieJar,
  baseUrl: string,
  cipher: SecretCipherService,
  opts: {
    hotelId?: string;
    sapClient?: string;
    arrivalDateIso?: string;
    debug?: EmmaSyncDebug;
  } = {},
): Promise<{
  rows: ReservationUpsertRow[];
  membership: EmmaCheckInTabMembership;
  result: EmmaReservationSyncResult;
}> {
  const hotelId = opts.hotelId?.trim() || EMMA_DEFAULT_HOTEL_ID;
  const sapClient = opts.sapClient?.trim() || EMMA_DEFAULT_SAP_CLIENT;
  const syncedAt = new Date();

  const csrfRsrvs = await emmaHttpFetchCsrfToken(jar, baseUrl, sapClient, EMMA_ODATA_RSRVS_SRV);
  const csrfHotel = await emmaHttpFetchCsrfToken(jar, baseUrl, sapClient, EMMA_ODATA_HOTEL_SRV);

  const overview = await fetchEmmaHotelOverview(
    jar,
    baseUrl,
    hotelId,
    sapClient,
    csrfHotel,
    opts.debug,
  );

  const checkInBusinessDateIso =
    opts.arrivalDateIso?.trim() ||
    (await resolveEmmaCheckInDateIso(
      jar,
      baseUrl,
      hotelId,
      sapClient,
      csrfRsrvs,
      overview,
      opts.debug,
    ));

  const checkInTabs: CheckInDateTab[] = ['arrivals', 'queue', 'checkInsDone'];
  const tabCounts: Record<CheckInDateTab, number> = {
    arrivals: 0,
    queue: 0,
    checkInsDone: 0,
  };
  const merged = new Map<string, Record<string, unknown>>();
  const membership: EmmaCheckInTabMembership = {
    checkInBusinessDateIso,
    arrivalsReservationIds: [],
    queueReservationIds: null,
    checkInsDoneReservationIds: null,
  };
  const inHouseSourceIds = new Set<string>();

  for (const tab of checkInTabs) {
    const list = fetchEmmaReservationsForTab(
      jar,
      baseUrl,
      hotelId,
      sapClient,
      tab,
      checkInBusinessDateIso,
      csrfRsrvs,
      opts.debug,
    );
    // Without the arrivals there is no sync. The two smaller lists may be missing for once.
    const fetched = tab === 'arrivals' ? await list : await rowsOrNull(list);
    if (!fetched) continue;
    tabCounts[tab] = fetched.length;
    const ids: string[] = [];
    for (const row of fetched) {
      const id = String(row.ReservationId ?? '').trim();
      if (!id) continue;
      ids.push(id);
      const prev = merged.get(id);
      merged.set(id, prev ? { ...prev, ...row } : row);
    }
    membership[`${tab}ReservationIds`] = ids;
  }

  const inhouseFetched = await rowsOrNull(
    fetchEmmaReservationsForTab(
      jar,
      baseUrl,
      hotelId,
      sapClient,
      'inhouse',
      checkInBusinessDateIso,
      csrfRsrvs,
      opts.debug,
    ),
  );
  const inhouseTabCount = inhouseFetched?.length ?? 0;
  for (const row of inhouseFetched ?? []) {
    const id = String(row.ReservationId ?? '').trim();
    if (!id) continue;
    inHouseSourceIds.add(id);
    const prev = merged.get(id);
    merged.set(id, prev ? { ...prev, ...row } : row);
  }

  const inHouseList = await rowsOrNull(
    fetchEmmaInHouseList(jar, baseUrl, hotelId, sapClient, csrfRsrvs, opts.debug),
  );
  const inHouseRows = inHouseList ?? [];
  for (const row of inHouseRows) {
    const id = String(row.ReservationId ?? '').trim();
    if (!id) continue;
    inHouseSourceIds.add(id);
    const prev = merged.get(id);
    // Rows from the Search-Reservations In House list are in-house by definition.
    merged.set(id, prev ? { ...prev, ...row, CheckIn: true } : { ...row, CheckIn: true });
  }
  // One of the two is enough for the guests in the house, but an empty house needs both.
  if (inHouseSourceIds.size === 0 && (!inhouseFetched || !inHouseList)) {
    throw new EmmaListError('inhouse', 'no list with guests in the house');
  }

  const overviewAfterSync = await withInHouseRoomCount(jar, baseUrl, hotelId, sapClient, overview, opts.debug);

  const rows: ReservationUpsertRow[] = [];
  let skipped = 0;
  for (const row of merged.values()) {
    const mapped = mapEmmaReservationRowToUpsert(row, cipher, syncedAt, inHouseSourceIds);
    if (mapped) rows.push(mapped);
    else skipped++;
  }
  if (skipped > 0) {
    log.warn(
      `[Reservations] skipped ${skipped}/${merged.size} merged rows (missing HotelId, ReservationId, or dates)`,
    );
  }

  const inHouseUpserted = rows.filter((r) => r.checkIn && !r.checkOut).length;
  log.log(
    `[Reservations] in-house sources=${inHouseSourceIds.size} upserted in-house=${inHouseUpserted}`,
  );

  const result: EmmaReservationSyncResult = {
    hotelId,
    syncedAt: syncedAt.toISOString(),
    checkInBusinessDateIso,
    tabs: { ...tabCounts, inhouse: inhouseTabCount },
    inhouseList: inHouseRows.length,
    totalRows: merged.size,
    upserted: rows.length,
    overview: overviewAfterSync,
  };

  log.log(
    `[Reservations] check-in business date=${checkInBusinessDateIso} arrivals=${tabCounts.arrivals} queue=${tabCounts.queue} checkInsDone=${tabCounts.checkInsDone} inhouse=${inhouseTabCount} inhouseList=${inHouseRows.length} unique=${merged.size}`,
  );

  return {
    rows,
    membership,
    result,
  };
}

export async function applyReservationUpserts(
  upsert: (row: ReservationUpsertRow) => Promise<void>,
  rows: ReservationUpsertRow[],
): Promise<number> {
  let n = 0;
  for (const row of rows) {
    await upsert(row);
    n++;
  }
  return n;
}
