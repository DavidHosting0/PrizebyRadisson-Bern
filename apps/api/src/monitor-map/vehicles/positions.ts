import { positionAlongPath, type MonitorMapVehicle, type VehiclePathPoint } from '@housekeeping/shared';
import { addDaysToKey, daysBetweenKeys, inBbox, type Bbox, type RegionTimetable, type RegionTrip } from './gtfs-region';
import type { RtStopUpdate, RtTrip } from './gtfs-rt';
import { shortDestination } from '../transit/stationboard';

/**
 * Where is each bus, tram and train right now? From the timetable plus the latest delay:
 * between two stops the vehicle moves on a straight line, at a stop it waits until departure.
 * The positions are estimates; the real-time feed only reports times at stops, no GPS.
 */

const ZONE = 'Europe/Zurich';
const zoneParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function zurichParts(ms: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of zoneParts.formatToParts(new Date(ms))) if (p.type !== 'literal') out[p.type] = Number(p.value);
  return out;
}

/** Calendar day in Bern as YYYYMMDD. */
export function zurichDateKey(ms: number): string {
  const p = zurichParts(ms);
  return `${p.year}${String(p.month).padStart(2, '0')}${String(p.day).padStart(2, '0')}`;
}

/** GTFS times count from "noon minus 12 hours" of the service day (right on DST days too). */
export function serviceDayStartMs(dateKey: string): number {
  const noonUtc = Date.UTC(Number(dateKey.slice(0, 4)), Number(dateKey.slice(4, 6)) - 1, Number(dateKey.slice(6, 8)), 12);
  const p = zurichParts(noonUtc);
  const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - noonUtc;
  return noonUtc - offset - 12 * 3_600_000;
}

/** Wraps the region timetable with quick lookups for one day. */
export class RegionIndex {
  private readonly serviceBits = new Map<string, Buffer>();
  private readonly activeCache = new Map<string, number[]>();
  readonly tripIds: Set<string>;

  constructor(readonly region: RegionTimetable) {
    for (const [id, b64] of Object.entries(region.services)) this.serviceBits.set(id, Buffer.from(b64, 'base64'));
    this.tripIds = new Set(region.trips.map((t) => t[0]));
  }

  /** False once the day lies after the end of the timetable: time to load the next one. */
  covers(dateKey: string): boolean {
    const i = daysBetweenKeys(this.region.feedStart, dateKey);
    return i >= 0 && i < this.region.days;
  }

  runsOn(serviceId: string, dateKey: string): boolean {
    const i = daysBetweenKeys(this.region.feedStart, dateKey);
    const bits = this.serviceBits.get(serviceId);
    if (!bits || i < 0 || i >= this.region.days) return false;
    return (bits[i >> 3] & (1 << (i & 7))) !== 0;
  }

  /** Indexes of the trips that run on a service day. */
  tripsOn(dateKey: string): number[] {
    let list = this.activeCache.get(dateKey);
    if (!list) {
      list = [];
      this.region.trips.forEach((t, i) => {
        if (this.runsOn(t[2], dateKey)) list!.push(i);
      });
      if (this.activeCache.size > 3) this.activeCache.clear();
      this.activeCache.set(dateKey, list);
    }
    return list;
  }
}

/**
 * Delay in seconds at every stop of a trip. A reported delay holds for the following stops
 * until the next report (as GTFS-RT defines); stops before the first report take its value.
 */
export function stopDelays(
  trip: RegionTrip,
  stopIds: (index: number) => string,
  rt: RtTrip,
  baseMs: number,
): { arr: number[]; dep: number[] } {
  const [, , , , stops, seqs, times] = trip;
  const n = stops.length;
  const arr: Array<number | null> = new Array(n).fill(null);
  const dep: Array<number | null> = new Array(n).fill(null);
  const baseSec = baseMs / 1000;
  const findRow = (u: RtStopUpdate, from: number): number => {
    if (u.seq != null) return seqs.indexOf(u.seq);
    if (u.stopId) {
      for (let i = from; i < n; i++) if (stopIds(stops[i]) === u.stopId) return i;
    }
    return -1;
  };
  let cursor = 0;
  for (const u of rt.updates) {
    const i = findRow(u, cursor);
    if (i < 0) continue;
    cursor = i;
    const a = u.arrDelay ?? (u.arrTime != null ? u.arrTime - (baseSec + times[2 * i]) : null);
    const d = u.depDelay ?? (u.depTime != null ? u.depTime - (baseSec + times[2 * i + 1]) : null);
    arr[i] = a ?? d;
    dep[i] = d ?? a;
  }
  let current: number | null = null;
  for (let i = 0; i < n; i++) {
    if (arr[i] == null) arr[i] = current;
    if (dep[i] == null) dep[i] = arr[i];
    current = dep[i];
  }
  const first = arr.find((v) => v != null) ?? rt.delay ?? 0;
  return {
    arr: arr.map((v) => v ?? first),
    dep: dep.map((v) => v ?? first),
  };
}

export type ComputeOptions = {
  /** How far ahead the path reaches; a bit more than the client's refresh interval. */
  horizonMs: number;
  /** Vehicles whose current position lies outside are left out. */
  displayBbox: Bbox;
  /** Show a vehicle this long before it leaves its first stop. */
  beforeStartMs?: number;
};

/** "IC1" → "IC 1", "S1" stays, trams and buses show the number only. */
export function displayLine(line: string, category: string, mode: string): string {
  if (mode !== 'train') return line;
  const m = /^([A-Z]+)\s?(\d+.*)$/.exec(line);
  if (!m) return line;
  return ['S', 'SN', 'R'].includes(m[1]) ? `${m[1]}${m[2]}` : `${m[1]} ${m[2]}`;
}

export function computeVehicles(
  index: RegionIndex,
  now: number,
  realtime: Map<string, RtTrip> | null,
  options: ComputeOptions,
): MonitorMapVehicle[] {
  const { region } = index;
  const beforeStart = options.beforeStartMs ?? 60_000;
  const today = zurichDateKey(now);
  const out: MonitorMapVehicle[] = [];
  // Trips after midnight belong to the previous service day.
  for (const day of [addDaysToKey(today, -1), today]) {
    const base = serviceDayStartMs(day);
    for (const ti of index.tripsOn(day)) {
      const trip = region.trips[ti];
      const [tripId, routeIndex, , headsign, stops, , times] = trip;
      const n = stops.length;
      // Quick skip with an allowance of one hour for delays.
      if (now < base + times[1] * 1000 - beforeStart - 3_600_000 || now > base + times[2 * n - 2] * 1000 + 3_600_000) {
        continue;
      }
      const rt = realtime?.get(`${tripId}|${day}`) ?? realtime?.get(tripId) ?? null;
      if (rt?.canceled) continue;
      const delays = rt ? stopDelays(trip, (s) => region.stops[s][3], rt, base) : null;

      // Absolute times, kept in order even when delays shrink a stop.
      const points: VehiclePathPoint[] = [];
      const arrAt: number[] = [];
      let last = -Infinity;
      for (let i = 0; i < n; i++) {
        const a = Math.max(last, base + (times[2 * i] + (delays?.arr[i] ?? 0)) * 1000);
        const d = Math.max(a, base + (times[2 * i + 1] + (delays?.dep[i] ?? 0)) * 1000);
        const [, lat, lon] = region.stops[stops[i]];
        arrAt.push(a);
        points.push([lon, lat, a]);
        if (d > a) points.push([lon, lat, d]);
        last = d;
      }
      const startsAt = points[0][2];
      const endsAt = arrAt[n - 1];
      if (now < startsAt - beforeStart || now >= endsAt) continue;

      const [lon, lat] = positionAlongPath(points, now);
      if (!inBbox(options.displayBbox, lat, lon)) continue;
      const path: VehiclePathPoint[] = [[Math.round(lon * 1e6) / 1e6, Math.round(lat * 1e6) / 1e6, now]];
      for (const p of points) {
        if (p[2] <= now) continue;
        path.push(p);
        if (p[2] > now + options.horizonMs) break;
      }

      const next = arrAt.findIndex((a) => a > now);
      const [line, mode, category, operator] = region.routes[routeIndex];
      // Trams and buses: "Bern, Viktoriaplatz" reads as "Viktoriaplatz" on a map of Bern.
      const short = (name: string) => (mode === 'train' ? name : shortDestination(name, 'bus'));
      out.push({
        id: `${tripId}|${day}`,
        line: displayLine(line, category, mode),
        mode,
        category,
        destination: short(headsign),
        operator,
        delayMinutes: delays && next >= 0 ? Math.round(delays.arr[next] / 60) : delays ? Math.round(delays.arr[n - 1] / 60) : null,
        nextStop: next >= 0 ? { name: short(region.stops[stops[next]][0]), at: new Date(arrAt[next]).toISOString() } : null,
        path,
        endsAt,
      });
    }
  }
  return out;
}
