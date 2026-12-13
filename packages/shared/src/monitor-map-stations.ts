import type { TransitDeparture } from './monitor-map-transit';
import type { VehicleMode, VehiclesRealtimeStatus, VehiclesTimetableStatus } from './monitor-map-vehicles';

/** Stations and stops around Bern with their next departures (Monitor Map). */

export type MonitorMapStation = {
  /** UIC number as on departure boards, e.g. "8507000" for Bern or "8587484" for Schönburg. */
  id: string;
  /** Full name from the timetable ("Bern, Viktoriaplatz"). */
  name: string;
  latitude: number;
  longitude: number;
  /** Kinds of transport that depart here, trains first. */
  modes: VehicleMode[];
  /** Lines that depart here, trains first, then trams and buses by number. */
  lines: string[];
  /** Departures on the day of the list, all platforms and kinds of transport together: the size of the sign on the map. */
  departures: number;
  /** 0 railway stations, 1 tram stops and busy bus stops, 2 the rest: they appear one after another while zooming in. */
  tier: 0 | 1 | 2;
};

export type MonitorMapStations = {
  stations: MonitorMapStation[];
  generatedAt: string;
  timetableStatus: VehiclesTimetableStatus;
  timetableVersion: string | null;
};

export type StationDeparture = TransitDeparture & {
  mode: VehicleMode;
  /** Same id as the vehicle on the map while it runs ("trip|service day"). */
  vehicleId: string;
};

export type MonitorMapStationBoard = {
  station: MonitorMapStation;
  departures: StationDeparture[];
  generatedAt: string;
  realtimeStatus: VehiclesRealtimeStatus;
  realtimeAt: string | null;
};

/** Zoom from which each tier of stations is drawn; names follow one step later. */
export const STATION_TIER_MIN_ZOOM = [12, 13.5, 14.5] as const;
export const STATION_LABEL_MIN_ZOOM = [13, 15, 15.5] as const;
