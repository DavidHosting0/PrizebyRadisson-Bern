import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import {
  isNewsSafetyRelevant,
  type EventRadarEventDto,
  type EventRadarSize,
  type MonitorMapAircraft,
  type MonitorMapNewsMarker,
  type MonitorMapPoliceMarker,
  type MonitorMapStation,
  type MonitorMapTraffic,
  type MonitorMapTrafficCounter,
  type MonitorMapTrafficSituation,
  type MonitorMapTransit,
  type MonitorMapVehicle,
  type TrafficSeverity,
  type TransitDisruption,
  type TransitDisruptionsStatus,
  type TransitStop,
  type TransitStopStatus,
} from '@housekeeping/shared';
import { ICON, trafficIconId } from './map-icons';

/**
 * Everything the Monitor Map shows, in one shape: police reports, news, events, aircraft and
 * public transport (departures at the hotel, disruptions).
 * The map, the list and the status row all read these items.
 */

export type MapItemKind =
  | 'police'
  | 'news'
  | 'event'
  | 'aircraft'
  | 'helicopter'
  | 'transit'
  | 'disruption'
  | 'vehicle'
  | 'station'
  | 'roadSituation'
  | 'trafficCounter';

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
  /** Departures at the stops around the hotel (kind 'transit'). */
  stops?: TransitStop[];
  status?: TransitStopStatus;
  disruptionsStatus?: TransitDisruptionsStatus;
  disruption?: TransitDisruption;
  /** Bus, tram or train with its computed position (kind 'vehicle'). */
  vehicle?: MonitorMapVehicle;
  /** Station or stop; its departures are loaded when the card opens (kind 'station'). */
  station?: MonitorMapStation;
  /** Traffic message on a road: jam, accident, roadworks … (kind 'roadSituation'). */
  roadSituation?: MonitorMapTrafficSituation;
  /** Motorway counting station with speed and flow per direction (kind 'trafficCounter'). */
  trafficCounter?: MonitorMapTrafficCounter;
};

export type LayerKey = 'police' | 'news' | 'events' | 'aviation' | 'transit' | 'stops' | 'vehicles' | 'traffic';
export type LayerState = Record<LayerKey, boolean>;
export const LAYER_KEYS: LayerKey[] = ['police', 'news', 'events', 'traffic', 'transit', 'stops', 'vehicles', 'aviation'];

export type ViewKey = 'all' | 'safety' | 'events' | 'transit';
export const VIEW_KEYS: ViewKey[] = ['all', 'safety', 'events', 'transit'];
export const VIEW_LAYERS: Record<ViewKey, LayerState> = {
  // Buses, trams and trains are part of the overview too; they appear from zoom 11.5.
  // Stations show up only once zoomed in, so they stay on in the overview.
  // Road traffic belongs to the overview: jams and closures matter for guests arriving by car.
  all: { police: true, news: true, events: true, aviation: true, transit: true, stops: true, vehicles: true, traffic: true },
  safety: { police: true, news: true, events: false, aviation: true, transit: false, stops: false, vehicles: false, traffic: false },
  events: { police: false, news: false, events: true, aviation: false, transit: false, stops: false, vehicles: false, traffic: false },
  transit: { police: false, news: false, events: false, aviation: false, transit: true, stops: true, vehicles: true, traffic: false },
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

export const TRANSIT_HUB_ID = 'transit:hub';

const STATUS_ORDER: TransitStopStatus[] = ['unknown', 'ok', 'delays', 'disrupted'];

/** The worst state of the stops that answered; 'unknown' only when none did. */
export function worstStatus(stops: TransitStop[]): TransitStopStatus {
  let worst: TransitStopStatus = 'unknown';
  for (const s of stops) {
    if (STATUS_ORDER.indexOf(s.status) > STATUS_ORDER.indexOf(worst)) worst = s.status;
  }
  return worst;
}

/** One marker for all stops around the hotel; it sits next to the hotel pin, the list jumps to the nearest stop. */
export function transitHubItem(transit: MonitorMapTransit, title: string): MapItem | null {
  const anchor = transit.stops.reduce<TransitStop | null>(
    (best, s) => (!best || s.distanceMeters < best.distanceMeters ? s : best),
    null,
  );
  if (!anchor) return null;
  const status = worstStatus(transit.stops);
  return {
    id: TRANSIT_HUB_ID,
    kind: 'transit',
    title,
    summary: null,
    time: transit.departuresFetchedAt,
    endsAt: null,
    latitude: anchor.latitude,
    longitude: anchor.longitude,
    locationLabel: anchor.name,
    url: null,
    rank: status === 'disrupted' ? 3 : 2,
    pulse: false,
    dangerTypes: [],
    stops: transit.stops,
    status,
    disruptionsStatus: transit.disruptionsStatus,
  };
}

export const VEHICLE_ID_PREFIX = 'vehicle:';

/** A bus, tram or train for the detail card; on the map vehicles have their own moving layer. */
export function vehicleItem(v: MonitorMapVehicle): MapItem {
  const [lon, lat] = v.path[0] ?? [null, null];
  return {
    id: `${VEHICLE_ID_PREFIX}${v.id}`,
    kind: 'vehicle',
    title: v.destination ? `${v.line} → ${v.destination}` : v.line,
    summary: null,
    time: null,
    endsAt: new Date(v.endsAt).toISOString(),
    latitude: lat,
    longitude: lon,
    locationLabel: null,
    url: null,
    rank: 1,
    pulse: false,
    dangerTypes: [],
    vehicle: v,
  };
}

export const STATION_ID_PREFIX = 'station:';

/** "Bern, Viktoriaplatz" reads as "Viktoriaplatz" on a map of Bern; railway stations keep their name. */
export function stationLabel(s: MonitorMapStation): string {
  return s.modes.includes('train') ? s.name : s.name.replace(/^Bern,\s*/, '') || s.name;
}

/** A station or stop; on the map stations have their own layer that fills in while zooming in. */
export function stationItem(s: MonitorMapStation): MapItem {
  return {
    id: `${STATION_ID_PREFIX}${s.id}`,
    kind: 'station',
    title: s.name,
    summary: null,
    time: null,
    endsAt: null,
    latitude: s.latitude,
    longitude: s.longitude,
    locationLabel: s.lines.slice(0, 8).join(' '),
    url: null,
    rank: 1,
    pulse: false,
    dangerTypes: [],
    station: s,
  };
}

export function disruptionItem(d: TransitDisruption): MapItem {
  return {
    id: `disruption:${d.id}`,
    kind: 'disruption',
    title: d.title,
    summary: d.description,
    time: d.startsAt,
    endsAt: d.endsAt,
    latitude: d.latitude,
    longitude: d.longitude,
    locationLabel: d.locationLabel,
    url: null,
    rank: d.severity === 'major' ? 3 : 2,
    pulse: false,
    dangerTypes: [],
    disruption: d,
  };
}

export const ROAD_ID_PREFIX = 'road:';
export const COUNTER_ID_PREFIX = 'counter:';

const SEVERITY_RANK: Record<TrafficSeverity, MapItem['rank']> = { high: 3, medium: 2, low: 1 };

/** "A1 Neufeld → Grauholz"; a message at one place names only that place. */
export function roadSituationTitle(s: MonitorMapTrafficSituation): string {
  const place = s.from && s.to && s.from !== s.to ? `${s.from} → ${s.to}` : (s.to ?? s.from ?? '');
  const title = [s.road, place].filter(Boolean).join(' ');
  if (title) return title;
  const text = s.text?.trim() ?? '';
  return text.length > 60 ? `${text.slice(0, 58).trimEnd()}…` : text || s.id;
}

/** Accidents and closures first, planned roadworks last. */
function roadSituationRank(s: MonitorMapTrafficSituation): MapItem['rank'] {
  if (s.upcoming) return 1;
  if (s.kind === 'accident') return s.severity === 'high' ? 4 : 3;
  if (s.kind === 'closure') return 3;
  return SEVERITY_RANK[s.severity];
}

export function roadSituationItem(s: MonitorMapTrafficSituation): MapItem {
  return {
    id: `${ROAD_ID_PREFIX}${s.id}`,
    kind: 'roadSituation',
    title: roadSituationTitle(s),
    summary: s.text,
    time: s.startsAt ?? s.updatedAt,
    endsAt: s.endsAt,
    latitude: s.latitude,
    longitude: s.longitude,
    locationLabel: null,
    url: null,
    rank: roadSituationRank(s),
    pulse: false,
    dangerTypes: [],
    roadSituation: s,
  };
}

export function trafficCounterItem(c: MonitorMapTrafficCounter): MapItem {
  return {
    id: `${COUNTER_ID_PREFIX}${c.id}`,
    kind: 'trafficCounter',
    title: [c.road, c.name].filter(Boolean).join(' ') || c.id,
    summary: null,
    time: c.measuredAt,
    endsAt: null,
    latitude: c.latitude,
    longitude: c.longitude,
    locationLabel: null,
    url: null,
    rank: c.level === 'jam' ? 3 : c.level === 'slow' ? 2 : 1,
    pulse: false,
    dangerTypes: [],
    trafficCounter: c,
  };
}

/** Jams, accidents and closures happening now; roadworks and planned messages are counted apart. */
export function isTrafficIncident(s: MonitorMapTrafficSituation): boolean {
  return !s.upcoming && s.kind !== 'roadworks';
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
  transit: MonitorMapTransit | null;
  traffic?: MonitorMapTraffic | null;
};

export type VisibleItems = {
  reports: MapItem[];
  events: MapItem[];
  aircraft: MapItem[];
  transitHub: MapItem | null;
  disruptions: MapItem[];
  roadSituations: MapItem[];
  trafficCounters: MapItem[];
};

export function visibleItems(
  data: MapData,
  filters: MapFilters,
  now: number,
  transitTitle = 'ÖV',
): VisibleItems {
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
  const transitHub = layers.transit && data.transit ? transitHubItem(data.transit, transitTitle) : null;
  const disruptions = layers.transit && data.transit ? data.transit.disruptions.map(disruptionItem) : [];
  // Traffic messages are current by nature: the time range does not apply to them.
  const traffic = layers.traffic ? data.traffic : null;
  const roadSituations = (traffic?.situations.items ?? []).map(roadSituationItem);
  const trafficCounters = (traffic?.counters.items ?? []).map(trafficCounterItem);
  return { reports, events, aircraft, transitHub, disruptions, roadSituations, trafficCounters };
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
  transit: {
    available: boolean;
    status: TransitStopStatus;
    delayed: number;
    cancelled: number;
    disruptions: number;
    topDisruption: MapItem | null;
  };
  traffic: {
    /** A key is stored for at least one of the two ASTRA sources. */
    configured: boolean;
    /** At least one of the two ASTRA sources answers. */
    available: boolean;
    incidents: number;
    roadworks: number;
    top: MapItem | null;
    /** Counters measuring slow traffic or a jam right now. */
    slow: number;
    slowTop: MapItem | null;
    alert: boolean;
  };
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
  const stops = data.transit?.stops ?? [];
  const disruptions = (data.transit?.disruptions ?? []).map(disruptionItem).sort((a, b) => b.rank - a.rank);
  const situations = data.traffic?.situations.items ?? [];
  const incidents = situations.filter(isTrafficIncident).map(roadSituationItem).sort((a, b) => b.rank - a.rank);
  const slow = (data.traffic?.counters.items ?? [])
    .filter((c) => c.level === 'slow' || c.level === 'jam')
    .map(trafficCounterItem)
    .sort((a, b) => b.rank - a.rank);
  return {
    safety: { count: safety.length, top: safety[0] ?? null, urgent: safety.some((i) => i.rank >= 3) },
    eventsToday: { count: today.length, top: today[0] ?? null },
    aviation: { planes: data.aviation.length - helicopters, helicopters },
    transit: {
      available: stops.length > 0,
      status: worstStatus(stops),
      delayed: stops.reduce((n, s) => n + s.delayedCount, 0),
      cancelled: stops.reduce((n, s) => n + s.cancelledCount, 0),
      disruptions: disruptions.length,
      topDisruption: disruptions[0] ?? null,
    },
    traffic: {
      configured:
        !!data.traffic && (data.traffic.situations.status !== 'no-key' || data.traffic.counters.status !== 'no-key'),
      available: !!data.traffic && (data.traffic.situations.status === 'ok' || data.traffic.counters.status === 'ok'),
      incidents: incidents.length,
      roadworks: situations.filter((s) => !s.upcoming && s.kind === 'roadworks').length,
      top: incidents[0] ?? null,
      slow: slow.length,
      slowTop: slow[0] ?? null,
      alert: incidents.some((i) => i.rank >= 3) || slow.some((c) => c.trafficCounter?.level === 'jam'),
    },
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
  transit: ICON.transitOk,
  disruption: ICON.disruption,
  vehicle: ICON.transitOk,
  station: ICON.transitOk,
  roadSituation: trafficIconId('other'),
  trafficCounter: trafficIconId('other'),
};

const TRANSIT_ICON: Record<TransitStopStatus, string> = {
  ok: ICON.transitOk,
  delays: ICON.transitDelays,
  disrupted: ICON.transitDisrupted,
  unknown: ICON.transitUnknown,
};

function iconFor(item: MapItem): string {
  return item.kind === 'transit' ? TRANSIT_ICON[item.status ?? 'unknown'] : ICON_BY_KIND[item.kind];
}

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
        icon: iconFor(item),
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
