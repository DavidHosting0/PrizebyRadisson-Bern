import type { OsmNetwork } from '../vehicles/osm-network';
import { distanceM, encodeShape, RouteGraph, simplify } from '../vehicles/route-shapes';
import { segmentKey, stepTmc, tmcPoint, type TmcPoint } from './tmc';

/**
 * Where the stretches between neighbouring TMC codes run: on the motorway for motorway codes, on
 * the streets for the rest. Computed once per OpenStreetMap download (in the build worker) and
 * kept on disk; a stretch without a sensible route stays a straight line.
 */

export type TmcSegmentsFile = {
  version: 1;
  builtAt: string;
  networkFetchedAt: string;
  tmcVersion: string;
  /** "from>to" → [lon, lat] points encoded like the vehicle routes; empty = straight line. */
  segments: Record<string, number[]>;
};

type Graphs = { directed: RouteGraph; undirected: RouteGraph };

/** Junction codes sit in the middle of an interchange, often away from the carriageway. */
const SNAP_RADIUS_M = { motorway: 300, road: 150 };
const SNAP_CANDIDATES = 10;
const ROUTE_TRIES = 12;
const MAX_DETOUR_FACTOR = 1.7;
const MAX_DETOUR_EXTRA_M = 600;

function routeBetween(graph: RouteGraph, a: TmcPoint, b: TmcPoint, radius: number): Array<[number, number]> | null {
  const straight = distanceM(a.lat, a.lon, b.lat, b.lon);
  const limit = straight * MAX_DETOUR_FACTOR + MAX_DETOUR_EXTRA_M;
  const snap = (p: TmcPoint) =>
    graph.nearest(p.lat, p.lon, radius, SNAP_CANDIDATES).map((node) => ({
      node,
      gap: distanceM(p.lat, p.lon, graph.lat[node], graph.lon[node]),
    }));
  const from = snap(a);
  const to = snap(b);
  const tries: Array<{ f: number; t: number; gap: number }> = [];
  for (const f of from) {
    for (const t of to) {
      if (f.node !== t.node && graph.part[f.node] === graph.part[t.node]) tries.push({ f: f.node, t: t.node, gap: f.gap + t.gap });
    }
  }
  tries.sort((x, y) => x.gap - y.gap);
  // The shortest of a few: a code may lie nearer to the carriageway of the other direction.
  let best: { nodes: number[]; total: number } | null = null;
  for (const { f, t, gap } of tries.slice(0, ROUTE_TRIES)) {
    const found = graph.route(f, t);
    if (!found || found.length > limit) continue;
    const total = found.length + gap;
    if (!best || total < best.total) best = { nodes: found.nodes, total };
  }
  if (!best || best.nodes.length < 2) return null;
  return [[a.lon, a.lat], ...best.nodes.map((i): [number, number] => [graph.lon[i], graph.lat[i]]), [b.lon, b.lat]];
}

/** Route of one stretch in the direction of travel; one-way rules hold, so each direction gets its own carriageway. */
export function routeSegment(graphs: { motorway: Graphs | null; road: Graphs | null }, a: TmcPoint, b: TmcPoint): Array<[number, number]> | null {
  const motorway = /^A\d/.test(a.road ?? '') || /^A\d/.test(b.road ?? '');
  if (motorway && graphs.motorway) {
    const found = routeBetween(graphs.motorway.directed, a, b, SNAP_RADIUS_M.motorway);
    if (found) return found;
  }
  if (graphs.road) return routeBetween(graphs.road.directed, a, b, SNAP_RADIUS_M.road);
  return null;
}

export function buildTmcSegments(
  network: OsmNetwork,
  pairs: Array<[TmcPoint, TmcPoint]>,
  existing: Record<string, number[]>,
  log: (message: string) => void = () => undefined,
): { segments: Record<string, number[]>; routed: number } {
  const graphsOf = (kind: 'motorway' | 'road'): Graphs | null => {
    const directed = new RouteGraph(network, kind, true);
    if (directed.size === 0) return null;
    return { directed, undirected: directed };
  };
  const graphs = { motorway: graphsOf('motorway'), road: graphsOf('road') };
  log(`Netz Autobahn: ${graphs.motorway?.directed.size ?? 0} Knoten, Strassen: ${graphs.road?.directed.size ?? 0}`);
  const segments: Record<string, number[]> = {};
  let routed = 0;
  for (const [a, b] of pairs) {
    const key = segmentKey(a.code, b.code);
    if (existing[key]) {
      segments[key] = existing[key];
      if (existing[key].length > 0) routed++;
      continue;
    }
    const points = routeSegment(graphs, a, b);
    segments[key] = points ? encodeShape(simplify(points, 3)) : [];
    if (points) routed++;
  }
  log(`${routed} von ${pairs.length} Abschnitten auf Strasse oder Autobahn gelegt`);
  return { segments, routed };
}

// ------------------------------------------------------------------ paths from stored stretches

type Segments = Record<string, number[]> | null;

function decode(encoded: number[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i + 1 < encoded.length; i += 2) {
    x += encoded[i];
    y += encoded[i + 1];
    out.push([x / 1e5, y / 1e5]);
  }
  return out;
}

/** One stretch: its route, or the straight line between the two codes. */
export function segmentPath(segments: Segments, from: TmcPoint, to: TmcPoint): Array<[number, number]> {
  const encoded = segments?.[segmentKey(from.code, to.code)];
  if (encoded && encoded.length >= 4) return decode(encoded);
  return [
    [from.lon, from.lat],
    [to.lon, to.lat],
  ];
}

/** The line along consecutive codes (in the direction of travel). */
export function chainPath(segments: Segments, codes: number[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i + 1 < codes.length; i++) {
    const a = tmcPoint(codes[i]);
    const b = tmcPoint(codes[i + 1]);
    if (!a || !b) continue;
    const piece = segmentPath(segments, a, b);
    out.push(...(out.length > 0 ? piece.slice(1) : piece));
  }
  if (out.length === 0 && codes.length === 1) {
    const p = tmcPoint(codes[0]);
    if (p) out.push([p.lon, p.lat]);
  }
  return out;
}

/** Shortest distance in metres from a point to a line. */
export function distanceToPath(lat: number, lon: number, path: Array<[number, number]>): number {
  let best = Infinity;
  const kx = Math.cos(lat * (Math.PI / 180)) * 111_320;
  const ky = 110_574;
  for (let i = 0; i + 1 < path.length; i++) {
    const ax = (path[i][0] - lon) * kx;
    const ay = (path[i][1] - lat) * ky;
    const bx = (path[i + 1][0] - lon) * kx;
    const by = (path[i + 1][1] - lat) * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  if (path.length === 1) best = Math.hypot((path[0][0] - lon) * kx, (path[0][1] - lat) * ky);
  return best;
}

/** How far a counter may lie from the stretch it is drawn on. */
const COUNTER_STRETCH_MAX_M = 400;

/**
 * The stretch a counter measures: of the two stretches at its code (towards it and away from it,
 * in its direction of travel) the one that passes closest to the counter.
 */
export function counterStretch(
  segments: Segments,
  code: number,
  direction: 'positive' | 'negative',
  lat: number,
  lon: number,
): Array<[number, number]> | null {
  const at = tmcPoint(code);
  if (!at) return null;
  const back = stepTmc(at, direction === 'positive' ? 'negative' : 'positive');
  const ahead = stepTmc(at, direction);
  let best: { path: Array<[number, number]>; d: number } | null = null;
  for (const [a, b] of [
    [back, at],
    [at, ahead],
  ] as Array<[TmcPoint | null, TmcPoint | null]>) {
    if (!a || !b) continue;
    const path = segmentPath(segments, a, b);
    const d = distanceToPath(lat, lon, path);
    if (!best || d < best.d) best = { path, d };
  }
  return best && best.d <= COUNTER_STRETCH_MAX_M ? best.path : null;
}
