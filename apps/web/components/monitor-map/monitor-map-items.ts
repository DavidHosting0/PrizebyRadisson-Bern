import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import {
  isNewsSafetyRelevant,
  type EventRadarEventDto,
  type EventRadarSize,
  type MonitorMapAircraft,
  type MonitorMapNewsMarker,
  type MonitorMapPoliceMarker,
} from '@housekeeping/shared';
import { ICON } from './map-icons';

/**
 * Everything the Monitor Map shows, in one shape: police reports, news, events and aircraft.
 * The map, the list and the status row all read these items.
 */

export type MapItemKind = 'police' | 'news' | 'event' | 'aircraft' | 'helicopter';

export type MapItem = {
  id: string;
  kind: MapItemKind;
  title: string;
  summary: string | null;
  /** Published (reports) or start (events); null for aircraft. ISO string. */
  time: string | null;
  endsAt: string | null;
  latitude: number | null;
  longitude: number | null;
  locationLabel: string | null;
  url: string | null;
  /** 1 (small) … 4 (most important): marker size and order. */
  rank: 1 | 2 | 3 | 4;
  /** Fresh and serious: the marker pulses gently. */
  pulse: boolean;
  dangerTypes: string[];
  event?: EventRadarEventDto;
  aircraft?: MonitorMapAircraft;
};

export type LayerKey = 'police' | 'news' | 'events' | 'aviation';
export type LayerState = Record<LayerKey, boolean>;
export const LAYER_KEYS: LayerKey[] = ['police', 'news', 'events', 'aviation'];

export type ViewKey = 'all' | 'safety' | 'events';
export const VIEW_KEYS: ViewKey[] = ['all', 'safety', 'events'];
export const VIEW_LAYERS: Record<ViewKey, LayerState> = {
  all: { police: true, news: true, events: true, aviation: true },
  safety: { police: true, news: true, events: false, aviation: true },
  events: { police: false, news: false, events: true, aviation: false },
};

export function viewOf(layers: LayerState): ViewKey | null {
  return VIEW_KEYS.find((v) => LAYER_KEYS.every((k) => VIEW_LAYERS[v][k] === layers[k])) ?? null;
}

/** Reports from the last N days, events in the next N calendar days (today counts as one). */
export type RangeKey = 'today' | 'days3' | 'days7';
export const RANGE_KEYS: RangeKey[] = ['today', 'days3', 'days7'];
export const RANGE_DAYS: Record<RangeKey, number> = { today: 1, days3: 3, days7: 7 };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const EVENT_RANK: Record<EventRadarSize, MapItem['rank']> = { XL: 4, L: 3, M: 2, S: 1, INFO: 1 };
const URGENCY_RANK: Record<string, MapItem['rank']> = { critical: 4, high: 3, normal: 2, low: 1 };

export function newsItem(n: MonitorMapNewsMarker, now: number): MapItem {
  const urgency = n.aiAnalysis?.urgency ?? 'normal';
  const age = now - new Date(n.publishedAt).getTime();
  return {
    id: `news:${n.id}`,
    kind: 'news',
    title: n.title,
    summary: n.aiAnalysis?.summaryDe && n.aiAnalysis.summaryDe !== n.title ? n.aiAnalysis.summaryDe : n.summary,
    time: n.publishedAt,
    endsAt: null,
    latitude: n.latitude,
    longitude: n.longitude,
    locationLabel: shortPlace(n.locationLabel),
    url: n.url,
    rank: URGENCY_RANK[urgency] ?? 2,
    pulse: urgency === 'critical' && age < 12 * HOUR,
    dangerTypes: n.aiAnalysis?.dangerTypes ?? [],
  };
}

export function policeItem(p: MonitorMapPoliceMarker, now: number): MapItem {
  const age = now - new Date(p.publishedAt).getTime();
  return {
    id: `police:${p.id}`,
    kind: 'police',
    title: p.title,
    summary: p.summary,
    time: p.publishedAt,
    endsAt: null,
    latitude: p.latitude,
    longitude: p.longitude,
    locationLabel: shortPlace(p.locationLabel),
    url: p.url,
    rank: age < 3 * HOUR ? 3 : 2,
    pulse: age < 2 * HOUR,
    dangerTypes: [],
  };
}

export function eventItem(e: EventRadarEventDto): MapItem {
  const onMap = e.city !== 'CH' && e.latitude != null && e.longitude != null;
  return {
    id: `event:${e.id}`,
    kind: 'event',
    title: e.title,
    summary: e.description,
    time: e.startsAt,
    endsAt: e.endsAt,
    latitude: onMap ? e.latitude : null,
    longitude: onMap ? e.longitude : null,
    locationLabel: e.venue,
    url: e.url,
    rank: EVENT_RANK[e.size],
    pulse: false,
    dangerTypes: [],
    event: e,
  };
}

export function aircraftItem(a: MonitorMapAircraft): MapItem {
  return {
    id: `air:${a.icao24}`,
    kind: a.kind === 'helicopter' ? 'helicopter' : 'aircraft',
    title: a.callsign ?? a.icao24.toUpperCase(),
    summary: null,
    time: null,
    endsAt: null,
    latitude: a.latitude,
    longitude: a.longitude,
    locationLabel: null,
    url: null,
    rank: a.kind === 'helicopter' ? 3 : 1,
    pulse: false,
    dangerTypes: [],
    aircraft: a,
  };
}

/** Nominatim labels are long ("Bundesplatz, Altstadt, Bern, …, Schweiz"): keep the first two parts. */
function shortPlace(label: string | null): string | null {
  if (!label) return null;
  return label.split(',').slice(0, 2).map((s) => s.trim()).filter(Boolean).join(', ');
}

function startOfLocalDay(now: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Reports published inside the range. */
export function reportInRange(item: MapItem, range: RangeKey, now: number): boolean {
  if (!item.time) return false;
  return now - new Date(item.time).getTime() <= RANGE_DAYS[range] * DAY;
}

/** Events that run at some point between now and the end of the last day of the range. */
export function eventInRange(e: EventRadarEventDto, range: RangeKey, now: number): boolean {
  const rangeEnd = startOfLocalDay(now) + RANGE_DAYS[range] * DAY;
  return new Date(e.endsAt).getTime() >= now && new Date(e.startsAt).getTime() < rangeEnd;
}

/** Events that matter for the map: no holidays, nothing cancelled. */
export function isMapEvent(e: EventRadarEventDto): boolean {
  return e.size !== 'INFO' && e.status !== 'CANCELLED';
}

export type MapFilters = {
  layers: LayerState;
  range: RangeKey;
  dangerOnly: boolean;
};

export type MapData = {
  news: MonitorMapNewsMarker[];
  police: MonitorMapPoliceMarker[];
  aviation: MonitorMapAircraft[];
  events: EventRadarEventDto[];
};

export type VisibleItems = {
  reports: MapItem[];
  events: MapItem[];
  aircraft: MapItem[];
};

export function visibleItems(data: MapData, filters: MapFilters, now: number): VisibleItems {
  const { layers, range, dangerOnly } = filters;
  const reports: MapItem[] = [];
  if (layers.police) {
    for (const p of data.police) {
      const item = policeItem(p, now);
      if (reportInRange(item, range, now)) reports.push(item);
    }
  }
  if (layers.news) {
    for (const n of data.news) {
      if (dangerOnly && !isNewsSafetyRelevant(n)) continue;
      const item = newsItem(n, now);
      if (reportInRange(item, range, now)) reports.push(item);
    }
  }
  reports.sort((a, b) => (b.time ?? '').localeCompare(a.time ?? ''));

  const events = layers.events
    ? data.events
        .filter((e) => isMapEvent(e) && eventInRange(e, range, now))
        .map(eventItem)
        .sort((a, b) => eventOrder(a, b, now))
    : [];

  const aircraft = layers.aviation ? data.aviation.map(aircraftItem) : [];
  return { reports, events, aircraft };
}

/** Running events first, then by start; bigger first on the same start. */
function eventOrder(a: MapItem, b: MapItem, now: number): number {
  const runningA = new Date(a.time!).getTime() <= now ? 0 : 1;
  const runningB = new Date(b.time!).getTime() <= now ? 0 : 1;
  return runningA - runningB || (a.time ?? '').localeCompare(b.time ?? '') || b.rank - a.rank;
}

export type MapSummary = {
  safety: { count: number; top: MapItem | null; urgent: boolean };
  eventsToday: { count: number; top: MapItem | null };
  aviation: { planes: number; helicopters: number };
};

/** Status row: independent of the layer switches, so it always tells the whole story. */
export function summarize(data: MapData, now: number): MapSummary {
  const safety = [
    ...data.police.map((p) => policeItem(p, now)),
    ...data.news.filter(isNewsSafetyRelevant).map((n) => newsItem(n, now)),
  ]
    .filter((i) => reportInRange(i, 'today', now))
    .sort((a, b) => b.rank - a.rank || (b.time ?? '').localeCompare(a.time ?? ''));

  // Biggest first; on equal size an event that starts today beats one that has been running for days.
  const startsToday = (i: MapItem) => (new Date(i.time!).getTime() >= startOfLocalDay(now) ? 1 : 0);
  const today = data.events
    .filter((e) => isMapEvent(e) && eventInRange(e, 'today', now))
    .map(eventItem)
    .sort(
      (a, b) =>
        b.rank - a.rank ||
        startsToday(b) - startsToday(a) ||
        (b.event?.expectedVisitors ?? 0) - (a.event?.expectedVisitors ?? 0) ||
        (a.time ?? '').localeCompare(b.time ?? ''),
    );

  const helicopters = data.aviation.filter((a) => a.kind === 'helicopter').length;
  return {
    safety: { count: safety.length, top: safety[0] ?? null, urgent: safety.some((i) => i.rank >= 3) },
    eventsToday: { count: today.length, top: today[0] ?? null },
    aviation: { planes: data.aviation.length - helicopters, helicopters },
  };
}

export type MarkerProps = {
  id: string;
  kind: MapItemKind;
  icon: string;
  rank: number;
  pulse: boolean;
  /** Short name under event markers; empty for the rest. */
  label: string;
  /** Heading in degrees (aircraft only). */
  track: number;
};

const ICON_BY_KIND: Record<MapItemKind, string> = {
  police: ICON.police,
  news: ICON.news,
  event: ICON.event,
  aircraft: ICON.aircraft,
  helicopter: ICON.helicopter,
};

function shortLabel(title: string): string {
  return title.length > 30 ? `${title.slice(0, 28).trimEnd()}…` : title;
}

export function toFeatureCollection(items: MapItem[]): FeatureCollection<Point, MarkerProps> {
  const features: Array<Feature<Point, MarkerProps>> = [];
  for (const item of items) {
    if (item.latitude == null || item.longitude == null) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [item.longitude, item.latitude] },
      properties: {
        id: item.id,
        kind: item.kind,
        icon: ICON_BY_KIND[item.kind],
        rank: item.rank,
        pulse: item.pulse,
        label: item.kind === 'event' ? shortLabel(item.title) : '',
        track: item.aircraft?.trueTrack ?? 0,
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** Ring of `radiusKm` around a point, as a closed line. */
export function circleLine(lon: number, lat: number, radiusKm: number, steps = 96): Feature<LineString> {
  const coords: Array<[number, number]> = [];
  const dLat = radiusKm / 110.574;
  const dLon = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    coords.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return { type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: {} };
}
