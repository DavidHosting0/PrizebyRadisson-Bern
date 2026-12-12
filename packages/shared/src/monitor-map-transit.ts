/**
 * Public transport around the hotel for the Monitor Map: live departures with delays
 * (transport.opendata.ch, no key) and disruptions (SIRI-SX from opentransportdata.swiss).
 */
export type TransitMode = 'train' | 'tram' | 'bus';

/** 1 low, 2 medium, 3 high (2nd class forecast; only some train operators publish it). */
export type TransitOccupancy = 1 | 2 | 3;

export type TransitDeparture = {
  id: string;
  /** What passengers see on the train or tram: "S6", "IC 8", "9". */
  line: string;
  category: string;
  destination: string;
  scheduledAt: string;
  /** Scheduled time plus delay; null without real-time data. */
  expectedAt: string | null;
  delayMinutes: number | null;
  platform: string | null;
  cancelled: boolean;
  occupancy: TransitOccupancy | null;
  operator: string | null;
};

export type TransitStopStatus = 'ok' | 'delays' | 'disrupted' | 'unknown';

export type TransitStop = {
  id: string;
  name: string;
  mode: TransitMode;
  latitude: number;
  longitude: number;
  /** Walking distance is not known; this is the straight line from the hotel. */
  distanceMeters: number;
  departures: TransitDeparture[];
  status: TransitStopStatus;
  delayedCount: number;
  cancelledCount: number;
  maxDelayMinutes: number;
  error: string | null;
};

export type TransitDisruptionSeverity = 'minor' | 'major';

export type TransitDisruption = {
  id: string;
  title: string;
  description: string | null;
  startsAt: string | null;
  endsAt: string | null;
  severity: TransitDisruptionSeverity;
  lines: string[];
  stopNames: string[];
  latitude: number | null;
  longitude: number | null;
  locationLabel: string | null;
};

export type TransitDisruptionsStatus = 'ok' | 'no-key' | 'error';

export type MonitorMapTransit = {
  stops: TransitStop[];
  disruptions: TransitDisruption[];
  departuresFetchedAt: string | null;
  disruptionsFetchedAt: string | null;
  disruptionsStatus: TransitDisruptionsStatus;
  disruptionsError: string | null;
};

/** A departure counts as delayed from this many minutes (Swiss punctuality uses 3). */
export const TRANSIT_DELAY_MINUTES = 3;
/** From this delay, or with a cancellation, the stop shows as disrupted. */
export const TRANSIT_MAJOR_DELAY_MINUTES = 10;
