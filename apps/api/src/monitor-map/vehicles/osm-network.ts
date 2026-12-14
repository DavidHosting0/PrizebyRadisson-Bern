import type { Bbox } from './gtfs-region';

/**
 * Streets, tram tracks and railway lines around Bern from OpenStreetMap (Overpass API). The
 * timetable only knows the stops; this network lets buses drive on streets and trams and
 * trains on their tracks between them. Fetched about once a month and kept on disk.
 * Motorways are also kept as their own network, for the traffic messages and counters.
 */

export type NetworkKind = 'road' | 'tram' | 'rail' | 'motorway';

/** Version 2 added the motorway network; older files are fetched again. */
export const OSM_NETWORK_VERSION = 2;

export type OsmNetwork = {
  version: typeof OSM_NETWORK_VERSION;
  fetchedAt: string;
  bbox: Bbox;
  /** Node positions in millionths of a degree. */
  lat: number[];
  lon: number[];
  /**
   * [kinds ("road", "road,motorway", "tram", "rail", "tram,rail"), oneway (0 both, 1 forward, -1 backward), node
   * indexes, cost factor (side streets cost more, so buses stay on their main roads)].
   */
  ways: Array<[string, number, number[], number]>;
};

export const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

const ROAD_CLASSES =
  'motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|busway|bus_guideway|road';

export function overpassQuery(b: Bbox): string {
  const box = `(${b.minLat},${b.minLon},${b.maxLat},${b.maxLon})`;
  return [
    '[out:json][timeout:180];',
    '(',
    `way["highway"~"^(${ROAD_CLASSES})$"]${box};`,
    // Pedestrian zones and service roads only where buses may drive (Bern old town).
    `way["highway"~"^(service|pedestrian)$"]["bus"~"^(yes|designated)$"]${box};`,
    `way["highway"~"^(service|pedestrian)$"]["psv"~"^(yes|designated)$"]${box};`,
    `way["railway"~"^(rail|narrow_gauge|light_rail|tram)$"]["service"!~"^(yard|spur)$"]${box};`,
    ');',
    'out tags geom;',
  ].join('');
}

type OverpassWay = {
  type: string;
  nodes?: number[];
  geometry?: Array<{ lat: number; lon: number } | null>;
  tags?: Record<string, string>;
};

const ROAD_COST: Record<string, number> = {
  busway: 0.9,
  bus_guideway: 0.9,
  unclassified: 1.25,
  road: 1.3,
  residential: 1.45,
  living_street: 2,
};
const OPEN = /^(yes|designated|permissive)$/;
const CLOSED = /^(no|private|agricultural|forestry|delivery|destination)$/;

/** Which networks a way belongs to, in which direction it may be used, and what it costs. */
export function classifyWay(tags: Record<string, string>): { kinds: NetworkKind[]; oneway: number; cost: number } | null {
  const kinds: NetworkKind[] = [];
  const railway = tags.railway;
  if (railway === 'tram') kinds.push('tram');
  else if (railway === 'light_rail') kinds.push('tram', 'rail');
  else if (railway === 'rail' || railway === 'narrow_gauge') kinds.push('rail');
  if (tags.highway) kinds.push('road');
  if (/^(motorway|trunk)(_link)?$/.test(tags.highway ?? '')) kinds.push('motorway');
  if (kinds.length === 0) return null;

  const tag = tags.oneway;
  let oneway = tag === 'yes' || tag === '1' || tag === 'true' ? 1 : tag === '-1' || tag === 'reverse' ? -1 : 0;
  if (kinds.includes('road') && tag !== 'no') {
    if (tags.junction === 'roundabout' || tags.junction === 'circular') oneway = 1;
    if (tags.highway === 'motorway' || tags.highway === 'motorway_link') oneway = 1;
    // Contraflow bus lanes: buses may use the street both ways.
    if (tags['oneway:bus'] === 'no' || tags['oneway:psv'] === 'no') oneway = 0;
  }
  let cost = 1;
  if (tags.highway) {
    const busAllowed = OPEN.test(tags.bus ?? '') || OPEN.test(tags.psv ?? '');
    if (busAllowed) cost = 0.95;
    else {
      cost = ROAD_COST[tags.highway] ?? 1;
      // Closed to traffic and not opened for buses: only as a last resort.
      if (CLOSED.test(tags.access ?? '') || CLOSED.test(tags.motor_vehicle ?? '') || CLOSED.test(tags.vehicle ?? '')) cost = 4;
    }
  }
  return { kinds, oneway, cost };
}

/**
 * Ways meet where they share a point. "out tags geom" leaves out the node numbers (smaller
 * answer), so points are matched by their coordinates, which OpenStreetMap gives to 7 decimals.
 */
export function parseOverpass(json: { elements?: OverpassWay[] }, bbox: Bbox): OsmNetwork {
  const index = new Map<string, number>();
  const lat: number[] = [];
  const lon: number[] = [];
  const ways: OsmNetwork['ways'] = [];
  for (const el of json.elements ?? []) {
    if (el.type !== 'way' || !el.geometry || el.geometry.length < 2) continue;
    const kind = classifyWay(el.tags ?? {});
    if (!kind) continue;
    const nodes: number[] = [];
    el.geometry.forEach((g, i) => {
      if (!g) return;
      const id = el.nodes?.[i] != null ? `n${el.nodes[i]}` : `${Math.round(g.lat * 1e7)}:${Math.round(g.lon * 1e7)}`;
      let idx = index.get(id);
      if (idx === undefined) {
        idx = lat.push(Math.round(g.lat * 1e6)) - 1;
        lon.push(Math.round(g.lon * 1e6));
        index.set(id, idx);
      }
      nodes.push(idx);
    });
    if (nodes.length >= 2) ways.push([kind.kinds.join(','), kind.oneway, nodes, kind.cost]);
  }
  return { version: OSM_NETWORK_VERSION, fetchedAt: new Date().toISOString(), bbox, lat, lon, ways };
}

export async function fetchOsmNetwork(bbox: Bbox, userAgent: string): Promise<OsmNetwork> {
  const res = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'User-Agent': userAgent, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ data: overpassQuery(bbox) }).toString(),
    signal: AbortSignal.timeout(5 * 60_000),
  });
  if (!res.ok) throw new Error(`OpenStreetMap (Overpass) antwortet mit HTTP ${res.status}.`);
  const network = parseOverpass((await res.json()) as { elements?: OverpassWay[] }, bbox);
  if (network.ways.length < 100) throw new Error('OpenStreetMap lieferte kaum Strassen; später nochmals versuchen.');
  return network;
}
