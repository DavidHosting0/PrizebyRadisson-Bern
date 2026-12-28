import type { OccupancyDayDto } from '@housekeeping/shared';

/** Occupancy Forecast page: calendar and sums. Days are hotel calendar days as YYYY-MM-DD. */

export const FORECAST_RANGES = [7, 14, 30] as const;
export type ForecastRange = (typeof FORECAST_RANGES)[number];

/** Readings are kept 3 months after the night; the page pages back that far. */
export const FORECAST_PAST_DAYS = 90;

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(value: string): boolean {
  return DATE_KEY.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

/** The day as UTC midnight; format it with timeZone 'UTC'. */
export function dateOfKey(key: string): Date {
  return new Date(`${key}T00:00:00Z`);
}

export function addDays(key: string, n: number): string {
  const d = dateOfKey(key);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Whole days from a to b. */
export function daysBetween(a: string, b: string): number {
  return Math.round((dateOfKey(b).getTime() - dateOfKey(a).getTime()) / 86_400_000);
}

export function dayKeys(start: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

export function isWeekend(key: string): boolean {
  const day = dateOfKey(key).getUTCDay();
  return day === 0 || day === 6;
}

/** First and last day the page can show: 3 months back to the last night EMMA was read for. */
export function forecastBounds(today: string, horizonDays: number): { min: string; max: string } {
  return { min: addDays(today, -FORECAST_PAST_DAYS), max: addDays(today, horizonDays - 1) };
}

export function clampKey(key: string, bounds: { min: string; max: string }): string {
  if (key < bounds.min) return bounds.min;
  return key > bounds.max ? bounds.max : key;
}

export type ForecastPeak = { date: string; value: number };

export type ForecastSummary = {
  /** Days with a reading. */
  days: number;
  arrivals: number;
  departures: number;
  /** Occupied rooms ÷ all rooms over the whole period, in percent. */
  occupancyPercent: number;
  /** The first day with the highest value; null when every value is 0. */
  mostArrivals: ForecastPeak | null;
  mostDepartures: ForecastPeak | null;
  fullest: ForecastPeak | null;
};

function peak(days: OccupancyDayDto[], value: (d: OccupancyDayDto) => number): ForecastPeak | null {
  let best: ForecastPeak | null = null;
  for (const d of days) {
    const v = value(d);
    if (v > (best?.value ?? 0)) best = { date: d.date, value: v };
  }
  return best;
}

export function summarize(days: OccupancyDayDto[]): ForecastSummary {
  const sum = (value: (d: OccupancyDayDto) => number) => days.reduce((n, d) => n + value(d), 0);
  const total = sum((d) => d.totalRooms);
  return {
    days: days.length,
    arrivals: sum((d) => d.arrivals),
    departures: sum((d) => d.departures),
    occupancyPercent: total > 0 ? Math.round((sum((d) => d.confirmed) / total) * 100) : 0,
    mostArrivals: peak(days, (d) => d.arrivals),
    mostDepartures: peak(days, (d) => d.departures),
    fullest: peak(days, (d) => d.occupancyPercent),
  };
}

/** Largest arrivals, departures or stays in the period: the three columns share one bar scale. */
export function movementScale(days: OccupancyDayDto[]): number {
  return Math.max(1, ...days.flatMap((d) => [d.arrivals, d.departures, d.stays]));
}

export type Availability = 'full' | 'nearlyFull' | 'open';

/** «Fast voll» from 95 % (rooms left ≤ 5 % of the house); 0 or fewer rooms left is full. */
export function availabilityOf(day: Pick<OccupancyDayDto, 'available' | 'totalRooms'>): Availability {
  if (day.available <= 0) return 'full';
  return day.available <= day.totalRooms * 0.05 ? 'nearlyFull' : 'open';
}

export type HousePart = { id: 'stays' | 'arrivals' | 'free' | 'blocked'; rooms: number };

/** How the house is made up that night; parts add up to all rooms unless it is overbooked. */
export function houseParts(day: OccupancyDayDto): HousePart[] {
  const parts: HousePart[] = [
    { id: 'stays', rooms: day.stays },
    { id: 'arrivals', rooms: day.confirmed - day.stays },
    { id: 'free', rooms: Math.max(0, day.available) },
    { id: 'blocked', rooms: day.blocked },
  ];
  return parts.filter((p) => p.rooms > 0);
}
