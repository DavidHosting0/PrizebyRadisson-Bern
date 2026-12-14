import type { VehicleMode } from '@housekeeping/shared';
import { inBbox, type Bbox, type RegionTimetable } from './gtfs-region';
import type { NetworkKind, OsmNetwork } from './osm-network';

/**
 * The route a vehicle takes between two stops: the shortest way on the right network (streets for
 * buses, tram tracks for trams, railway lines for trains), found with A*. Computed once per pair
 * of stops and kept with the timetable; where no sensible route exists, a straight line stays.
 */

const EARTH = 6_371_000;
const RAD = Math.PI / 180;

export function distanceM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const x = (lon2 - lon1) * RAD * Math.cos(((lat1 + lat2) / 2) * RAD);
  const y = (lat2 - lat1) * RAD;
  return Math.sqrt(x * x + y * y) * EARTH;
}

export const MODE_NETWORK: Partial<Record<VehicleMode, NetworkKind>> = { bus: 'road', tram: 'tram', train: 'rail' };

/** How far a stop may lie from its street or track. */
const SNAP_RADIUS: Record<NetworkKind, number> = { road: 60, tram: 60, rail: 220, motorway: 120 };
/** Smallest cost factor of any way (keeps the A* estimate below the real cost). */
const MIN_COST = 0.9;
/** A route longer than this compared with the straight line is a wrong turn: keep the straight line. */
const MAX_DETOUR_FACTOR = 2.6;
const MAX_DETOUR_EXTRA_M = 400;
const MAX_EXPAND = 250_000;
/** Street or track points looked at near each stop, and routes tried between them. */
const SNAP_CANDIDATES = 8;
/** Long straight pieces get extra points, so a stop finds its street or track close by. */
const MAX_EDGE_M = 20;
const ROUTE_TRIES = 6;
/** Nodes this close to the edge of the network count as ways out of the map area. */
const EXIT_MARGIN_M = 80;
/** Beyond the network the straight line counts a bit more, so routes stay on their line up to the edge. */
const OFF_NETWORK_FACTOR = 1.5;

class Heap {
  private keys: number[] = [];
  private vals: number[] = [];
  get size() {
    return this.keys.length;
  }
  push(key: number, val: number) {
    const k = this.keys;
    const v = this.vals;
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p];
      v[i] = v[p];
      i = p;
    }
    k[i] = key;
    v[i] = val;
  }
  /** Removes the smallest entry and returns its value. */
  pop(): number {
    const k = this.keys;
    const v = this.vals;
    const top = v[0];
    const lastK = k.pop()!;
    const lastV = v.pop()!;
    if (k.length > 0) {
      let i = 0;
      const n = k.length;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && k[r] < k[l] ? r : l;
        if (k[c] >= lastK) break;
        k[i] = k[c];
        v[i] = v[c];
        i = c;
      }
      k[i] = lastK;
      v[i] = lastV;
    }
    return top;
  }
  peekKey(): number {
    return this.keys[0];
  }
  clear() {
    this.keys.length = 0;
    this.vals.length = 0;
  }
}

/** One network (streets, tram or rail) as a graph with a grid for finding the nearest node. */
export class RouteGraph {
  readonly lat: Float64Array;
  readonly lon: Float64Array;
  private readonly start: Int32Array;
  private readonly to: Int32Array;
  private readonly len: Float32Array;
  private readonly grid = new Map<string, number[]>();
  private readonly exit: Uint8Array;
  /** Connected part of the network each node belongs to (tracks of different railways often do not meet). */
  readonly part: Int32Array;
  // Search state, reused between searches (a generation stamp marks what is current).
  private readonly g: Float64Array;
  private readonly prev: Int32Array;
  private readonly seen: Int32Array;
  private generation = 0;
  private readonly heap = new Heap();

  constructor(
    net: OsmNetwork,
    kind: NetworkKind,
    respectOneway: boolean,
    readonly bbox: Bbox = net.bbox,
  ) {
    // Keep only the nodes of this network.
    const remap = new Int32Array(net.lat.length).fill(-1);
    const lat: number[] = [];
    const lon: number[] = [];
    const edges: number[] = [];
    const costs: number[] = [];
    for (const [kinds, oneway, nodes, wayCost] of net.ways) {
      if (!kinds.split(',').includes(kind)) continue;
      const cost = kind === 'road' ? Math.max(MIN_COST, wayCost ?? 1) : 1;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (remap[n] < 0) {
          remap[n] = lat.length;
          lat.push(net.lat[n] / 1e6);
          lon.push(net.lon[n] / 1e6);
        }
        if (i === 0) continue;
        const a = remap[nodes[i - 1]];
        const b = remap[n];
        const forward = !respectOneway || oneway >= 0;
        const backward = !respectOneway || oneway <= 0;
        const link = (from: number, to: number) => {
          if (forward) {
            edges.push(from, to);
            costs.push(cost);
          }
          if (backward) {
            edges.push(to, from);
            costs.push(cost);
          }
        };
        const pieces = Math.ceil(distanceM(lat[a], lon[a], lat[b], lon[b]) / MAX_EDGE_M);
        let previous = a;
        for (let k = 1; k < pieces; k++) {
          const f = k / pieces;
          const extra = lat.push(lat[a] + (lat[b] - lat[a]) * f) - 1;
          lon.push(lon[a] + (lon[b] - lon[a]) * f);
          link(previous, extra);
          previous = extra;
        }
        link(previous, b);
      }
    }
    const n = lat.length;
    this.lat = Float64Array.from(lat);
    this.lon = Float64Array.from(lon);
    const count = new Int32Array(n + 1);
    for (let i = 0; i < edges.length; i += 2) count[edges[i] + 1]++;
    for (let i = 0; i < n; i++) count[i + 1] += count[i];
    this.start = count;
    this.to = new Int32Array(edges.length / 2);
    this.len = new Float32Array(edges.length / 2);
    const fill = count.slice(0, n);
    for (let i = 0; i < edges.length; i += 2) {
      const a = edges[i];
      const b = edges[i + 1];
      const slot = fill[a]++;
      this.to[slot] = b;
      this.len[slot] = distanceM(this.lat[a], this.lon[a], this.lat[b], this.lon[b]) * costs[i / 2];
    }
    // Connected parts (union–find over all edges, direction ignored).
    const root = Int32Array.from({ length: n }, (_, i) => i);
    const find = (i: number): number => {
      while (root[i] !== i) {
        root[i] = root[root[i]];
        i = root[i];
      }
      return i;
    };
    for (let i = 0; i < edges.length; i += 2) {
      const a = find(edges[i]);
      const b = find(edges[i + 1]);
      if (a !== b) root[a] = b;
    }
    this.part = new Int32Array(n);
    for (let i = 0; i < n; i++) this.part[i] = find(i);
    this.exit = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const key = this.cell(this.lat[i], this.lon[i]);
      const list = this.grid.get(key);
      if (list) list.push(i);
      else this.grid.set(key, [i]);
      const edge = Math.min(
        distanceM(this.lat[i], this.lon[i], this.bbox.minLat, this.lon[i]),
        distanceM(this.lat[i], this.lon[i], this.bbox.maxLat, this.lon[i]),
        distanceM(this.lat[i], this.lon[i], this.lat[i], this.bbox.minLon),
        distanceM(this.lat[i], this.lon[i], this.lat[i], this.bbox.maxLon),
      );
      if (edge < EXIT_MARGIN_M) this.exit[i] = 1;
    }
    this.g = new Float64Array(n);
    this.prev = new Int32Array(n);
    this.seen = new Int32Array(n);
  }

  get size() {
    return this.lat.length;
  }

  private cell(lat: number, lon: number) {
    return `${Math.floor(lat / 0.001)}:${Math.floor(lon / 0.0015)}`;
  }

  /** Up to `k` nodes within `radius` metres, nearest first. */
  nearest(lat: number, lon: number, radius: number, k = 3): number[] {
    const found: Array<[number, number]> = [];
    const cy = Math.floor(lat / 0.001);
    const cx = Math.floor(lon / 0.0015);
    const ry = Math.ceil(radius / 111 / 1) + 1;
    const rx = Math.ceil(radius / 76 / 1.5) + 1;
    for (let y = cy - ry; y <= cy + ry; y++) {
      for (let x = cx - rx; x <= cx + rx; x++) {
        for (const i of this.grid.get(`${y}:${x}`) ?? []) {
          if (this.start[i + 1] === this.start[i]) continue;
          const d = distanceM(lat, lon, this.lat[i], this.lon[i]);
          if (d <= radius) found.push([d, i]);
        }
      }
    }
    found.sort((a, b) => a[0] - b[0]);
    return found.slice(0, k).map((f) => f[1]);
  }

  private path(end: number): number[] {
    const out: number[] = [];
    for (let i = end; i >= 0; i = this.prev[i]) out.push(i);
    return out.reverse();
  }

  private begin(src: number) {
    this.generation++;
    this.heap.clear();
    this.seen[src] = this.generation;
    this.g[src] = 0;
    this.prev[src] = -1;
  }

  /** Length in metres along a list of nodes. */
  lengthOf(nodes: number[]): number {
    let total = 0;
    for (let i = 1; i < nodes.length; i++) {
      total += distanceM(this.lat[nodes[i - 1]], this.lon[nodes[i - 1]], this.lat[nodes[i]], this.lon[nodes[i]]);
    }
    return total;
  }

  /** Cheapest route between two nodes (A*), or null. */
  route(src: number, dst: number): { nodes: number[]; length: number } | null {
    this.begin(src);
    const h = (i: number) => distanceM(this.lat[i], this.lon[i], this.lat[dst], this.lon[dst]) * MIN_COST;
    this.heap.push(h(src), src);
    let expanded = 0;
    while (this.heap.size > 0) {
      const u = this.heap.pop();
      if (u === dst) {
        const nodes = this.path(dst);
        return { nodes, length: this.lengthOf(nodes) };
      }
      if (++expanded > MAX_EXPAND) return null;
      const gu = this.g[u];
      for (let e = this.start[u]; e < this.start[u + 1]; e++) {
        const v = this.to[e];
        const gv = gu + this.len[e];
        if (this.seen[v] === this.generation && gv >= this.g[v]) continue;
        this.seen[v] = this.generation;
        this.g[v] = gv;
        this.prev[v] = u;
        this.heap.push(gv + h(v), v);
      }
    }
    return null;
  }

  /**
   * Route from a node towards a stop outside the network: to the way out of the map area that
   * leaves the least straight distance to the stop (Dijkstra with a virtual end node).
   */
  routeOut(src: number, lat: number, lon: number): number[] | null {
    this.begin(src);
    this.heap.push(0, src);
    let expanded = 0;
    while (this.heap.size > 0) {
      const u = this.heap.pop();
      if (u < 0) return this.path(-u - 1);
      if (++expanded > MAX_EXPAND) return null;
      const gu = this.g[u];
      if (this.exit[u]) this.heap.push(gu + distanceM(this.lat[u], this.lon[u], lat, lon) * OFF_NETWORK_FACTOR, -u - 1);
      for (let e = this.start[u]; e < this.start[u + 1]; e++) {
        const v = this.to[e];
        const gv = gu + this.len[e];
        if (this.seen[v] === this.generation && gv >= this.g[v]) continue;
        this.seen[v] = this.generation;
        this.g[v] = gv;
        this.prev[v] = u;
        this.heap.push(gv, v);
      }
    }
    return null;
  }
}

/** Douglas–Peucker in local metres; keeps the first and last point. */
export function simplify(points: Array<[number, number]>, toleranceM: number): Array<[number, number]> {
  if (points.length <= 2) return points;
  const lat0 = points[0][1];
  const kx = RAD * Math.cos(lat0 * RAD) * EARTH;
  const ky = RAD * EARTH;
  const xy = points.map(([lon, lat]) => [lon * kx, lat * ky]);
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = xy[a];
    const [bx, by] = xy[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let worst = -1;
    let worstD = toleranceM;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = xy[i];
      let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d > worstD) {
        worstD = d;
        worst = i;
      }
    }
    if (worst > 0) {
      keep[worst] = 1;
      stack.push([a, worst], [worst, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** [lon, lat] points as whole numbers of 1e-5 degrees (about a metre), each relative to the one before. */
export function encodeShape(points: Array<[number, number]>): number[] {
  const out: number[] = [];
  let plon = 0;
  let plat = 0;
  for (const [lon, lat] of points) {
    const x = Math.round(lon * 1e5);
    const y = Math.round(lat * 1e5);
    out.push(x - plon, y - plat);
    plon = x;
    plat = y;
  }
  return out;
}

export type DecodedShape = { lon: Float64Array; lat: Float64Array; cum: Float64Array; length: number };

export function decodeShape(encoded: number[]): DecodedShape {
  const n = encoded.length / 2;
  const lon = new Float64Array(n);
  const lat = new Float64Array(n);
  const cum = new Float64Array(n);
  let x = 0;
  let y = 0;
  for (let i = 0; i < n; i++) {
    x += encoded[2 * i];
    y += encoded[2 * i + 1];
    lon[i] = x / 1e5;
    lat[i] = y / 1e5;
    if (i > 0) cum[i] = cum[i - 1] + distanceM(lat[i - 1], lon[i - 1], lat[i], lon[i]);
  }
  return { lon, lat, cum, length: n > 0 ? cum[n - 1] : 0 };
}

export function shapeKey(mode: VehicleMode, stopA: string, stopB: string): string {
  return `${mode}|${stopA}|${stopB}`;
}

type Graphs = { directed: RouteGraph; undirected: RouteGraph };

function nodePoints(graph: RouteGraph, nodes: number[]): Array<[number, number]> {
  return nodes.map((i) => [graph.lon[i], graph.lat[i]]);
}

/**
 * Route between two stops on one network, from the street or track beside the first stop to the
 * one beside the second (vehicles stop on the track, not on the platform). Ignores one-way rules
 * only when nothing else works (tracks are sometimes mapped one way only).
 */
export function routeStops(
  graphs: Graphs,
  kind: NetworkKind,
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): Array<[number, number]> | null {
  const { directed, undirected } = graphs;
  const bbox = directed.bbox;
  const aIn = inBbox(bbox, a.lat, a.lon);
  const bIn = inBbox(bbox, b.lat, b.lon);
  const radius = SNAP_RADIUS[kind];
  if (!aIn && !bIn) return null;

  if (aIn && bIn) {
    const straight = distanceM(a.lat, a.lon, b.lat, b.lon);
    if (straight < 15) return null;
    const limit = straight * MAX_DETOUR_FACTOR + MAX_DETOUR_EXTRA_M;
    for (const graph of [directed, undirected]) {
      const snap = (stop: { lat: number; lon: number }) =>
        graph.nearest(stop.lat, stop.lon, radius, SNAP_CANDIDATES).map((node) => ({
          node,
          gap: distanceM(stop.lat, stop.lon, graph.lat[node], graph.lon[node]),
        }));
      const from = snap(a);
      const to = snap(b);
      // Pairs on the same connected network, closest to the stops first (the platform may lie
      // nearer to another railway's track, e.g. the RBS station under the SBB tracks in Bern).
      const tries: Array<{ f: number; t: number; gap: number }> = [];
      for (const f of from) {
        for (const t of to) {
          if (f.node !== t.node && graph.part[f.node] === graph.part[t.node]) tries.push({ f: f.node, t: t.node, gap: f.gap + t.gap });
        }
      }
      tries.sort((x, y) => x.gap - y.gap);
      // The shortest of a few: a stop may snap to the track of the other direction first.
      let best: { nodes: number[]; total: number } | null = null;
      for (const { f, t, gap } of tries.slice(0, ROUTE_TRIES)) {
        const found = graph.route(f, t);
        if (!found || found.length > limit) continue;
        const total = found.length + gap;
        if (!best || total < best.total) best = { nodes: found.nodes, total };
      }
      if (best && best.nodes.length >= 2) return nodePoints(graph, best.nodes);
    }
    return null;
  }

  // One end outside the area: route from the inside stop to the best way out, then straight on.
  const inside = aIn ? a : b;
  const outside = aIn ? b : a;
  const from = undirected.nearest(inside.lat, inside.lon, radius, 1)[0];
  if (from === undefined) return null;
  const nodes = undirected.routeOut(from, outside.lat, outside.lon);
  if (!nodes) return null;
  const last = nodes[nodes.length - 1];
  const via =
    undirected.lengthOf(nodes) + distanceM(undirected.lat[last], undirected.lon[last], outside.lat, outside.lon);
  if (via > distanceM(inside.lat, inside.lon, outside.lat, outside.lon) * 1.5 + 1000) return null;
  const points: Array<[number, number]> = [...nodePoints(undirected, nodes), [outside.lon, outside.lat]];
  return aIn ? points : points.reverse();
}

export type ShapesFile = {
  version: 1;
  builtAt: string;
  networkFetchedAt: string | null;
  /** Key "mode|stopA|stopB" → encoded points; an empty list means "no route, straight line". */
  shapes: Record<string, number[]>;
};

/** Pairs of consecutive stops in the timetable, per mode, with their positions. */
export function stopPairs(region: RegionTimetable) {
  const pairs = new Map<string, { mode: VehicleMode; a: { lat: number; lon: number }; b: { lat: number; lon: number } }>();
  for (const trip of region.trips) {
    const mode = region.routes[trip[1]][1];
    if (!MODE_NETWORK[mode]) continue;
    const stops = trip[4];
    for (let i = 0; i + 1 < stops.length; i++) {
      const sa = region.stops[stops[i]];
      const sb = region.stops[stops[i + 1]];
      const key = shapeKey(mode, sa[3], sb[3]);
      if (!pairs.has(key)) pairs.set(key, { mode, a: { lat: sa[1], lon: sa[2] }, b: { lat: sb[1], lon: sb[2] } });
    }
  }
  return pairs;
}

/** Computes the routes still missing; keeps the ones already known for pairs that still exist. */
export function buildShapes(
  region: RegionTimetable,
  network: OsmNetwork,
  existing: Record<string, number[]>,
  log: (message: string) => void = () => undefined,
): { shapes: Record<string, number[]>; computed: number; routed: number } {
  const pairs = stopPairs(region);
  const shapes: Record<string, number[]> = {};
  const todo: string[] = [];
  for (const key of pairs.keys()) {
    if (existing[key]) shapes[key] = existing[key];
    else todo.push(key);
  }
  const graphs = new Map<NetworkKind, Graphs>();
  const graphFor = (kind: NetworkKind) => {
    let g = graphs.get(kind);
    if (!g) {
      g = { directed: new RouteGraph(network, kind, true), undirected: new RouteGraph(network, kind, false) };
      graphs.set(kind, g);
      log(`Netz ${kind}: ${g.directed.size} Knoten`);
    }
    return g;
  };
  let routed = 0;
  todo.forEach((key, i) => {
    const { mode, a, b } = pairs.get(key)!;
    const kind = MODE_NETWORK[mode]!;
    const points = routeStops(graphFor(kind), kind, a, b);
    if (points) {
      shapes[key] = encodeShape(simplify(points, 2));
      routed++;
    } else shapes[key] = [];
    if ((i + 1) % 1000 === 0) log(`Strecken: ${i + 1} von ${todo.length}`);
  });
  log(`Strecken: ${todo.length} neu berechnet, davon ${routed} auf Strasse oder Gleis`);
  return { shapes, computed: todo.length, routed };
}
