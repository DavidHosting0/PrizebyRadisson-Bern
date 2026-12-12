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
};
