/** Live positions of buses, trams and trains around the hotel (Monitor Map, phase 3). */

export type VehicleMode = 'train' | 'tram' | 'bus' | 'other';

/** Where the vehicle is at a moment: [longitude, latitude, epoch milliseconds]. */
export type VehiclePathPoint = [number, number, number];

export type MonitorMapVehicle = {
  /** Trip and service day, stable while the trip runs. */
  id: string;
  line: string;
  mode: VehicleMode;
  /** Train, bus or tram category as in the timetable ("S", "IC", "T", "B"). */
  category: string;
  destination: string;
  operator: string;
  /** Current delay in whole minutes; null when there is no real-time data for the trip. */
  delayMinutes: number | null;
  nextStop: { name: string; at: string } | null;
  /**
   * Positions from now on, at least until the next refresh. The map moves the vehicle along
   * these points by time, so it glides between refreshes. Straight lines between stops.
   */
  path: VehiclePathPoint[];
  /** End of the trip (or of its stretch near Bern): hide the vehicle afterwards. */
  endsAt: number;
};

export type VehiclesTimetableStatus = 'ok' | 'preparing' | 'error';
export type VehiclesRealtimeStatus = 'ok' | 'no-key' | 'error';

export type MonitorMapVehicles = {
  vehicles: MonitorMapVehicle[];
  generatedAt: string;
  timetableStatus: VehiclesTimetableStatus;
  /** Version of the timetable in use (feed_version, e.g. "20261210"). */
  timetableVersion: string | null;
  timetableError: string | null;
  realtimeStatus: VehiclesRealtimeStatus;
  realtimeAt: string | null;
  realtimeError: string | null;
};

/** Vehicles are drawn from this zoom on; further out the map would be a cloud of dots. */
export const VEHICLES_MIN_ZOOM = 11.5;

/**
 * Position on the path at a moment: straight line between the two points around it; before
 * the first point the vehicle stands at the first, after the last at the last.
 */
export function positionAlongPath(path: VehiclePathPoint[], at: number): [number, number] {
  if (path.length === 0) return [0, 0];
  if (at <= path[0][2]) return [path[0][0], path[0][1]];
  for (let i = 1; i < path.length; i++) {
    const [lon1, lat1, t1] = path[i];
    if (at <= t1) {
      const [lon0, lat0, t0] = path[i - 1];
      const f = t1 > t0 ? (at - t0) / (t1 - t0) : 1;
      return [lon0 + (lon1 - lon0) * f, lat0 + (lat1 - lat0) * f];
    }
  }
  const last = path[path.length - 1];
  return [last[0], last[1]];
}

function bearing(a: VehiclePathPoint, b: VehiclePathPoint): number {
  const dLon = (b[0] - a[0]) * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  const dLat = b[1] - a[1];
  return ((Math.atan2(dLon, dLat) * 180) / Math.PI + 360) % 360;
}

/** How far before and after the moment the direction of travel is measured (smooths corners). */
const HEADING_SPAN_MS = 1_500;
const HEADING_MIN_METRES = 2;

/**
 * Direction of travel right now, in degrees clockwise from north: from where the vehicle was a
 * moment ago to where it will be a moment later, so it turns smoothly through corners. Null while
 * it stands (it then keeps the direction it arrived in).
 */
export function travelHeading(path: VehiclePathPoint[], at: number): number | null {
  const [lon0, lat0] = positionAlongPath(path, at - HEADING_SPAN_MS);
  const [lon1, lat1] = positionAlongPath(path, at + HEADING_SPAN_MS);
  const dx = (lon1 - lon0) * Math.cos((((lat0 + lat1) / 2) * Math.PI) / 180) * 111_320;
  const dy = (lat1 - lat0) * 110_574;
  if (Math.hypot(dx, dy) < HEADING_MIN_METRES) return null;
  return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
}

/** Turns a shown direction part of the way towards a new one, the short way round. */
export function turnTowards(from: number, to: number, share: number): number {
  const diff = ((to - from + 540) % 360) - 180;
  return (from + diff * share + 360) % 360;
}

/**
 * Direction of the stretch a vehicle is on, in degrees clockwise from north. While it waits at a
 * stop it faces the next stretch; null when the path never moves.
 */
export function headingAlongPath(path: VehiclePathPoint[], at: number): number | null {
  if (path.length < 2) return null;
  let current = path.findIndex((p, i) => i > 0 && at <= p[2]);
  if (current < 0) current = path.length - 1;
  const moves = (i: number) => path[i][0] !== path[i - 1][0] || path[i][1] !== path[i - 1][1];
  for (let i = current; i < path.length; i++) if (moves(i)) return bearing(path[i - 1], path[i]);
  for (let i = current; i >= 1; i--) if (moves(i)) return bearing(path[i - 1], path[i]);
  return null;
}
