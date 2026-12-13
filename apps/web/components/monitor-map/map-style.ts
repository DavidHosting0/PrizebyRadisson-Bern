import type {
  ExpressionSpecification,
  LayerSpecification,
  StyleSpecification,
} from '@maplibre/maplibre-gl-style-spec';

/**
 * Calm base map for the Monitor Map: streets, water and place names stay in the background so the
 * live data on top is what catches the eye. Vector tiles and fonts come from OpenFreeMap
 * (OpenStreetMap data, free, no key).
 */

const OPENFREEMAP_TILES = 'https://tiles.openfreemap.org/planet';
const OPENFREEMAP_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

export const MAP_FONT_REGULAR = ['Noto Sans Regular'];
export const MAP_FONT_BOLD = ['Noto Sans Bold'];

export type MapTone = 'dark' | 'light';

type Palette = {
  background: string;
  residential: string;
  park: string;
  wood: string;
  water: string;
  waterway: string;
  building: string;
  buildingOutline: string;
  /** Walls and roofs of the 3D buildings (lit from above, so the roof reads lighter). */
  building3d: string;
  path: string;
  roadMinor: string;
  roadMajor: string;
  roadMotorway: string;
  rail: string;
  labelCity: string;
  labelSuburb: string;
  labelStreet: string;
  labelWater: string;
  halo: string;
};

/** Navy, a step darker than the sidebar (#1A2332), same as the dark page body. */
const DARK: Palette = {
  background: '#121A26',
  residential: '#16202E',
  park: '#15241F',
  wood: '#14221F',
  water: '#1C304A',
  waterway: '#223853',
  building: '#1A2331',
  buildingOutline: '#212C3C',
  building3d: '#2A3749',
  path: '#1F2939',
  roadMinor: '#243043',
  roadMajor: '#2F3D55',
  roadMotorway: '#3B4D69',
  rail: '#30405A',
  labelCity: '#B4C0D0',
  labelSuburb: '#8593A8',
  labelStreet: '#6E7D94',
  labelWater: '#5B7DA3',
  halo: '#121A26',
};

const LIGHT: Palette = {
  background: '#F4F4F2',
  residential: '#EFEFEC',
  park: '#E6EDE4',
  wood: '#E2EBE0',
  water: '#D6E3EE',
  waterway: '#C9DAE8',
  building: '#E7E6E2',
  buildingOutline: '#DCDBD6',
  building3d: '#DEDCD6',
  path: '#E2E2DE',
  roadMinor: '#FFFFFF',
  roadMajor: '#FFFFFF',
  roadMotorway: '#E9E3D6',
  rail: '#D3D3CE',
  labelCity: '#334155',
  labelSuburb: '#64748B',
  labelStreet: '#8A94A3',
  labelWater: '#6A8CAD',
  halo: '#F4F4F2',
};

export const MAP_BACKGROUND: Record<MapTone, string> = { dark: DARK.background, light: LIGHT.background };

/** Buildings as blocks with their height from OpenStreetMap; shown only in the 3D view. */
export const BUILDINGS_3D_LAYER = 'building-3d';

const NAME: ExpressionSpecification = ['coalesce', ['get', 'name:de'], ['get', 'name_de'], ['get', 'name']];

function classIn(...classes: string[]): ExpressionSpecification {
  return ['match', ['get', 'class'], classes, true, false];
}

function notTunnel(): ExpressionSpecification {
  return ['!=', ['get', 'brunnel'], 'tunnel'];
}

/** Line width that grows with zoom: [zoom, width] pairs. */
function widthByZoom(...stops: Array<[number, number]>): ExpressionSpecification {
  return ['interpolate', ['exponential', 1.5], ['zoom'], ...stops.flat()] as ExpressionSpecification;
}

export function buildMapStyle(tone: MapTone): StyleSpecification {
  const p = tone === 'dark' ? DARK : LIGHT;

  const layers: LayerSpecification[] = [
    { id: 'background', type: 'background', paint: { 'background-color': p.background } },
    {
      id: 'landuse-residential',
      type: 'fill',
      source: 'omt',
      'source-layer': 'landuse',
      filter: classIn('residential', 'suburb', 'neighbourhood'),
      paint: { 'fill-color': p.residential },
    },
    {
      id: 'landcover-wood',
      type: 'fill',
      source: 'omt',
      'source-layer': 'landcover',
      filter: classIn('wood', 'forest'),
      paint: { 'fill-color': p.wood },
    },
    {
      id: 'park',
      type: 'fill',
      source: 'omt',
      'source-layer': 'park',
      paint: { 'fill-color': p.park },
    },
    {
      id: 'water',
      type: 'fill',
      source: 'omt',
      'source-layer': 'water',
      filter: notTunnel(),
      paint: { 'fill-color': p.water },
    },
    {
      id: 'waterway',
      type: 'line',
      source: 'omt',
      'source-layer': 'waterway',
      filter: notTunnel(),
      paint: { 'line-color': p.waterway, 'line-width': widthByZoom([8, 0.5], [14, 1.5], [18, 4]) },
    },
    {
      id: 'building',
      type: 'fill',
      source: 'omt',
      'source-layer': 'building',
      minzoom: 14,
      paint: {
        'fill-color': p.building,
        'fill-outline-color': p.buildingOutline,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1],
      },
    },
    {
      id: 'road-path',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      minzoom: 15,
      filter: classIn('path', 'track'),
      paint: { 'line-color': p.path, 'line-width': 1, 'line-dasharray': [2, 2] },
    },
    {
      id: 'road-minor',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      minzoom: 12,
      filter: ['all', classIn('minor', 'service'), notTunnel()],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': p.roadMinor, 'line-width': widthByZoom([12, 0.4], [15, 2], [18, 8]) },
    },
    {
      id: 'road-major',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      filter: ['all', classIn('primary', 'secondary', 'tertiary', 'trunk'), notTunnel()],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': p.roadMajor, 'line-width': widthByZoom([9, 0.5], [13, 1.6], [16, 5], [18, 12]) },
    },
    {
      id: 'road-motorway',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      filter: classIn('motorway'),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.roadMotorway,
        'line-width': widthByZoom([8, 0.8], [12, 2], [16, 6], [18, 14]),
        'line-opacity': ['case', ['==', ['get', 'brunnel'], 'tunnel'], 0.35, 1],
      },
    },
    {
      id: 'rail',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      minzoom: 11,
      filter: ['all', classIn('rail', 'transit'), notTunnel()],
      paint: { 'line-color': p.rail, 'line-width': widthByZoom([11, 0.6], [16, 1.6]), 'line-dasharray': [3, 2] },
    },
    {
      id: 'label-street',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'transportation_name',
      minzoom: 14,
      filter: classIn('primary', 'secondary', 'tertiary', 'minor', 'trunk'),
      layout: {
        'symbol-placement': 'line',
        'text-field': NAME,
        'text-font': MAP_FONT_REGULAR,
        'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10, 18, 13],
        'text-max-angle': 30,
      },
      paint: { 'text-color': p.labelStreet, 'text-halo-color': p.halo, 'text-halo-width': 1.2 },
    },
    {
      id: 'label-water',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'waterway',
      minzoom: 13,
      filter: classIn('river'),
      layout: {
        'symbol-placement': 'line',
        'text-field': NAME,
        'text-font': ['Noto Sans Italic'],
        'text-size': 12,
        'text-letter-spacing': 0.15,
      },
      paint: { 'text-color': p.labelWater, 'text-halo-color': p.halo, 'text-halo-width': 1 },
    },
    {
      id: 'label-suburb',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'place',
      minzoom: 12,
      maxzoom: 16,
      filter: classIn('suburb', 'quarter', 'neighbourhood'),
      layout: {
        'text-field': NAME,
        'text-font': MAP_FONT_REGULAR,
        'text-size': ['interpolate', ['linear'], ['zoom'], 12, 10, 15, 12],
        'text-letter-spacing': 0.06,
        'text-transform': 'uppercase',
        'text-max-width': 8,
      },
      paint: { 'text-color': p.labelSuburb, 'text-halo-color': p.halo, 'text-halo-width': 1.2 },
    },
    {
      id: 'label-town',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'place',
      maxzoom: 14,
      filter: classIn('town', 'village'),
      layout: {
        'text-field': NAME,
        'text-font': MAP_FONT_REGULAR,
        'text-size': ['interpolate', ['linear'], ['zoom'], 9, 10, 13, 13],
      },
      paint: { 'text-color': p.labelSuburb, 'text-halo-color': p.halo, 'text-halo-width': 1.2 },
    },
    {
      id: 'label-city',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'place',
      maxzoom: 12,
      filter: classIn('city'),
      layout: {
        'text-field': NAME,
        'text-font': MAP_FONT_BOLD,
        'text-size': ['interpolate', ['linear'], ['zoom'], 7, 12, 11, 16],
      },
      paint: { 'text-color': p.labelCity, 'text-halo-color': p.halo, 'text-halo-width': 1.5 },
    },
  ];

  // 3D buildings sit above the roads and below the labels, hidden until the 3D view is on.
  const firstLabel = layers.findIndex((l) => l.type === 'symbol');
  layers.splice(firstLabel < 0 ? layers.length : firstLabel, 0, {
    id: BUILDINGS_3D_LAYER,
    type: 'fill-extrusion',
    source: 'omt',
    'source-layer': 'building',
    minzoom: 14,
    filter: ['!=', ['get', 'hide_3d'], true],
    layout: { visibility: 'none' },
    paint: {
      'fill-extrusion-color': p.building3d,
      // Grow out of the ground between zoom 14 and 15 instead of popping up.
      'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, ['coalesce', ['get', 'render_height'], 8]],
      'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, ['coalesce', ['get', 'render_min_height'], 0]],
      'fill-extrusion-opacity': 0.9,
      'fill-extrusion-vertical-gradient': true,
    },
  });

  return {
    version: 8,
    glyphs: OPENFREEMAP_GLYPHS,
    sources: {
      omt: {
        type: 'vector',
        url: OPENFREEMAP_TILES,
        attribution:
          '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> · ' +
          '© <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> · ' +
          '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
      },
    },
    layers,
  };
}
