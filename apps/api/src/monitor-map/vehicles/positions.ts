import type { MonitorMapVehicle, VehiclePathPoint } from '@housekeeping/shared';
import { addDaysToKey, daysBetweenKeys, inBbox, type Bbox, type RegionTimetable, type RegionTrip } from './gtfs-region';
import type { RtStopUpdate, RtTrip } from './gtfs-rt';
import { decodeShape, distanceM, shapeKey, stopPairs, type DecodedShape } from './route-shapes';
import { shortDestination } from '../transit/stationboard';

/**
 * Where is each bus, tram and train right now? From the timetable plus the latest delay:
 * between two stops the vehicle follows its route on streets or tracks (a straight line where
 * no route is known), speeding up after a stop and slowing down before the next; at a stop it
 * waits until departure. Estimates: the real-time feed only reports times at stops, no GPS.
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
  private shapeData: Record<string, number[]> = {};
  private readonly decoded = new Map<string, DecodedShape | null>();

  constructor(readonly region: RegionTimetable) {
    for (const [id, b64] of Object.entries(region.services)) this.serviceBits.set(id, Buffer.from(b64, 'base64'));
    this.tripIds = new Set(region.trips.map((t) => t[0]));
  }

  /** Routes on streets and tracks, from the shapes file ("mode|stopA|stopB" → encoded points). */
  setShapes(shapes: Record<string, number[]>) {
    this.shapeData = shapes;
    this.decoded.clear();
  }

  /** Pairs of stops without a computed route yet (0 once the shapes file matches the timetable). */
  missingShapes(): number {
    let missing = 0;
    for (const key of stopPairs(this.region).keys()) if (!(key in this.shapeData)) missing++;
    return missing;
  }

  /** Route from stop i to stop i+1 of a trip, or null where none is known (straight line). */
  segmentShape(trip: RegionTrip, i: number): DecodedShape | null {
    const mode = this.region.routes[trip[1]][1];
    const key = shapeKey(mode, this.region.stops[trip[4][i]][3], this.region.stops[trip[4][i + 1]][3]);
    let shape = this.decoded.get(key);
    if (shape === undefined) {
      const encoded = this.shapeData[key];
      shape = encoded && encoded.length >= 4 ? decodeShape(encoded) : null;
      this.decoded.set(key, shape);
    }
    return shape;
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

/** Share of each end of a stretch spent speeding up or slowing down. */
const ACCEL = 0.2;
const VMAX = 1 / (1 - ACCEL);
const ACCEL_SHARE = (VMAX * ACCEL) / 2;
/** Extra moments within a stretch, so the gentle start and stop survive straight-line drawing. */
const EASE_STEPS = [0.07, 0.14, ACCEL, 1 - ACCEL, 0.86, 0.93];
/** Stops served in the same minute: the hop gets a share of the next real interval instead of zero time. */
const MIN_HOP_MS = 20_000;

/** Share of the distance covered after a share of the time (speed up, cruise, slow down). */
export function easeDistance(tau: number): number {
  if (tau <= 0) return 0;
  if (tau >= 1) return 1;
  if (tau < ACCEL) return (VMAX * tau * tau) / (2 * ACCEL);
  if (tau <= 1 - ACCEL) return VMAX * (tau - ACCEL / 2);
  const r = 1 - tau;
  return 1 - (VMAX * r * r) / (2 * ACCEL);
}

/** Inverse of easeDistance: share of the time at which a share of the distance is reached. */
export function easeTime(share: number): number {
  if (share <= 0) return 0;
  if (share >= 1) return 1;
  if (share <= ACCEL_SHARE) return Math.sqrt((2 * ACCEL * share) / VMAX);
  if (share <= 1 - ACCEL_SHARE) return share / VMAX + ACCEL / 2;
  return 1 - Math.sqrt((2 * ACCEL * (1 - share)) / VMAX);
}

function straightShape(a: [string, number, number, string], b: [string, number, number, string]): DecodedShape {
  const length = distanceM(a[1], a[2], b[1], b[2]);
  return {
    lon: Float64Array.of(a[2], b[2]),
    lat: Float64Array.of(a[1], b[1]),
    cum: Float64Array.of(0, length),
    length,
  };
}

export function pointAtDistance(shape: DecodedShape, d: number): [number, number] {
  const { lon, lat, cum } = shape;
  const n = cum.length;
  if (d <= 0 || n === 1) return [lon[0], lat[0]];
  if (d >= cum[n - 1]) return [lon[n - 1], lat[n - 1]];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  const f = cum[hi] > cum[lo] ? (d - cum[lo]) / (cum[hi] - cum[lo]) : 0;
  return [lon[lo] + (lon[hi] - lon[lo]) * f, lat[lo] + (lat[hi] - lat[lo]) * f];
}

/** Timed points from leaving one stop (excluded) to arriving at the next (included). */
export function stretchPoints(shape: DecodedShape, dep: number, arr: number): VehiclePathPoint[] {
  const n = shape.cum.length;
  const end: VehiclePathPoint = [shape.lon[n - 1], shape.lat[n - 1], arr];
  const span = arr - dep;
  if (span <= 0 || shape.length <= 0) return [end];
  const points: VehiclePathPoint[] = [];
  for (let k = 1; k < n - 1; k++) {
    points.push([shape.lon[k], shape.lat[k], dep + easeTime(shape.cum[k] / shape.length) * span]);
  }
  for (const tau of EASE_STEPS) {
    const [lon, lat] = pointAtDistance(shape, easeDistance(tau) * shape.length);
    points.push([lon, lat, dep + tau * span]);
  }
  points.sort((a, b) => a[2] - b[2]);
  points.push(end);
  return points;
}

export function positionInStretch(shape: DecodedShape, dep: number, arr: number, at: number): [number, number] {
  const tau = arr > dep ? (at - dep) / (arr - dep) : 1;
  return pointAtDistance(shape, easeDistance(tau) * shape.length);
}

/**
 * Times are whole minutes: neighbouring stops often share one. Spread such hops over the time to
 * the next later stop, by distance, so vehicles never jump.
 */
export function spreadSameMinute(arrAt: number[], depAt: number[], lengths: number[]) {
  const n = arrAt.length;
  let i = 0;
  while (i < n - 1) {
    if (arrAt[i + 1] - depAt[i] >= MIN_HOP_MS) {
      i++;
      continue;
    }
    let j = i + 1;
    while (j < n && arrAt[j] - depAt[i] < MIN_HOP_MS) j++;
    if (j >= n) break;
    const t0 = depAt[i];
    const t1 = arrAt[j];
    let total = 0;
    for (let k = i; k < j; k++) total += lengths[k];
    let covered = 0;
    for (let k = i + 1; k < j; k++) {
      covered += lengths[k - 1];
      const t = total > 0 ? t0 + ((t1 - t0) * covered) / total : t0 + ((t1 - t0) * (k - i)) / (j - i);
      arrAt[k] = t;
      depAt[k] = t;
    }
    i = j;
  }
}

const round6 = (v: number) => Math.round(v * 1e6) / 1e6;

export function computeVehicles(
  index: RegionIndex,
  now: number,
  realtime: Map<string, RtTrip> | null,
  options: ComputeOptions,
): MonitorMapVehicle[] {
  const { region } = index;
  const beforeStart = options.beforeStartMs ?? 60_000;
  const horizonEnd = now + options.horizonMs;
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
      const arrAt: number[] = [];
      const depAt: number[] = [];
      let last = -Infinity;
      for (let i = 0; i < n; i++) {
        const a = Math.max(last, base + (times[2 * i] + (delays?.arr[i] ?? 0)) * 1000);
        const d = Math.max(a, base + (times[2 * i + 1] + (delays?.dep[i] ?? 0)) * 1000);
        arrAt.push(a);
        depAt.push(d);
        last = d;
      }
      const endsAt = arrAt[n - 1];
      if (now < arrAt[0] - beforeStart || now >= endsAt) continue;

      const shapes: DecodedShape[] = [];
      for (let i = 0; i + 1 < n; i++) {
        shapes.push(index.segmentShape(trip, i) ?? straightShape(region.stops[stops[i]], region.stops[stops[i + 1]]));
      }
      spreadSameMinute(
        arrAt,
        depAt,
        shapes.map((s) => s.length),
      );

      // Where is it now: waiting at stop `at`, or on the stretch after stop `moving`?
      let atStop = -1;
      let moving = -1;
      for (let i = 0; i < n - 1; i++) {
        if (now < depAt[i]) {
          atStop = i;
          break;
        }
        if (now < arrAt[i + 1]) {
          moving = i;
          break;
        }
      }
      if (atStop < 0 && moving < 0) continue;
      // At a stop the vehicle stands where its route arrived (on the track beside the platform).
      const standPoint = (i: number): [number, number] => {
        const s = i > 0 ? shapes[i - 1] : shapes[0];
        const k = i > 0 ? s.lon.length - 1 : 0;
        return [s.lon[k], s.lat[k]];
      };
      const [lon, lat] =
        atStop >= 0 ? standPoint(atStop) : positionInStretch(shapes[moving], depAt[moving], arrAt[moving + 1], now);
      if (!inBbox(options.displayBbox, lat, lon)) continue;

      const path: VehiclePathPoint[] = [[lon, lat, now]];
      let stretch = atStop >= 0 ? atStop : moving;
      if (atStop >= 0) path.push([lon, lat, depAt[atStop]]);
      while (stretch < n - 1 && path[path.length - 1][2] <= horizonEnd) {
        for (const p of stretchPoints(shapes[stretch], depAt[stretch], arrAt[stretch + 1])) {
          if (p[2] <= now) continue;
          path.push(p);
          if (p[2] > horizonEnd) break;
        }
        const next = stretch + 1;
        if (path[path.length - 1][2] <= horizonEnd && depAt[next] > arrAt[next] && next < n - 1) {
          const [sl, sa] = standPoint(next);
          path.push([sl, sa, depAt[next]]);
        }
        stretch++;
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
        path: path.map(([x, y, t]) => [round6(x), round6(y), Math.round(t)]),
        endsAt,
      });
    }
  }
  return out;
}
