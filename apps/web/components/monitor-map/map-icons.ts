import type { Map as MapLibreMap } from 'maplibre-gl';
import type { TrafficLevel, TrafficSituationKind } from '@housekeeping/shared';
import type { MapTone } from './map-style';

/**
 * Marker images for the map, drawn once on a canvas: a round pin in the colour of the layer with a
 * light glyph inside. Drawn at twice the size for sharp edges on tablets and retina screens.
 */

const RATIO = 2;

/** One colour per kind of item; soft enough for the navy map, strong enough to find. */
export const KIND_COLORS = {
  police: '#D46A6A',
  news: '#6E9BD1',
  event: '#9B8CE0',
  aircraft: '#8C9AAE',
  helicopter: '#E0A458',
  hotel: '#F1F5F9',
  /** Departures around the hotel; the pin takes the colour of TRANSIT_STATUS_COLORS. */
  transit: '#5FB58A',
  disruption: '#E07B4F',
  vehicle: '#2FB7A0',
  /** Stations take the colour of their main kind of transport (VEHICLE_MODE_COLORS). */
  station: '#8EA2BE',
  /** Road traffic: messages take the colour of their kind, counters of their level. */
  roadSituation: '#E07B4F',
  trafficCounter: '#5FB58A',
} as const;

/** Traffic messages: red for accidents and closures, orange for jams, amber for roadworks. */
export const TRAFFIC_KIND_COLORS: Record<TrafficSituationKind, string> = {
  accident: '#D4505A',
  closure: '#B83A4B',
  congestion: '#E07B4F',
  roadworks: '#E0A458',
  obstruction: '#D9A441',
  hazard: '#D9A441',
  weather: '#6E9BD1',
  other: '#8C9AAE',
};

/** Traffic flow from the counters, from free to jammed. */
export const TRAFFIC_LEVEL_COLORS: Record<TrafficLevel, string> = {
  free: '#5FB58A',
  busy: '#D9B44A',
  slow: '#E07B4F',
  jam: '#D4505A',
  none: '#8C9AAE',
  unknown: '#8C9AAE',
};

/** Vehicles on the map: calm hues apart from the amber and red that mean delay. */
export const VEHICLE_MODE_COLORS = {
  train: '#5B8DEF',
  tram: '#2FB7A0',
  bus: '#8EA2BE',
  other: '#8EA2BE',
} as const;

/** Halo of the line number on a vehicle: a dark tone of its colour, readable on the body and the map. */
export const VEHICLE_LABEL_HALO = {
  train: '#2B4A86',
  tram: '#15665A',
  bus: '#475870',
  other: '#475870',
} as const;

/** On time, some delays, cancellations or long delays, no data. */
export const TRANSIT_STATUS_COLORS = {
  ok: '#5FB58A',
  delays: '#E0A458',
  disrupted: '#D46A6A',
  unknown: '#8C9AAE',
} as const;

export type Glyph =
  | 'shield'
  | 'lines'
  | 'star'
  | 'house'
  | 'tram'
  | 'alert'
  | 'stop'
  | 'train'
  | 'bus'
  | 'car'
  | 'crash'
  | 'cone'
  | 'bar'
  | 'snow'
  | 'gauge';

/** 24 × 24 outline paths, drawn with a round 2px stroke. */
export const GLYPH_PATHS: Record<Glyph, string[]> = {
  // "H" as on Swiss stop signs (Haltestelle).
  stop: ['M8.5 7v10', 'M15.5 7v10', 'M8.5 12h7'],
  shield: ['M12 3.5l6.5 2.6v4.8c0 4.1-2.7 7.4-6.5 9.4-3.8-2-6.5-5.3-6.5-9.4V6.1z'],
  lines: ['M7.5 8h9', 'M7.5 12h9', 'M7.5 16h5.5'],
  star: ['M12 4.8l2.2 4.5 4.9.7-3.6 3.4.9 4.9L12 16l-4.4 2.3.9-4.9L4.9 10l4.9-.7z'],
  house: ['M5.5 11.2L12 5.5l6.5 5.7', 'M7.5 9.8v8.7h9V9.8', 'M10.5 18.5v-4h3v4'],
  // With its pantograph on top, so it reads apart from the bus.
  tram: [
    'M10 2.2h4',
    'M12 2.2v2.3',
    'M8.5 4.5h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z',
    'M6.5 11h11',
    'M9.5 19.5l1-3',
    'M14.5 19.5l-1-3',
  ],
  alert: ['M12 6.5v7', 'M12 17.5v.01'],
  // Fronts as on the pictograms at stations: a wide train with lamps, a bus with wheels.
  train: [
    'M7.5 3.5h9A2.5 2.5 0 0 1 19 6v8.5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 14.5V6a2.5 2.5 0 0 1 2.5-2.5z',
    'M5 9.5h14',
    'M8.5 13.4v.01',
    'M15.5 13.4v.01',
    'M8.5 20.5l1.5-3.5',
    'M15.5 20.5l-1.5-3.5',
  ],
  bus: [
    'M7 4h10a2 2 0 0 1 2 2v11H5V6a2 2 0 0 1 2-2z',
    'M5 10.5h14',
    'M8 13.8v.01',
    'M16 13.8v.01',
    'M7.5 17v2.5',
    'M16.5 17v2.5',
  ],
  // Road traffic: a car from the front (jam), the same with an impact (accident), a cone
  // (roadworks), the bar of a no-entry sign (closure), a snowflake (road conditions), a speedometer.
  car: ['M5.5 16.5v-4.3l1.8-4.2h9.4l1.8 4.2v4.3z', 'M5.5 12.2h13', 'M8 16.5v2', 'M16 16.5v2'],
  crash: ['M5.5 18v-4l1.8-4h9.4l1.8 4v4z', 'M5.5 14h13', 'M12 3.5v2.5', 'M7.4 5l1.4 1.9', 'M16.6 5l-1.4 1.9'],
  cone: ['M12 4.5l-4.4 13h8.8z', 'M9.5 11.5h5', 'M5.5 17.5h13'],
  bar: ['M6.5 12h11'],
  snow: ['M12 4.5v15', 'M5.5 8.2l13 7.6', 'M18.5 8.2l-13 7.6'],
  gauge: ['M5 15.5a7 7 0 0 1 14 0', 'M12 15.5l3.6-4.2', 'M12 15.5v.01'],
};

/** Pictogram of each kind of traffic message. */
export const TRAFFIC_KIND_GLYPH: Record<TrafficSituationKind, Glyph> = {
  accident: 'crash',
  closure: 'bar',
  congestion: 'car',
  roadworks: 'cone',
  obstruction: 'alert',
  hazard: 'alert',
  weather: 'snow',
  other: 'alert',
};

/** Plane seen from above, nose to the north, filled. */
export const PLANE_PATH =
  'M12 2.2c.8 0 1.3.9 1.3 2v5l7.2 4.3v1.9l-7.2-2.2v4.6l2.1 1.6v1.5L12 20l-3.4.9v-1.5l2.1-1.6v-4.6l-7.2 2.2v-1.9l7.2-4.3v-5c0-1.1.5-2 1.3-2z';

function makeCanvas(size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = size * RATIO;
  canvas.height = size * RATIO;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(RATIO, RATIO);
  return { canvas, ctx };
}

function drawPin(fill: string, ring: string, glyph: Glyph, glyphColor: string) {
  const size = 30;
  const { ctx } = makeCanvas(size);
  const c = size / 2;
  ctx.beginPath();
  ctx.arc(c, c, 12.5, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = ring;
  ctx.stroke();

  ctx.save();
  ctx.translate(c - 7.2, c - 7.2);
  ctx.scale(0.6, 0.6);
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = glyphColor;
  for (const d of GLYPH_PATHS[glyph]) ctx.stroke(new Path2D(d));
  ctx.restore();
  return ctx.getImageData(0, 0, size * RATIO, size * RATIO);
}

function drawPlane(fill: string, outline: string) {
  const size = 26;
  const { ctx } = makeCanvas(size);
  ctx.translate(1, 1);
  const path = new Path2D(PLANE_PATH);
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = outline;
  ctx.stroke(path);
  ctx.fillStyle = fill;
  ctx.fill(path);
  return ctx.getImageData(0, 0, size * RATIO, size * RATIO);
}

/** Small body with two crossed rotor blades. */
function drawHelicopter(fill: string, outline: string) {
  const size = 26;
  const { ctx } = makeCanvas(size);
  const c = size / 2;
  ctx.lineCap = 'round';
  for (const [color, width] of [
    [outline, 4.2],
    [fill, 2],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(c - 9, c - 9);
    ctx.lineTo(c + 9, c + 9);
    ctx.moveTo(c + 9, c - 9);
    ctx.lineTo(c - 9, c + 9);
    ctx.moveTo(c, c + 4);
    ctx.lineTo(c, c + 11);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(c, c, 4.6, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = outline;
  ctx.stroke();
  return ctx.getImageData(0, 0, size * RATIO, size * RATIO);
}

// ---------------------------------------------------------------- vehicles

/**
 * Vehicles seen from above, front at the top: flat shapes in the style of the map, no 3D. The map
 * turns them in the direction of travel. A tram has five sections, a bus a joint, a train three cars.
 * Sizes are in CSS pixels at icon-size 1 (exaggerated against real length so they stay readable).
 */
export type VehicleShape = 'train' | 'tram' | 'bus';
export type VehicleDelayState = 'ok' | 'late' | 'veryLate';
export const VEHICLE_SHAPES: VehicleShape[] = ['train', 'tram', 'bus'];
export const VEHICLE_DELAY_STATES: VehicleDelayState[] = ['ok', 'late', 'veryLate'];

export function vehicleIconId(shape: VehicleShape, state: VehicleDelayState): string {
  return `mm-vehicle-${shape}-${state}`;
}

const VEHICLE_WIDTH = 10;
const VEHICLE_PAD = 2.5;
/** Body length of each section, front first; the gaps between are joints (tram, bus) or couplings (train). */
const VEHICLE_SECTIONS: Record<VehicleShape, { sections: number[]; gap: number; coupled: boolean; radius: number }> = {
  tram: { sections: [10, 6.5, 8.5, 6.5, 10], gap: 1.1, coupled: false, radius: 3.6 },
  bus: { sections: [16, 10.5], gap: 1.6, coupled: false, radius: 2.4 },
  train: { sections: [21, 19, 19], gap: 1.6, coupled: true, radius: 2.2 },
};

/** Lighter (amount > 0) or darker (< 0) version of a hex colour. */
function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount));
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
  return `rgb(${r}, ${g}, ${b})`;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, top: number, bottom: number) {
  ctx.beginPath();
  ctx.moveTo(x + top, y);
  ctx.lineTo(x + w - top, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + top);
  ctx.lineTo(x + w, y + h - bottom);
  ctx.quadraticCurveTo(x + w, y + h, x + w - bottom, y + h);
  ctx.lineTo(x + bottom, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bottom);
  ctx.lineTo(x, y + top);
  ctx.quadraticCurveTo(x, y, x + top, y);
  ctx.closePath();
}

export function vehicleIconSize(shape: VehicleShape): { width: number; height: number } {
  const { sections, gap } = VEHICLE_SECTIONS[shape];
  const length = sections.reduce((a, b) => a + b, 0) + gap * (sections.length - 1);
  return { width: VEHICLE_WIDTH + VEHICLE_PAD * 2, height: length + VEHICLE_PAD * 2 };
}

function drawVehicle(shape: VehicleShape, fill: string, outline: string, outlineWidth: number) {
  const { width, height } = vehicleIconSize(shape);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * RATIO);
  canvas.height = Math.ceil(height * RATIO);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(RATIO, RATIO);
  const { sections, gap, coupled, radius } = VEHICLE_SECTIONS[shape];
  const x = VEHICLE_PAD;
  const w = VEHICLE_WIDTH;
  const total = height - VEHICLE_PAD * 2;
  const nose = shape === 'bus' ? radius : radius + 1.4;

  const body = (y: number, h: number, i: number) => {
    const first = i === 0;
    const last = i === sections.length - 1;
    // A coupled train has separate cars; tram and bus sections touch at their joints.
    const top = first ? nose : coupled ? radius : 1;
    const bottom = last ? (shape === 'train' ? nose - 0.6 : radius) : coupled ? radius : 1;
    roundedRect(ctx, x, y, w, h, top, bottom);
  };

  // Outline first, as one silhouette (or one per car), so a delay ring reads as a whole.
  ctx.lineJoin = 'round';
  ctx.strokeStyle = outline;
  ctx.lineWidth = outlineWidth * 2;
  if (coupled) {
    let y = VEHICLE_PAD;
    sections.forEach((h, i) => {
      body(y, h, i);
      ctx.stroke();
      y += h + gap;
    });
  } else {
    roundedRect(ctx, x, VEHICLE_PAD, w, total, nose, radius);
    ctx.stroke();
  }

  let y = VEHICLE_PAD;
  sections.forEach((h, i) => {
    body(y, h, i);
    ctx.fillStyle = fill;
    ctx.fill();
    // Roof: a lighter strip down the middle gives the shape some body without going 3D.
    ctx.save();
    ctx.clip();
    ctx.fillStyle = shade(fill, 0.22);
    roundedRect(ctx, x + w * 0.3, y + 1.6, w * 0.4, h - 3.2, 1.2, 1.2);
    ctx.fill();
    ctx.restore();
    if (!coupled && i < sections.length - 1) {
      // Joint: a darker band with a fold line.
      ctx.fillStyle = shade(fill, -0.42);
      ctx.fillRect(x + 0.4, y + h - 0.2, w - 0.8, gap + 0.4);
    }
    y += h + gap;
  });

  // Windscreen at the front, so the direction of travel is clear.
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  roundedRect(ctx, x + 1.1, VEHICLE_PAD + 0.9, w - 2.2, shape === 'bus' ? 2.6 : 3, nose - 1, 0.6);
  ctx.fill();
  if (shape === 'tram') {
    // Pantograph on the second section.
    ctx.fillStyle = shade(fill, -0.5);
    const py = VEHICLE_PAD + sections[0] + gap + sections[1] / 2 - 1.2;
    ctx.fillRect(x + w / 2 - 2, py, 4, 2.4);
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

// ---------------------------------------------------------------- stations

/**
 * A station is a sign with one square per kind of transport that departs there (train, tram, bus),
 * each in the colour of its vehicles with the pictogram in white. The map scales it by the number
 * of departures. Other transport (lifts, boats) counts as a bus.
 */
export type StationCell = 'train' | 'tram' | 'bus';
const STATION_CELL_ORDER: StationCell[] = ['train', 'tram', 'bus'];
const STATION_CELL_GLYPH: Record<StationCell, Glyph> = { train: 'train', tram: 'tram', bus: 'bus' };
/** Size of one square in CSS pixels at icon-size 1, and room around it for the selection ring. */
const STATION_CELL = 20;
const STATION_PAD = 4;

export function stationCells(modes: readonly string[]): StationCell[] {
  const present = new Set(modes.map((m) => (m === 'train' || m === 'tram' ? m : 'bus')));
  const cells = STATION_CELL_ORDER.filter((c) => present.has(c));
  return cells.length > 0 ? cells : ['bus'];
}

export function stationIconId(cells: readonly StationCell[], selected = false): string {
  return `mm-station-${cells.join('-')}${selected ? '-selected' : ''}`;
}

/** Every combination of squares, trains first: one image each. */
const STATION_COMBOS: StationCell[][] = Array.from({ length: 7 }, (_, i) =>
  STATION_CELL_ORDER.filter((_, bit) => (i + 1) & (1 << bit)),
);

/** Rectangle with rounded corners on the left and/or right only. */
function sideRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, left: number, right: number) {
  ctx.beginPath();
  ctx.moveTo(x + left, y);
  ctx.lineTo(x + w - right, y);
  if (right) ctx.arcTo(x + w, y, x + w, y + right, right);
  else ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - right);
  if (right) ctx.arcTo(x + w, y + h, x + w - right, y + h, right);
  else ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + left, y + h);
  if (left) ctx.arcTo(x, y + h, x, y + h - left, left);
  else ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + left);
  if (left) ctx.arcTo(x, y, x + left, y, left);
  else ctx.lineTo(x, y);
  ctx.closePath();
}

function drawStation(cells: readonly StationCell[], ring: string, highlight: string | null) {
  const inner = cells.length * STATION_CELL;
  const width = inner + STATION_PAD * 2;
  const height = STATION_CELL + STATION_PAD * 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * RATIO;
  canvas.height = height * RATIO;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(RATIO, RATIO);
  const x0 = STATION_PAD;
  const y0 = STATION_PAD;
  if (highlight) {
    sideRoundedRect(ctx, x0 - 3.5, y0 - 3.5, inner + 7, STATION_CELL + 7, 8.5, 8.5);
    ctx.fillStyle = highlight;
    ctx.fill();
  }
  // Ring around the whole sign; it also shows as a hairline between the squares.
  sideRoundedRect(ctx, x0 - 1.5, y0 - 1.5, inner + 3, STATION_CELL + 3, 6.5, 6.5);
  ctx.fillStyle = ring;
  ctx.fill();
  const scale = 0.64;
  const glyphSize = 24 * scale;
  cells.forEach((cell, i) => {
    const first = i === 0;
    const last = i === cells.length - 1;
    const x = x0 + i * STATION_CELL;
    const left = first ? 0 : 0.5;
    const right = last ? 0 : 0.5;
    sideRoundedRect(ctx, x + left, y0, STATION_CELL - left - right, STATION_CELL, first ? 5 : 0, last ? 5 : 0);
    ctx.fillStyle = VEHICLE_MODE_COLORS[cell];
    ctx.fill();
    ctx.save();
    ctx.translate(x + (STATION_CELL - glyphSize) / 2, y0 + (STATION_CELL - glyphSize) / 2);
    ctx.scale(scale, scale);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#FFFFFF';
    for (const d of GLYPH_PATHS[STATION_CELL_GLYPH[cell]]) ctx.stroke(new Path2D(d));
    ctx.restore();
  });
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** Traffic messages as road signs: a warning triangle, or a round no-entry sign for closures. */
function drawTrafficSign(kind: TrafficSituationKind, ring: string, highlight: string | null) {
  const size = 34;
  const { canvas, ctx } = makeCanvas(size);
  const fill = TRAFFIC_KIND_COLORS[kind];
  const c = size / 2;
  const glyph = TRAFFIC_KIND_GLYPH[kind];
  if (kind === 'closure') {
    if (highlight) {
      ctx.beginPath();
      ctx.arc(c, c, 15.5, 0, Math.PI * 2);
      ctx.fillStyle = highlight;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(c, c, 12, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = ring;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(c - 7, c - 2, 14, 4, 1.2);
    ctx.fill();
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }
  // Rounded triangle, point up.
  const tri = (inset: number) => {
    const top: [number, number] = [c, 3 + inset];
    const right: [number, number] = [size - 2.5 - inset * 0.9, size - 5 - inset * 0.5];
    const left: [number, number] = [2.5 + inset * 0.9, size - 5 - inset * 0.5];
    const r = 3.2;
    ctx.beginPath();
    ctx.moveTo((top[0] + left[0]) / 2, (top[1] + left[1]) / 2);
    ctx.arcTo(top[0], top[1], right[0], right[1], r);
    ctx.arcTo(right[0], right[1], left[0], left[1], r);
    ctx.arcTo(left[0], left[1], top[0], top[1], r);
    ctx.closePath();
  };
  if (highlight) {
    ctx.save();
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = highlight;
    tri(1.5);
    ctx.stroke();
    ctx.restore();
  }
  tri(1.5);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ring;
  ctx.stroke();
  ctx.save();
  ctx.translate(c - 6.6, c - 3.2);
  ctx.scale(0.55, 0.55);
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#FFFFFF';
  for (const d of GLYPH_PATHS[glyph]) ctx.stroke(new Path2D(d));
  ctx.restore();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export const TRAFFIC_KINDS = Object.keys(TRAFFIC_KIND_COLORS) as TrafficSituationKind[];

export function trafficIconId(kind: TrafficSituationKind, selected = false): string {
  return `mm-traffic-${kind}${selected ? '-selected' : ''}`;
}

export const ICON = {
  police: 'mm-police',
  news: 'mm-news',
  event: 'mm-event',
  aircraft: 'mm-aircraft',
  helicopter: 'mm-helicopter',
  hotel: 'mm-hotel',
  transitOk: 'mm-transit-ok',
  transitDelays: 'mm-transit-delays',
  transitDisrupted: 'mm-transit-disrupted',
  transitUnknown: 'mm-transit-unknown',
  disruption: 'mm-disruption',
} as const;

export function addMapIcons(map: MapLibreMap, tone: MapTone) {
  const ring = tone === 'dark' ? '#121A26' : '#FFFFFF';
  const glyph = '#FFFFFF';
  const images: Array<[string, ImageData]> = [
    [ICON.police, drawPin(KIND_COLORS.police, ring, 'shield', glyph)],
    [ICON.news, drawPin(KIND_COLORS.news, ring, 'lines', glyph)],
    [ICON.event, drawPin(KIND_COLORS.event, ring, 'star', glyph)],
    [ICON.hotel, drawPin(tone === 'dark' ? KIND_COLORS.hotel : '#1E293B', ring, 'house', tone === 'dark' ? '#1A2332' : '#FFFFFF')],
    [ICON.aircraft, drawPlane(KIND_COLORS.aircraft, ring)],
    [ICON.helicopter, drawHelicopter(KIND_COLORS.helicopter, ring)],
    [ICON.transitOk, drawPin(TRANSIT_STATUS_COLORS.ok, ring, 'tram', glyph)],
    [ICON.transitDelays, drawPin(TRANSIT_STATUS_COLORS.delays, ring, 'tram', glyph)],
    [ICON.transitDisrupted, drawPin(TRANSIT_STATUS_COLORS.disrupted, ring, 'tram', glyph)],
    [ICON.transitUnknown, drawPin(TRANSIT_STATUS_COLORS.unknown, ring, 'tram', glyph)],
    [ICON.disruption, drawPin(KIND_COLORS.disruption, ring, 'alert', glyph)],
  ];
  const delayOutline: Record<VehicleDelayState, [string, number]> = {
    ok: [ring, 1],
    late: [TRANSIT_STATUS_COLORS.delays, 1.5],
    veryLate: [TRANSIT_STATUS_COLORS.disrupted, 1.5],
  };
  for (const shape of VEHICLE_SHAPES) {
    for (const state of VEHICLE_DELAY_STATES) {
      const [outline, width] = delayOutline[state];
      images.push([vehicleIconId(shape, state), drawVehicle(shape, VEHICLE_MODE_COLORS[shape], outline, width)]);
    }
  }
  const highlight = tone === 'dark' ? '#F1F5F9' : '#1E293B';
  for (const cells of STATION_COMBOS) {
    images.push([stationIconId(cells), drawStation(cells, ring, null)]);
    images.push([stationIconId(cells, true), drawStation(cells, ring, highlight)]);
  }
  for (const kind of TRAFFIC_KINDS) {
    images.push([trafficIconId(kind), drawTrafficSign(kind, ring, null)]);
    images.push([trafficIconId(kind, true), drawTrafficSign(kind, ring, highlight)]);
  }
  for (const [id, data] of images) {
    if (!map.hasImage(id)) map.addImage(id, data, { pixelRatio: RATIO });
  }
}
