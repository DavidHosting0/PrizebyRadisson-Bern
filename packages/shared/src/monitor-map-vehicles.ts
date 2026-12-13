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
