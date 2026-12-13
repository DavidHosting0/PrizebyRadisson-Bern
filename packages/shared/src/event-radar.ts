/** Event-Radar: events and fairs around the hotel that can move demand. */

export type EventRadarCategory =
  | 'FAIR'
  | 'CONGRESS'
  | 'SPORT'
  | 'CONCERT'
  | 'POLITICS'
  | 'FESTIVAL'
  | 'CULTURE'
  | 'HOLIDAY'
  | 'SCHOOL_HOLIDAY'
  | 'OTHER';

/** Estimated size. INFO = public and school holidays (no visitor count). */
export type EventRadarSize = 'XL' | 'L' | 'M' | 'S' | 'INFO';

export type EventRadarStatus = 'CONFIRMED' | 'TENTATIVE' | 'SOLD_OUT' | 'CANCELLED';

export type EventRadarCity = 'BERN' | 'THUN' | 'FRIBOURG' | 'INTERLAKEN' | 'CH';

export const EVENT_RADAR_SIZES: EventRadarSize[] = ['XL', 'L', 'M', 'S', 'INFO'];

export const EVENT_RADAR_CITIES: EventRadarCity[] = ['BERN', 'THUN', 'FRIBOURG', 'INTERLAKEN', 'CH'];

export const EVENT_RADAR_CATEGORIES: EventRadarCategory[] = [
  'FAIR',
  'CONGRESS',
  'SPORT',
  'CONCERT',
  'POLITICS',
  'FESTIVAL',
  'CULTURE',
  'HOLIDAY',
  'SCHOOL_HOLIDAY',
  'OTHER',
];

/** Lower visitor bound per size (XL from 20 000, L from 5 000, M from 1 000, below is S). */
export const EVENT_RADAR_SIZE_MIN_VISITORS: Record<Exclude<EventRadarSize, 'INFO'>, number> = {
  XL: 20_000,
  L: 5_000,
  M: 1_000,
  S: 0,
};

/** Weight of one event per day in the "event pressure" row. */
export const EVENT_RADAR_SIZE_WEIGHT: Record<EventRadarSize, number> = {
  XL: 5,
  L: 3,
  M: 2,
  S: 1,
  INFO: 0,
};

export function eventRadarSizeFromVisitors(visitors: number): Exclude<EventRadarSize, 'INFO'> {
  if (visitors >= EVENT_RADAR_SIZE_MIN_VISITORS.XL) return 'XL';
  if (visitors >= EVENT_RADAR_SIZE_MIN_VISITORS.L) return 'L';
  if (visitors >= EVENT_RADAR_SIZE_MIN_VISITORS.M) return 'M';
  return 'S';
}

export type EventRadarSourceRef = {
  id: string;
  name: string;
  url: string | null;
};

export type EventRadarEventDto = {
  id: string;
  title: string;
  description: string | null;
  venue: string | null;
  city: EventRadarCity;
  latitude: number | null;
  longitude: number | null;
  /** ISO timestamps. For all-day events `endsAt` is the end of the last day. */
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  category: EventRadarCategory;
  size: EventRadarSize;
  expectedVisitors: number | null;
  /** Usual capacity of the venue, when it is a known venue. */
  venueCapacity: number | null;
  status: EventRadarStatus;
  url: string | null;
  /** Distance from the hotel in km, when the venue has coordinates. */
  distanceKm: number | null;
  firstSeenAt: string;
  lastSeenAt: string;
  /** Every source that reported this event (duplicates are merged). */
  sources: EventRadarSourceRef[];
};

export type EventRadarSourceDto = {
  id: string;
  name: string;
  city: EventRadarCity;
  homepage: string;
  enabled: boolean;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  lastCount: number;
  upcomingCount: number;
};

export type EventRadarEventsResponse = {
  from: string;
  to: string;
  events: EventRadarEventDto[];
  lastScanAt: string | null;
};

export type EventRadarSourcesResponse = {
  sources: EventRadarSourceDto[];
  scanning: boolean;
  /** Hourly EMMA occupancy forecast read (shown with the sources). */
  occupancy?: OccupancyStatusDto;
};

/** One night of the EMMA occupancy forecast, newest reading. */
export type OccupancyDayDto = {
  /** YYYY-MM-DD (hotel calendar day). */
  date: string;
  /** Sellable plus blocked rooms (confirmed + available + blocked). */
  totalRooms: number;
  confirmed: number;
  tentative: number;
  available: number;
  blocked: number;
  arrivals: number;
  departures: number;
  groupRooms: number;
  occupancyPercent: number;
  guests: number | null;
  /** When this reading was taken. */
  capturedAt: string;
  /** Net change of confirmed rooms in the last 24 h / 7 days (null without an older reading). */
  pickup24h: number | null;
  pickup7d: number | null;
};

export type OccupancyRunDto = {
  startedAt: string;
  finishedAt: string | null;
  status: 'running' | 'ok' | 'failed';
  rowCount: number | null;
  error: string | null;
};

export type OccupancyStatusDto = {
  /** Nights read ahead on every run (from today). */
  horizonDays: number;
  lastRun: OccupancyRunDto | null;
  lastSuccessAt: string | null;
  running: boolean;
};

export type OccupancyOverviewResponse = {
  from: string;
  to: string;
  days: OccupancyDayDto[];
  status: OccupancyStatusDto;
};

/** Confirmed rooms changed between two hourly readings (bookings minus cancellations). */
export type OccupancyChangeDto = {
  /** Reading that showed the change; the booking came in after `previousAt`. */
  at: string;
  previousAt: string;
  confirmed: number;
  delta: number;
  tentativeDelta: number;
};

export type OccupancyHistoryPointDto = {
  at: string;
  confirmed: number;
  tentative: number;
};

export type OccupancyDayHistoryResponse = {
  date: string;
  current: OccupancyDayDto | null;
  /** First reading, every reading with a change, and the last reading. */
  points: OccupancyHistoryPointDto[];
  /** Newest first. */
  changes: OccupancyChangeDto[];
  /** Number of hourly readings stored for this night. */
  readings: number;
};
