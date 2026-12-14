/** Road traffic around Bern from ASTRA (opentransportdata.swiss): traffic messages and counters (Monitor Map). */

export type TrafficSourceStatus = 'ok' | 'no-key' | 'error' | 'preparing';

export type TrafficSituationKind =
  | 'accident'
  | 'congestion'
  | 'roadworks'
  | 'closure'
  | 'obstruction'
  | 'weather'
  | 'hazard'
  | 'other';

export type TrafficSeverity = 'high' | 'medium' | 'low';

export type MonitorMapTrafficSituation = {
  id: string;
  kind: TrafficSituationKind;
  severity: TrafficSeverity;
  /** "A1", "H6"; null on roads without a number. */
  road: string | null;
  /** Where the extent begins (tail) and ends (head) in the direction of travel. */
  from: string | null;
  to: string | null;
  /** End of the road the affected direction leads to ("Zürich"); null for both directions or unknown. */
  towards: string | null;
  bothDirections: boolean;
  /** Message text from ASTRA (German, else French or Italian). */
  text: string | null;
  startsAt: string | null;
  endsAt: string | null;
  updatedAt: string | null;
  /** Delay announced by the message, in minutes. */
  delayMinutes: number | null;
  /** Length of a queue in metres, when given. */
  lengthMeters: number | null;
  /** True when it starts later (planned roadworks). */
  upcoming: boolean;
  /** Head of the extent: where the sign sits. */
  latitude: number;
  longitude: number;
  /** [lon, lat] along the road, in the direction of travel; one point for point messages. */
  path: Array<[number, number]>;
};

/** Traffic state from the speed: free, busy, slow, jam; none = no vehicles measured, unknown = no data. */
export type TrafficLevel = 'free' | 'busy' | 'slow' | 'jam' | 'none' | 'unknown';

export type TrafficCounterDirection = {
  direction: 'positive' | 'negative' | 'unknown';
  /** End of the road this direction leads to ("Zürich"). */
  towards: string | null;
  /** Average speed of all vehicles over the last few minutes, km/h. */
  speedKmh: number | null;
  carSpeedKmh: number | null;
  lorrySpeedKmh: number | null;
  /** Vehicles per hour over the last few minutes, all lanes. */
  flowPerHour: number | null;
  /** Share of lorries in the flow, 0–1. */
  lorryShare: number | null;
  lanes: number;
  level: TrafficLevel;
  /** Last half hour, one entry per minute the map was open: [unix seconds, speed km/h, vehicles per hour]. */
  history: Array<[number, number | null, number | null]>;
  /** [lon, lat] of the stretch this direction measures, in the direction of travel. */
  path: Array<[number, number]>;
};

export type MonitorMapTrafficCounter = {
  /** Counting station, e.g. "CH:0677". */
  id: string;
  /** Nearest named place ("Grauholz"). */
  name: string;
  road: string | null;
  latitude: number;
  longitude: number;
  measuredAt: string | null;
  directions: TrafficCounterDirection[];
  /** Worst level of the directions. */
  level: TrafficLevel;
};

export type TrafficFeedState = {
  status: TrafficSourceStatus;
  error: string | null;
  fetchedAt: string | null;
};

export type MonitorMapTraffic = {
  generatedAt: string;
  situations: TrafficFeedState & { items: MonitorMapTrafficSituation[] };
  counters: TrafficFeedState & { items: MonitorMapTrafficCounter[] };
};

/** Speeds (km/h) where a motorway counts as busy, slow and jammed. */
export const TRAFFIC_LEVEL_KMH = { busy: 75, slow: 55, jam: 30 } as const;

export function trafficLevel(speedKmh: number | null, flowPerHour: number | null): TrafficLevel {
  if (flowPerHour === 0) return 'none';
  if (speedKmh == null) return 'unknown';
  if (speedKmh < TRAFFIC_LEVEL_KMH.jam) return 'jam';
  if (speedKmh < TRAFFIC_LEVEL_KMH.slow) return 'slow';
  if (speedKmh < TRAFFIC_LEVEL_KMH.busy) return 'busy';
  return 'free';
}

const LEVEL_ORDER: TrafficLevel[] = ['unknown', 'none', 'free', 'busy', 'slow', 'jam'];

export function worstTrafficLevel(levels: TrafficLevel[]): TrafficLevel {
  let worst: TrafficLevel = 'unknown';
  for (const l of levels) if (LEVEL_ORDER.indexOf(l) > LEVEL_ORDER.indexOf(worst)) worst = l;
  return worst;
}
