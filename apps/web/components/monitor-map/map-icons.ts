import type { Map as MapLibreMap } from 'maplibre-gl';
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
} as const;

/** Vehicles on the map: calm hues apart from the amber and red that mean delay. */
export const VEHICLE_MODE_COLORS = {
  train: '#5B8DEF',
  tram: '#2FB7A0',
  bus: '#8EA2BE',
  other: '#8EA2BE',
} as const;

/** On time, some delays, cancellations or long delays, no data. */
export const TRANSIT_STATUS_COLORS = {
  ok: '#5FB58A',
  delays: '#E0A458',
  disrupted: '#D46A6A',
  unknown: '#8C9AAE',
} as const;

export type Glyph = 'shield' | 'lines' | 'star' | 'house' | 'tram' | 'alert';

/** 24 × 24 outline paths, drawn with a round 2px stroke. */
export const GLYPH_PATHS: Record<Glyph, string[]> = {
  shield: ['M12 3.5l6.5 2.6v4.8c0 4.1-2.7 7.4-6.5 9.4-3.8-2-6.5-5.3-6.5-9.4V6.1z'],
  lines: ['M7.5 8h9', 'M7.5 12h9', 'M7.5 16h5.5'],
  star: ['M12 4.8l2.2 4.5 4.9.7-3.6 3.4.9 4.9L12 16l-4.4 2.3.9-4.9L4.9 10l4.9-.7z'],
  house: ['M5.5 11.2L12 5.5l6.5 5.7', 'M7.5 9.8v8.7h9V9.8', 'M10.5 18.5v-4h3v4'],
  tram: ['M8.5 4.5h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z', 'M6.5 11h11', 'M9.5 19.5l1-3', 'M14.5 19.5l-1-3'],
  alert: ['M12 6.5v7', 'M12 17.5v.01'],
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
  for (const [id, data] of images) {
    if (!map.hasImage(id)) map.addImage(id, data, { pixelRatio: RATIO });
  }
}
