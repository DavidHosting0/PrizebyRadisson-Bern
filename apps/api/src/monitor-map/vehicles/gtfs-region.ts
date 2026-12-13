import type { VehicleMode } from '@housekeeping/shared';
import { readCsv } from './csv';
import { listZipEntries, openZipEntry, type ZipEntry } from './zip-entries';

/**
 * Cuts the Swiss timetable (GTFS, about 130 MB zipped) down to the trips that run through the
 * Bern area. The result is small enough to keep in memory and is stored as JSON, so the big
 * file is processed only when opentransportdata.swiss publishes a new version (twice a week).
 */

export type Bbox = { minLat: number; maxLat: number; minLon: number; maxLon: number };

/** Bern with Köniz, Wabern, Bümpliz, Bremgarten, Zollikofen and Ostermundigen. */
export const REGION_BBOX: Bbox = { minLat: 46.905, maxLat: 46.995, minLon: 7.36, maxLon: 7.53 };

/** Slightly larger than the timetable area so trains leaving Bern are shown a bit longer. */
export const DISPLAY_BBOX: Bbox = {
  minLat: REGION_BBOX.minLat - 0.02,
  maxLat: REGION_BBOX.maxLat + 0.02,
  minLon: REGION_BBOX.minLon - 0.03,
  maxLon: REGION_BBOX.maxLon + 0.03,
};

/** Streets and tracks are loaded a little beyond what the map shows, so routes do not end at its edge. */
export const NETWORK_BBOX: Bbox = {
  minLat: DISPLAY_BBOX.minLat - 0.01,
  maxLat: DISPLAY_BBOX.maxLat + 0.01,
  minLon: DISPLAY_BBOX.minLon - 0.012,
  maxLon: DISPLAY_BBOX.maxLon + 0.012,
};

export function inBbox(b: Bbox, lat: number, lon: number): boolean {
  return lat >= b.minLat && lat <= b.maxLat && lon >= b.minLon && lon <= b.maxLon;
}

/** [stop index…], [stop_sequence…], [arrival, departure, arrival, departure…] in seconds after service-day start. */
export type RegionTrip = [
  tripId: string,
  routeIndex: number,
  serviceId: string,
  headsign: string,
  stops: number[],
  sequences: number[],
  times: number[],
];

export type RegionTimetable = {
  version: 1;
  source: { resourceId: string | null; fileName: string; feedVersion: string | null };
  builtAt: string;
  /** First day of the feed (YYYYMMDD) and number of days the service bitsets cover. */
  feedStart: string;
  days: number;
  /** Station = UIC number shared by all platforms of a stop; platform as signposted ("7", "A"). */
  stops: RegionStop[];
  routes: Array<[line: string, mode: VehicleMode, category: string, operator: string]>;
  /** Base64 bitset: bit i set = service runs on feedStart + i days. */
  services: Record<string, string>;
  trips: RegionTrip[];
};

export type RegionStop = [name: string, lat: number, lon: number, stopId: string, station?: string, platform?: string];

/**
 * UIC number of the station a stop (platform) belongs to: the "didok" column where the feed has
 * it, otherwise from the id ("8507000:0:5", or the SLOID "ch:1:sloid:7000:3:5" → 85 + 07000).
 */
export function stationKeyOf(stopId: string, didok?: string, parent?: string): string {
  if (didok && /^\d{7}$/.test(didok)) return didok;
  const source = parent || stopId;
  const uic = /^(?:Parent)?(\d{7})(?::|$)/.exec(source);
  if (uic) return uic[1];
  const sloid = /sloid:(\d+)/.exec(source);
  if (sloid) return `85${sloid[1].padStart(5, '0')}`;
  return source.replace(/^Parent/, '');
}

/** Station of a stop in the stored timetable (older files have no station column). */
export function stationOfStop(stop: RegionStop): string {
  return stop[4] ?? stationKeyOf(stop[3]);
}

export function modeOfRouteType(type: number): VehicleMode {
  if (type === 0 || (type >= 900 && type < 1000)) return 'tram';
  // 800–899 and 11 are trolleybuses (Bern has several), they drive on the streets like buses.
  if (type === 3 || type === 11 || (type >= 200 && type < 300) || (type >= 700 && type < 900)) return 'bus';
  if (type === 1 || type === 2 || (type >= 100 && type < 200) || (type >= 400 && type < 500)) return 'train';
  return 'other';
}

/** "13:05:00" or "25:10:00" (after midnight of the service day) in seconds; NaN when empty. */
export function gtfsSeconds(value: string): number {
  const m = /^(\d{1,3}):(\d{2}):(\d{2})$/.exec(value);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : NaN;
}

export function addDaysToKey(key: string, days: number): string {
  const d = new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(4, 6)) - 1, Number(key.slice(6, 8)) + days));
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function daysBetweenKeys(from: string, to: string): number {
  const t = (k: string) => Date.UTC(Number(k.slice(0, 4)), Number(k.slice(4, 6)) - 1, Number(k.slice(6, 8)));
  return Math.round((t(to) - t(from)) / 86_400_000);
}

type BuildLog = (message: string) => void;

export async function buildRegionTimetable(
  zipFile: string,
  source: { resourceId: string | null; fileName: string },
  bbox: Bbox = REGION_BBOX,
  log: BuildLog = () => undefined,
): Promise<RegionTimetable> {
  const entries = new Map((await listZipEntries(zipFile)).map((e) => [e.name, e]));
  const entry = (name: string): ZipEntry => {
    const e = entries.get(name);
    if (!e) throw new Error(`${name} fehlt im Fahrplan.`);
    return e;
  };
  const read = async (name: string, onRow: Parameters<typeof readCsv>[1]) =>
    readCsv(await openZipEntry(zipFile, entry(name)), onRow);

  // Feed period.
  let feedStart = '';
  let feedEnd = '';
  let feedVersion: string | null = null;
  if (entries.has('feed_info.txt')) {
    await read('feed_info.txt', (f, c) => {
      feedStart = f[c.feed_start_date] ?? '';
      feedEnd = f[c.feed_end_date] ?? '';
      feedVersion = f[c.feed_version] || null;
    });
  }

  const agencies = new Map<string, string>();
  await read('agency.txt', (f, c) => agencies.set(f[c.agency_id], f[c.agency_name]));

  // All stops: neighbours just outside the area are needed so trains can drive off the map.
  const stopPos = new Map<string, [name: string, lat: number, lon: number, station: string, platform: string]>();
  const inRegion = new Set<string>();
  await read('stops.txt', (f, c) => {
    const lat = Number(f[c.stop_lat]);
    const lon = Number(f[c.stop_lon]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    const id = f[c.stop_id];
    const station = stationKeyOf(id, c.didok != null ? f[c.didok] : undefined, c.parent_station != null ? f[c.parent_station] : undefined);
    stopPos.set(id, [f[c.stop_name], lat, lon, station, c.platform_code != null ? (f[c.platform_code] ?? '').trim() : '']);
    if (inBbox(bbox, lat, lon)) inRegion.add(id);
  });
  log(`Haltestellen: ${stopPos.size}, davon ${inRegion.size} in der Region`);

  // Frequency-based trips have no fixed times; there are only a few (lifts, shuttles).
  const frequencyTrips = new Set<string>();
  if (entries.has('frequencies.txt')) await read('frequencies.txt', (f, c) => frequencyTrips.add(f[c.trip_id]));

  // stop_times.txt is grouped by trip: keep the stretch inside the area plus one stop either side.
  type Row = { stop: string; seq: number; arr: number; dep: number };
  const kept = new Map<string, Row[]>();
  let currentTrip = '';
  let rows: Row[] = [];
  const flush = () => {
    if (!currentTrip || rows.length < 2 || frequencyTrips.has(currentTrip)) return;
    let first = -1;
    let last = -1;
    for (let i = 0; i < rows.length; i++) {
      if (inRegion.has(rows[i].stop)) {
        if (first < 0) first = i;
        last = i;
      }
    }
    if (first < 0) return;
    rows.sort((a, b) => a.seq - b.seq);
    const slice = rows.slice(Math.max(0, first - 1), Math.min(rows.length, last + 2));
    if (slice.length < 2) return;
    const before = kept.get(currentTrip);
    kept.set(currentTrip, before ? [...before, ...slice].sort((a, b) => a.seq - b.seq) : slice);
  };
  const stopTimeRows = await read('stop_times.txt', (f, c) => {
    const trip = f[c.trip_id];
    if (trip !== currentTrip) {
      flush();
      currentTrip = trip;
      rows = [];
    }
    let arr = gtfsSeconds(f[c.arrival_time]);
    let dep = gtfsSeconds(f[c.departure_time]);
    if (Number.isNaN(arr)) arr = dep;
    if (Number.isNaN(dep)) dep = arr;
    if (Number.isNaN(arr)) return;
    rows.push({ stop: f[c.stop_id], seq: Number(f[c.stop_sequence]), arr, dep });
  });
  flush();
  log(`Haltezeiten: ${stopTimeRows}, Fahrten in der Region: ${kept.size}`);

  // Trips → route, service, headsign.
  const tripInfo = new Map<string, { route: string; service: string; headsign: string }>();
  await read('trips.txt', (f, c) => {
    const id = f[c.trip_id];
    if (kept.has(id)) tripInfo.set(id, { route: f[c.route_id], service: f[c.service_id], headsign: f[c.trip_headsign] ?? '' });
  });

  const usedRoutes = new Set([...tripInfo.values()].map((t) => t.route));
  const routeRows = new Map<string, [string, VehicleMode, string, string]>();
  await read('routes.txt', (f, c) => {
    const id = f[c.route_id];
    if (!usedRoutes.has(id)) return;
    const mode = modeOfRouteType(Number(f[c.route_type]));
    // Lifts, funiculars and boats are not what the reception looks for.
    if (mode === 'other') return;
    const line = (f[c.route_short_name] || f[c.route_long_name] || f[c.route_desc] || '').trim();
    routeRows.set(id, [line, mode, (f[c.route_desc] ?? '').trim(), agencies.get(f[c.agency_id]) ?? '']);
  });

  // Service calendars as one bit per day of the feed.
  const usedServices = new Set([...tripInfo.values()].map((t) => t.service));
  if (!feedStart || !feedEnd) {
    await read('calendar.txt', (f, c) => {
      if (!feedStart || f[c.start_date] < feedStart) feedStart = f[c.start_date];
      if (!feedEnd || f[c.end_date] > feedEnd) feedEnd = f[c.end_date];
    });
  }
  const days = daysBetweenKeys(feedStart, feedEnd) + 1;
  const bits = new Map<string, Uint8Array>();
  const bitsFor = (service: string) => {
    let b = bits.get(service);
    if (!b) bits.set(service, (b = new Uint8Array(Math.ceil(days / 8))));
    return b;
  };
  const startWeekday = new Date(
    Date.UTC(Number(feedStart.slice(0, 4)), Number(feedStart.slice(4, 6)) - 1, Number(feedStart.slice(6, 8))),
  ).getUTCDay();
  const weekdayCols = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  await read('calendar.txt', (f, c) => {
    const service = f[c.service_id];
    if (!usedServices.has(service)) return;
    const b = bitsFor(service);
    const from = Math.max(0, daysBetweenKeys(feedStart, f[c.start_date]));
    const to = Math.min(days - 1, daysBetweenKeys(feedStart, f[c.end_date]));
    for (let i = from; i <= to; i++) {
      if (f[c[weekdayCols[(startWeekday + i) % 7]]] === '1') b[i >> 3] |= 1 << (i & 7);
    }
  });
  if (entries.has('calendar_dates.txt')) {
    await read('calendar_dates.txt', (f, c) => {
      const service = f[c.service_id];
      if (!usedServices.has(service)) return;
      const i = daysBetweenKeys(feedStart, f[c.date]);
      if (i < 0 || i >= days) return;
      const b = bitsFor(service);
      if (f[c.exception_type] === '1') b[i >> 3] |= 1 << (i & 7);
      else b[i >> 3] &= ~(1 << (i & 7));
    });
  }

  // Compact output with indexes into stop and route lists.
  const stopIndex = new Map<string, number>();
  const stops: RegionTimetable['stops'] = [];
  const routeIndex = new Map<string, number>();
  const routes: RegionTimetable['routes'] = [];
  const trips: RegionTrip[] = [];
  for (const [tripId, tripRows] of kept) {
    const info = tripInfo.get(tripId);
    const route = info && routeRows.get(info.route);
    if (!info || !route) continue;
    let ri = routeIndex.get(info.route);
    if (ri === undefined) {
      ri = routes.push(route) - 1;
      routeIndex.set(info.route, ri);
    }
    const stopIdx: number[] = [];
    const seqs: number[] = [];
    const times: number[] = [];
    for (const r of tripRows) {
      let si = stopIndex.get(r.stop);
      if (si === undefined) {
        const pos = stopPos.get(r.stop);
        if (!pos) continue;
        const stop: RegionStop = [pos[0], Math.round(pos[1] * 1e6) / 1e6, Math.round(pos[2] * 1e6) / 1e6, r.stop, pos[3]];
        if (pos[4]) stop.push(pos[4]);
        si = stops.push(stop) - 1;
        stopIndex.set(r.stop, si);
      }
      stopIdx.push(si);
      seqs.push(r.seq);
      times.push(r.arr, r.dep);
    }
    if (stopIdx.length >= 2) trips.push([tripId, ri, info.service, info.headsign, stopIdx, seqs, times]);
  }
  const services: Record<string, string> = {};
  for (const [service, b] of bits) services[service] = Buffer.from(b).toString('base64');

  log(`Ergebnis: ${trips.length} Fahrten, ${stops.length} Haltestellen, ${routes.length} Linien`);
  return {
    version: 1,
    source: { ...source, feedVersion },
    builtAt: new Date().toISOString(),
    feedStart,
    days,
    stops,
    routes,
    services,
    trips,
  };
}
