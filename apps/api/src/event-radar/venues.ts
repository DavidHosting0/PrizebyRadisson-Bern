import type { EventRadarCity } from '@housekeeping/shared';
import { MONITOR_MAP_HOTEL } from '../monitor-map/hotel';

/** Prize by Radisson Bern City (same point as the Monitor Map). */
export const HOTEL_LOCATION = { latitude: MONITOR_MAP_HOTEL.latitude, longitude: MONITOR_MAP_HOTEL.longitude };

export const CITY_CENTERS: Record<EventRadarCity, { latitude: number; longitude: number } | null> = {
  BERN: { latitude: 46.948, longitude: 7.4474 },
  THUN: { latitude: 46.758, longitude: 7.628 },
  FRIBOURG: { latitude: 46.8065, longitude: 7.1619 },
  INTERLAKEN: { latitude: 46.6863, longitude: 7.8632 },
  CH: null,
};

export type KnownVenue = {
  name: string;
  city: EventRadarCity;
  match: RegExp;
  latitude: number;
  longitude: number;
  /** Seats / standing places; null when it depends on the set-up (fair halls, squares). */
  capacity: number | null;
};

/**
 * Venues that matter for hotel demand. `match` runs against "venue title".
 * Capacities are the usual maximum for events; they only estimate the size when a source
 * gives no visitor number.
 */
export const KNOWN_VENUES: KnownVenue[] = [
  { name: 'Stadion Wankdorf', city: 'BERN', match: /stadion\s*wankdorf(?!,?\s*400)|wankdorf\s*stadion|wankdorfstadion/i, latitude: 46.9633, longitude: 7.4646, capacity: 31_100 },
  { name: 'PostFinance Arena', city: 'BERN', match: /postfinance[\s-]*arena/i, latitude: 46.9581, longitude: 7.4703, capacity: 17_031 },
  { name: 'Festhalle Bern', city: 'BERN', match: /festhalle/i, latitude: 46.9589, longitude: 7.4671, capacity: 9_000 },
  { name: 'BERNEXPO', city: 'BERN', match: /bernexpo|messe\s*bern|\bbea\b/i, latitude: 46.9594, longitude: 7.4669, capacity: null },
  { name: 'Kursaal Bern', city: 'BERN', match: /kursaal\s*bern|kursaal-bern/i, latitude: 46.9523, longitude: 7.451, capacity: 1_357 },
  { name: 'Bundeshaus', city: 'BERN', match: /bundeshaus|bundesversammlung|parlament/i, latitude: 46.9466, longitude: 7.4441, capacity: null },
  { name: 'Bierhübeli', city: 'BERN', match: /bierh[üu]bel/i, latitude: 46.9556, longitude: 7.4381, capacity: 1_600 },
  { name: 'Gurten', city: 'BERN', match: /gurten/i, latitude: 46.9192, longitude: 7.4393, capacity: 20_000 },
  { name: 'Bundesplatz', city: 'BERN', match: /bundesplatz/i, latitude: 46.9472, longitude: 7.4443, capacity: null },
  { name: 'Allmend Bern', city: 'BERN', match: /allmend/i, latitude: 46.9625, longitude: 7.4725, capacity: null },
  { name: 'Stockhorn Arena', city: 'THUN', match: /stockhorn[\s-]*arena|visana[\s-]*stadion/i, latitude: 46.7428, longitude: 7.6236, capacity: 10_000 },
  { name: 'KKThun', city: 'THUN', match: /\bkk\s*thun\b|kultur-\s*und\s*kongresszentrum\s*thun/i, latitude: 46.7539, longitude: 7.6289, capacity: 1_200 },
  { name: 'Thun Expo', city: 'THUN', match: /thun[\s-]*expo|expo\s*thun/i, latitude: 46.7463, longitude: 7.6276, capacity: null },
  { name: 'BCF Arena', city: 'FRIBOURG', match: /bcf[\s-]*arena/i, latitude: 46.8183, longitude: 7.1497, capacity: 9_000 },
  { name: 'Forum Fribourg', city: 'FRIBOURG', match: /forum\s*fribourg/i, latitude: 46.8268, longitude: 7.1463, capacity: 5_000 },
  { name: 'Kursaal Interlaken', city: 'INTERLAKEN', match: /kursaal\s*interlaken|congress\s*centre\s*kursaal/i, latitude: 46.6893, longitude: 7.859, capacity: 1_500 },
  { name: 'Höhematte', city: 'INTERLAKEN', match: /h[öo]hematte/i, latitude: 46.6868, longitude: 7.8572, capacity: null },
];

export function matchVenue(...texts: Array<string | null | undefined>): KnownVenue | null {
  const hay = texts.filter(Boolean).join(' ');
  if (!hay) return null;
  return KNOWN_VENUES.find((v) => v.match.test(hay)) ?? null;
}

/**
 * Size hint for entries from event databases (guidle, Eventfrog): small, unless a known hall
 * with a capacity or a fair ground says otherwise. Squares and parks host big and tiny events
 * alike, so they do not count.
 */
export function databaseSizeHint(venue: string | null | undefined, title: string): 'S' | undefined {
  const known = matchVenue(venue, title);
  if (!known) return 'S';
  if (known.capacity != null || /expo/i.test(known.name)) return undefined;
  return 'S';
}

/** Great-circle distance in km, rounded to 0.1. */
export function distanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const R = 6371;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const lat1 = (a.latitude * Math.PI) / 180;
  const lat2 = (b.latitude * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/** Radar city whose centre is closest to the point, if it lies within that city's radius. */
export function nearestRadarCity(
  point: { latitude: number; longitude: number },
  radiusKm: Partial<Record<EventRadarCity, number>>,
): EventRadarCity | null {
  let best: { city: EventRadarCity; km: number } | null = null;
  for (const [city, radius] of Object.entries(radiusKm) as Array<[EventRadarCity, number]>) {
    const center = CITY_CENTERS[city];
    if (!center) continue;
    const km = distanceKm(center, point);
    if (km <= radius && (!best || km < best.km)) best = { city, km };
  }
  return best?.city ?? null;
}
