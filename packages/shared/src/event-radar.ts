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

/** How much an event matters for room bookings at the hotel (AI assessment). */
export type EventRadarAiImpact = 'none' | 'low' | 'medium' | 'high';

export type EventRadarAiConfidence = 'low' | 'medium' | 'high';

/** Where most visitors come from. */
export type EventRadarAiAudience = 'local' | 'regional' | 'national' | 'international';

/** Claude's estimate for one event, from title, place, date and description. */
export type EventRadarAiDto = {
  /** Visitors on the busiest day, as a range. */
  visitorsLow: number;
  visitorsHigh: number;
  confidence: EventRadarAiConfidence;
  audience: EventRadarAiAudience;
  hotelImpact: EventRadarAiImpact;
  /** One short German sentence. */
  reason: string;
  /** True when the event's size comes from this estimate (the source gave no visitor number). */
  usedForSize: boolean;
  /** Claude model id that wrote the estimate. */
  model: string;
  analysedAt: string;
};

export type EventRadarAiRunDto = {
  startedAt: string;
  finishedAt: string | null;
  trigger: 'scan' | 'manual';
  /** Events that got an estimate in this run. */
  analysed: number;
  /** Events whose request failed (tried again in the next run). */
  failed: number;
  /** Events still waiting after this run (the run has a limit). */
  pending: number;
  error: string | null;
};

export type EventRadarAiStatusDto = {
  /** A Claude key for the Event-Radar module is stored on /a/ai. */
  configured: boolean;
  running: boolean;
  /** Upcoming events with an estimate. */
  analysedCount: number;
  /** Events further ahead are not assessed. */
  horizonDays: number;
  /** Since the API started. */
  lastRun: EventRadarAiRunDto | null;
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
  /** AI estimate, when one exists for the event as it is listed now. */
  ai: EventRadarAiDto | null;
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
  /** AI assessment of the events. */
  ai?: EventRadarAiStatusDto;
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
  /** Occupied rooms that did not arrive on this day (confirmed − arrivals). */
  stays: number;
  groupRooms: number;
  occupancyPercent: number;
  /** Guests staying this night. */
  guests: number | null;
  /** Null on readings taken before these were stored. */
  guestsIn: number | null;
  guestsOut: number | null;
  adults: number | null;
  children: number | null;
  infants: number | null;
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

/** Answer to a read started by hand; `started` is false while one runs or right after the last. */
export type OccupancyRefreshResponse = {
  started: boolean;
  running: boolean;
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
