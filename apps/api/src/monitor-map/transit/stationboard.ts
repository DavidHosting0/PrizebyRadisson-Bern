import {
  TRANSIT_DELAY_MINUTES,
  TRANSIT_MAJOR_DELAY_MINUTES,
  type TransitDeparture,
  type TransitMode,
  type TransitOccupancy,
  type TransitStop,
  type TransitStopStatus,
} from '@housekeeping/shared';

export type WatchedStop = {
  id: string;
  /** Short name for the map; the official one is "Bern, Bahnhof" etc. */
  name: string;
  mode: TransitMode;
  latitude: number;
  longitude: number;
  limit: number;
};

const SCHOENBURG: WatchedStop = {
  id: '8587484',
  name: 'Schönburg',
  mode: 'bus',
  latitude: 46.953583,
  longitude: 7.45731,
  limit: 16,
};

/**
 * The departures shown at the hotel: only the stop at the door, Schönburg (70 m). Since the
 * timetable of 13 December 2026 only bus 15 stops there (both directions), plus night bus M73.
 * Ids and positions from transport.opendata.ch /v1/locations around 46.953045, 7.457874.
 */
export const WATCHED_STOPS: WatchedStop[] = [SCHOENBURG];

/**
 * Stops whose position is known without a lookup: disruptions there are placed directly, and
 * a disruption naming one of them always counts as near the hotel.
 */
export const KNOWN_STOPS: WatchedStop[] = [
  { id: '8507000', name: 'Bern Bahnhof', mode: 'train', latitude: 46.948831, longitude: 7.439129, limit: 14 },
  { id: '8590021', name: 'Viktoriaplatz', mode: 'tram', latitude: 46.954988, longitude: 7.451247, limit: 12 },
  SCHOENBURG,
];

const STATIONBOARD_URL = 'https://transport.opendata.ch/v1/stationboard';

export function stationboardUrl(stop: WatchedStop): string {
  const url = new URL(STATIONBOARD_URL);
  url.searchParams.set('id', stop.id);
  url.searchParams.set('limit', String(stop.limit));
  url.searchParams.append('transportations[]', stop.mode);
  // Cancelled journeys are left out unless asked for.
  url.searchParams.set('showCancelled', '1');
  return url.toString();
}

type RawJourney = {
  category?: unknown;
  number?: unknown;
  to?: unknown;
  operator?: unknown;
  cancelled?: unknown;
  capacity2nd?: unknown;
  stop?: {
    departure?: unknown;
    delay?: unknown;
    platform?: unknown;
    prognosis?: { departure?: unknown; platform?: unknown; capacity2nd?: unknown } | null;
  };
};

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** transport.opendata.ch sends capacity as 1–3, sometimes as a string, sometimes -1 or null. */
export function parseOccupancy(...candidates: unknown[]): TransitOccupancy | null {
  for (const c of candidates) {
    const n = typeof c === 'string' ? Number(c) : c;
    if (n === 1 || n === 2 || n === 3) return n;
  }
  return null;
}

/** "+0100" offsets are valid for Date but not ISO; normalise so the browser parses them everywhere. */
export function toIso(value: unknown): string | null {
  const s = str(value);
  if (!s) return null;
  const d = new Date(s.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** City trams and buses are signed "Saali", not "Bern, Saali"; trains keep the full name. */
export function shortDestination(to: string, mode: TransitMode): string {
  if (mode === 'train') return to;
  return to.replace(/^Bern,\s*/, '') || to;
}

export function lineLabel(category: string, number: string, mode: TransitMode): string {
  if (mode !== 'train') return number || category;
  if (!number) return category;
  // S-Bahn is written "S6"; long-distance trains keep the space ("IC 8", "IR 17").
  return /^(S|SN|R)$/.test(category) ? `${category}${number}` : `${category} ${number}`;
}

/**
 * When part of a train does not run, the board lists the same journey twice: the running
 * part and a cancelled one on a platform sector. Only a journey without a running twin
 * is a real cancellation.
 */
function dropCancelledTwins(deps: TransitDeparture[]): TransitDeparture[] {
  const running = new Set(
    deps.filter((d) => !d.cancelled).map((d) => `${d.line}|${d.destination}|${d.scheduledAt}`),
  );
  return deps.filter((d) => !d.cancelled || !running.has(`${d.line}|${d.destination}|${d.scheduledAt}`));
}

export function parseStationboard(body: unknown, stop: WatchedStop): TransitDeparture[] {
  const board = (body as { stationboard?: unknown })?.stationboard;
  if (!Array.isArray(board)) return [];
  const out: TransitDeparture[] = [];
  for (const raw of board as RawJourney[]) {
    const scheduledAt = toIso(raw.stop?.departure);
    if (!scheduledAt) continue;
    const category = str(raw.category) ?? '';
    const number = str(raw.number) ?? '';
    const line = lineLabel(category, number, stop.mode);
    const destination = shortDestination(str(raw.to) ?? '', stop.mode);
    const delay = typeof raw.stop?.delay === 'number' ? raw.stop.delay : null;
    const expectedAt =
      toIso(raw.stop?.prognosis?.departure) ??
      (delay !== null ? new Date(new Date(scheduledAt).getTime() + delay * 60_000).toISOString() : null);
    out.push({
      id: `${stop.id}|${line}|${destination}|${scheduledAt}|${raw.cancelled === true ? 'x' : ''}`,
      line,
      category,
      destination,
      scheduledAt,
      expectedAt,
      delayMinutes: delay,
      platform: str(raw.stop?.prognosis?.platform) ?? str(raw.stop?.platform),
      cancelled: raw.cancelled === true,
      occupancy: stop.mode === 'train' ? parseOccupancy(raw.stop?.prognosis?.capacity2nd, raw.capacity2nd) : null,
      operator: str(raw.operator),
    });
  }
  return dropCancelledTwins(out);
}

export function summarizeStop(
  departures: TransitDeparture[],
): Pick<TransitStop, 'status' | 'delayedCount' | 'cancelledCount' | 'maxDelayMinutes'> {
  const running = departures.filter((d) => !d.cancelled);
  const delays = running.map((d) => d.delayMinutes ?? 0);
  const delayedCount = delays.filter((m) => m >= TRANSIT_DELAY_MINUTES).length;
  const cancelledCount = departures.length - running.length;
  const maxDelayMinutes = delays.length ? Math.max(...delays) : 0;
  let status: TransitStopStatus = 'ok';
  if (departures.length === 0) status = 'unknown';
  else if (cancelledCount > 0 || maxDelayMinutes >= TRANSIT_MAJOR_DELAY_MINUTES) status = 'disrupted';
  else if (delayedCount > 0) status = 'delays';
  return { status, delayedCount, cancelledCount, maxDelayMinutes };
}

export function distanceMeters(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}
