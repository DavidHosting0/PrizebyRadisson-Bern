import type { MonitorMapStation, StationDeparture, VehicleMode } from '@housekeeping/shared';
import { addDaysToKey, inBbox, stationOfStop, type Bbox } from './gtfs-region';
import type { RtTrip } from './gtfs-rt';
import { displayLine, serviceDayStartMs, stopDelays, zurichDateKey, type RegionIndex } from './positions';
import { shortDestination } from '../transit/stationboard';

/**
 * Stations and their departure boards, from the same timetable and delays as the moving
 * vehicles: the bus in the list is the bus on the map.
 */

export type StationEntry = {
  station: MonitorMapStation;
  /** Every stop of a trip here from which it leaves again: [trip index, position in the trip]. */
  visits: Array<[number, number]>;
};

const MODE_ORDER: VehicleMode[] = ['train', 'tram', 'bus', 'other'];
/** A bus stop with this many departures on a weekday counts as busy (shown one zoom step earlier). */
const BUSY_PER_DAY = 300;

const lineCompare = new Intl.Collator('de-CH', { numeric: true }).compare;

/**
 * Lines for the station's summary: some trains carry only their category ("IC", "S") or are
 * extra trains ("EXT"); they say nothing next to "IC 1" or "S3" and are left out there.
 */
function summaryLines(lines: Array<[string, VehicleMode]>): string[] {
  const names = lines.map(([l]) => l);
  return lines
    .filter(([l, mode]) => {
      if (mode !== 'train' || /\d/.test(l)) return true;
      if (l === 'EXT') return false;
      return !names.some((other) => other !== l && other.startsWith(l) && /^[\s\d]/.test(other.slice(l.length)));
    })
    .map(([l]) => l);
}

/** One entry per station (all platforms together), only stations inside `area` with departures. */
export function buildStations(index: RegionIndex, dateKey: string, area: Bbox): StationEntry[] {
  const { region } = index;
  type Group = {
    name: string;
    lat: number;
    lon: number;
    members: number;
    modes: Set<VehicleMode>;
    lines: Map<string, VehicleMode>;
    perDay: number;
    visits: Array<[number, number]>;
  };
  const groups = new Map<string, Group>();
  const keyOfStop = region.stops.map((stop) => {
    const key = stationOfStop(stop);
    let g = groups.get(key);
    if (!g) {
      g = { name: stop[0], lat: 0, lon: 0, members: 0, modes: new Set(), lines: new Map(), perDay: 0, visits: [] };
      groups.set(key, g);
    }
    g.lat += stop[1];
    g.lon += stop[2];
    g.members++;
    return key;
  });

  region.trips.forEach((trip, ti) => {
    const [, routeIndex, serviceId, , stops] = trip;
    const [line, mode, category] = region.routes[routeIndex];
    const runsToday = index.runsOn(serviceId, dateKey);
    // The last stop of a trip is only an arrival.
    for (let i = 0; i < stops.length - 1; i++) {
      const g = groups.get(keyOfStop[stops[i]])!;
      g.visits.push([ti, i]);
      g.modes.add(mode);
      g.lines.set(displayLine(line, category, mode), mode);
      if (runsToday) g.perDay++;
    }
  });

  const out: StationEntry[] = [];
  for (const [id, g] of groups) {
    if (g.visits.length === 0) continue;
    const lat = g.lat / g.members;
    const lon = g.lon / g.members;
    if (!inBbox(area, lat, lon)) continue;
    const modes = MODE_ORDER.filter((m) => g.modes.has(m));
    const lines = summaryLines(
      [...g.lines].sort((a, b) => MODE_ORDER.indexOf(a[1]) - MODE_ORDER.indexOf(b[1]) || lineCompare(a[0], b[0])),
    );
    out.push({
      station: {
        id,
        name: g.name,
        latitude: Math.round(lat * 1e6) / 1e6,
        longitude: Math.round(lon * 1e6) / 1e6,
        modes,
        lines,
        departures: g.perDay,
        tier: modes.includes('train') ? 0 : modes.includes('tram') || g.perDay >= BUSY_PER_DAY ? 1 : 2,
      },
      visits: g.visits,
    });
  }
  return out.sort((a, b) => a.station.tier - b.station.tier || a.station.name.localeCompare(b.station.name, 'de'));
}

export type BoardOptions = {
  /** Departures up to this far ahead … */
  horizonMs: number;
  /** … but at least this many, looking up to `maxAheadMs` ahead (quiet stops, nights). */
  minCount: number;
  maxAheadMs: number;
  limit: number;
};

const DEFAULT_BOARD: BoardOptions = { horizonMs: 2 * 3_600_000, minCount: 8, maxAheadMs: 8 * 3_600_000, limit: 30 };
/** Late trips are looked for up to this long after their planned departure. */
const MAX_DELAY_MS = 90 * 60_000;
/** A departure stays on the board until it has really left (a little after the expected time). */
const GRACE_MS = 30_000;

/** Next departures at a station, with delays and cancellations where the real-time feed has them. */
export function stationBoard(
  index: RegionIndex,
  entry: StationEntry,
  now: number,
  realtime: Map<string, RtTrip> | null,
  options: Partial<BoardOptions> = {},
): StationDeparture[] {
  const { horizonMs, minCount, maxAheadMs, limit } = { ...DEFAULT_BOARD, ...options };
  const { region } = index;
  const today = zurichDateKey(now);
  const found: Array<StationDeparture & { expected: number }> = [];
  const delaysCache = new Map<string, ReturnType<typeof stopDelays> | null>();

  // Trips after midnight belong to the previous service day; just before midnight the next day starts.
  for (const day of [addDaysToKey(today, -1), today, addDaysToKey(today, 1)]) {
    const base = serviceDayStartMs(day);
    for (const [ti, i] of entry.visits) {
      const trip = region.trips[ti];
      const [tripId, routeIndex, serviceId, headsign, stops, seqs, times] = trip;
      const planned = base + times[2 * i + 1] * 1000;
      if (planned < now - MAX_DELAY_MS || planned > now + maxAheadMs) continue;
      if (!index.runsOn(serviceId, day)) continue;

      const vehicleId = `${tripId}|${day}`;
      const rt = realtime?.get(vehicleId) ?? realtime?.get(tripId) ?? null;
      let delays = delaysCache.get(vehicleId);
      if (delays === undefined) {
        delays = rt && !rt.canceled ? stopDelays(trip, (s) => region.stops[s][3], rt, base) : null;
        delaysCache.set(vehicleId, delays);
      }
      const delaySec = delays ? delays.dep[i] : 0;
      const expected = planned + delaySec * 1000;
      if (expected < now - GRACE_MS) continue;
      const skipped = !!rt?.updates.some(
        (u) => u.skipped && (u.seq != null ? u.seq === seqs[i] : u.stopId === region.stops[stops[i]][3]),
      );

      const [line, mode, category, operator] = region.routes[routeIndex];
      const destination = headsign || region.stops[stops[stops.length - 1]][0];
      found.push({
        id: `${vehicleId}|${i}`,
        line: displayLine(line, category, mode),
        category,
        mode,
        destination: mode === 'train' ? destination : shortDestination(destination, 'bus'),
        scheduledAt: new Date(planned).toISOString(),
        expectedAt: rt ? new Date(expected).toISOString() : null,
        delayMinutes: rt && !rt.canceled ? Math.round(delaySec / 60) : null,
        platform: region.stops[stops[i]][5] ?? null,
        cancelled: !!rt?.canceled || skipped,
        occupancy: null,
        operator: operator || null,
        vehicleId,
        expected,
      });
    }
  }

  // By planned time with the delay beside it, as on the boards at the stop.
  found.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt) || a.line.localeCompare(b.line));
  const soon = found.filter((d) => d.expected <= now + horizonMs);
  const chosen = soon.length >= minCount ? soon : found.slice(0, minCount);
  return chosen.slice(0, limit).map(({ expected: _expected, ...d }) => d);
}
