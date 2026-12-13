'use client';

import { useEffect, useRef, useState } from 'react';
import type { Feature, Point } from 'geojson';
import {
  headingAlongPath,
  travelHeading,
  turnTowards,
  positionAlongPath,
  STATION_LABEL_MIN_ZOOM,
  STATION_TIER_MIN_ZOOM,
  TRANSIT_DELAY_MINUTES,
  TRANSIT_MAJOR_DELAY_MINUTES,
  VEHICLES_MIN_ZOOM,
  type MonitorMapStation,
  type MonitorMapVehicle,
} from '@housekeeping/shared';
import {
  GeoJSONSource,
  Map as MapLibreMap,
  NavigationControl,
  getVersion,
  setWorkerUrl,
  type ExpressionSpecification,
  type IControl,
  type MapGeoJSONFeature,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import './monitor-map.css';
import {
  addMapIcons,
  ICON,
  KIND_COLORS,
  TRANSIT_STATUS_COLORS,
  stationCells,
  stationIconId,
  VEHICLE_LABEL_HALO,
  vehicleIconId,
  type VehicleDelayState,
  type VehicleShape,
} from './map-icons';
import { buildMapStyle, BUILDINGS_3D_LAYER, MAP_BACKGROUND, MAP_FONT_BOLD, MAP_FONT_REGULAR, type MapTone } from './map-style';
import {
  circleLine,
  STATION_ID_PREFIX,
  stationLabel,
  toFeatureCollection,
  VEHICLE_ID_PREFIX,
  type MapItem,
} from './monitor-map-items';

/** Vehicles move by redrawing their positions this often; smooth enough and light on a wall screen. */
const VEHICLE_FRAME_MS = 120;
/** With reduced motion the vehicles jump every few seconds instead of gliding. */
const VEHICLE_FRAME_REDUCED_MS = 5_000;
/** A vehicle whose path ended this long ago is no longer trusted (refresh failed). */
const VEHICLE_STALE_MS = 90_000;
/** Each frame the shown direction turns this far towards the direction of travel. */
const VEHICLE_TURN_SHARE = 0.45;

/** Tilt of the 3D view; buildings appear from zoom 14, so the view zooms in at least this far. */
const THREE_D_PITCH = 55;
const THREE_D_MIN_ZOOM = 15;

/** "3D"/"2D" button above the zoom buttons, in MapLibre's own control style. */
class ThreeDControl implements IControl {
  private container: HTMLDivElement | null = null;
  private button: HTMLButtonElement | null = null;

  constructor(private readonly onToggle: () => void) {}

  onAdd(): HTMLElement {
    this.container = document.createElement('div');
    this.container.className = 'maplibregl-ctrl maplibregl-ctrl-group';
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'mm-ctrl-3d';
    this.button.addEventListener('click', this.onToggle);
    this.container.appendChild(this.button);
    return this.container;
  }

  onRemove(): void {
    this.button?.removeEventListener('click', this.onToggle);
    this.container?.remove();
    this.container = null;
    this.button = null;
  }

  /** Shows what a click switches to; pressed while the 3D view is on. */
  update(threeD: boolean, label: string): void {
    if (!this.button) return;
    this.button.textContent = threeD ? '2D' : '3D';
    this.button.title = label;
    this.button.setAttribute('aria-label', label);
    this.button.setAttribute('aria-pressed', String(threeD));
  }
}

/** The transit badge sits up and to the right of the hotel pin (pixels), so the two never cover each other. */
const HUB_OFFSET: [number, number] = [25, -17];

// MapLibre looks for its worker next to its own script, which the bundler moves. The worker is
// copied to public/vendor by scripts/copy-maplibre-worker.mjs (before dev and build); the version
// in the query string makes browsers fetch it again after an upgrade.
setWorkerUrl(`/vendor/maplibre-gl-worker.mjs?v=${getVersion()}`);

export const BERN_CENTER: [number, number] = [7.4474, 46.948];

export type FocusRequest = { longitude: number; latitude: number; zoom?: number; nonce: number };

export type MapPadding = { top: number; right: number; bottom: number; left: number };

type Props = {
  tone: MapTone;
  /** Police, news, events and transit disruptions: clustered when zoomed out. */
  markers: MapItem[];
  aircraft: MapItem[];
  /** Departures at the hotel: one badge next to the hotel pin. */
  transitHub: MapItem | null;
  /** Buses, trams and trains; moved along their paths between refreshes. */
  vehicles: MonitorMapVehicle[];
  /** Server clock minus device clock. */
  vehicleClockOffsetMs: number;
  /** Stations and stops: railway stations first, the others appear while zooming in. */
  stations: MonitorMapStation[];
  hotel: { name: string; latitude: number; longitude: number };
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  focus: FocusRequest | null;
  /** Space the floating panels cover, so the map centres in the free part. */
  padding: MapPadding;
  /** Tilted view with buildings as blocks; turning the map is allowed only then. */
  threeD: boolean;
  onThreeDChange: (threeD: boolean) => void;
  /** Button labels: what a click does in 2D and in 3D. */
  threeDLabels: { toThreeD: string; toTwoD: string };
};

const SRC = {
  markers: 'mm-markers',
  aircraft: 'mm-aircraft',
  hotel: 'mm-hotel',
  ring: 'mm-hotel-ring',
  transit: 'mm-transit',
  vehicles: 'mm-vehicles',
  stations: 'mm-stations',
} as const;
const LAYER = {
  ring: 'mm-hotel-ring',
  halo: 'mm-halo',
  clusters: 'mm-clusters',
  clusterCount: 'mm-cluster-count',
  markers: 'mm-markers',
  selected: 'mm-selected',
  aircraft: 'mm-aircraft',
  hotel: 'mm-hotel',
  transitSelected: 'mm-transit-selected',
  transit: 'mm-transit',
  vehicleSelected: 'mm-vehicle-selected',
  vehicleModels: 'mm-vehicle-models',
  stationSelected: 'mm-station-selected',
} as const;

/** One layer per tier of stations, each from its own zoom (a filter cannot depend on zoom). */
const STATION_LAYERS = STATION_TIER_MIN_ZOOM.map((_, tier) => `mm-stations-${tier}`);

const CLICKABLE = [LAYER.clusters, LAYER.markers, LAYER.aircraft, LAYER.transit, LAYER.vehicleModels, ...STATION_LAYERS];

function emptyCollection() {
  return { type: 'FeatureCollection' as const, features: [] };
}

export function MonitorMapCanvas({
  tone,
  markers,
  aircraft,
  transitHub,
  vehicles,
  vehicleClockOffsetMs,
  stations,
  hotel,
  selectedId,
  onSelect,
  focus,
  padding,
  threeD,
  onThreeDChange,
  threeDLabels,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const threeDRef = useRef({ threeD, onThreeDChange });
  threeDRef.current = { threeD, onThreeDChange };
  const threeDControlRef = useRef<ThreeDControl | null>(null);

  const dark = tone === 'dark';

  // Create the map once per tone.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = new MapLibreMap({
      container,
      style: buildMapStyle(tone),
      center: [hotel.longitude, hotel.latitude],
      zoom: 13.4,
      minZoom: 8,
      maxZoom: 18,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      fadeDuration: 150,
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    const threeDControl = new ThreeDControl(() => threeDRef.current.onThreeDChange(!threeDRef.current.threeD));
    map.addControl(threeDControl, 'bottom-right');
    threeDControlRef.current = threeDControl;
    map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');
    mapRef.current = map;

    map.on('load', () => {
      addMapIcons(map, tone);
      const ringColor = dark ? '#94A3B8' : '#64748B';

      map.addSource(SRC.ring, {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: [circleLine(hotel.longitude, hotel.latitude, 1), circleLine(hotel.longitude, hotel.latitude, 2)],
        },
      });
      map.addSource(SRC.markers, {
        type: 'geojson',
        data: emptyCollection(),
        cluster: true,
        clusterMaxZoom: 14,
        clusterRadius: 38,
      });
      map.addSource(SRC.aircraft, { type: 'geojson', data: emptyCollection() });
      map.addSource(SRC.transit, { type: 'geojson', data: emptyCollection() });
      map.addSource(SRC.vehicles, { type: 'geojson', data: emptyCollection() });
      map.addSource(SRC.stations, { type: 'geojson', data: emptyCollection() });
      map.addSource(SRC.hotel, {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [hotel.longitude, hotel.latitude] },
          properties: { name: hotel.name },
        },
      });

      map.addLayer({
        id: LAYER.ring,
        type: 'line',
        source: SRC.ring,
        minzoom: 11,
        paint: { 'line-color': ringColor, 'line-opacity': 0.28, 'line-width': 1, 'line-dasharray': [2, 3] },
      });
      // Stations under everything else: a sign with one square per kind of transport, larger the
      // more departs there. Railway stations come first and are never smaller than average.
      const stationScale: ExpressionSpecification = [
        'max',
        ['interpolate', ['linear'], ['get', 'departures'], 0, 0.78, 100, 0.86, 300, 0.97, 800, 1.12, 2000, 1.32, 3000, 1.44],
        ['case', ['==', ['get', 'tier'], 0], 1, 0],
      ];
      const stationSize: ExpressionSpecification = [
        'interpolate',
        ['linear'],
        ['zoom'],
        12,
        ['*', 0.7, stationScale],
        14,
        ['*', 0.86, stationScale],
        16,
        ['*', 1.02, stationScale],
        18,
        ['*', 1.24, stationScale],
      ];
      // Names beside the sign, or above or below when there is no room; wider signs push them further.
      const labelOffset = (side: number): ExpressionSpecification => [
        'literal',
        ['left', [side, 0], 'right', [-side, 0], 'top', [0, 1.35], 'bottom', [0, -1.35]],
      ];
      // Larger stations on top and placed first; each tier from its own zoom, its names one step later.
      [...STATION_LAYERS].reverse().forEach((id) => {
        const tier = STATION_LAYERS.indexOf(id);
        map.addLayer({
          id,
          type: 'symbol',
          source: SRC.stations,
          minzoom: STATION_TIER_MIN_ZOOM[tier],
          filter: ['==', ['get', 'tier'], tier],
          layout: {
            'icon-image': ['get', 'icon'],
            'icon-size': stationSize,
            'icon-allow-overlap': true,
            'icon-pitch-alignment': 'viewport',
            'symbol-sort-key': ['-', 0, ['get', 'departures']],
            'text-field': ['step', ['zoom'], '', STATION_LABEL_MIN_ZOOM[tier], ['get', 'label']],
            'text-font': tier === 0 ? MAP_FONT_BOLD : MAP_FONT_REGULAR,
            'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10.5, 17, 12.5],
            'text-variable-anchor-offset': [
              'match',
              ['get', 'cells'],
              1,
              labelOffset(1.4),
              2,
              labelOffset(2.35),
              labelOffset(3.3),
            ],
            'text-justify': 'auto',
            'text-max-width': 9,
            'text-optional': true,
            'text-padding': 3,
          },
          paint: {
            'text-color': dark ? '#AEBBCD' : '#475569',
            'text-halo-color': MAP_BACKGROUND[tone],
            'text-halo-width': 1.4,
          },
        });
      });
      // The chosen station: the same sign with a ring, on top of the others.
      map.addLayer({
        id: LAYER.stationSelected,
        type: 'symbol',
        source: SRC.stations,
        minzoom: STATION_TIER_MIN_ZOOM[0],
        filter: ['==', ['get', 'id'], ''],
        layout: {
          'icon-image': ['get', 'iconSelected'],
          'icon-size': stationSize,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'icon-pitch-alignment': 'viewport',
        },
      });
      // Vehicles lie under the pins: reports and events stay readable in the ÖV view.
      map.addLayer({
        id: LAYER.vehicleSelected,
        type: 'circle',
        source: SRC.vehicles,
        minzoom: VEHICLES_MIN_ZOOM,
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], VEHICLES_MIN_ZOOM, 10, 13, 12, 15, 19, 17, 30, 18, 40],
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': dark ? '#F1F5F9' : '#1E293B',
          'circle-stroke-width': 2,
        },
      });
      // Every vehicle as its outline, turned in the direction of travel, with its line number on top
      // once there is room for it. Exaggerated in size: true to scale a tram is two pixels long here.
      map.addLayer({
        id: LAYER.vehicleModels,
        type: 'symbol',
        source: SRC.vehicles,
        minzoom: VEHICLES_MIN_ZOOM,
        layout: {
          'icon-image': ['get', 'icon'],
          'icon-rotate': ['get', 'bearing'],
          'icon-rotation-alignment': 'map',
          'icon-pitch-alignment': 'map',
          'icon-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            VEHICLES_MIN_ZOOM,
            0.36,
            13,
            0.46,
            14,
            0.6,
            15,
            0.76,
            16,
            0.96,
            17,
            1.22,
            18,
            1.56,
          ],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          // Trains below trams and buses, the selected vehicle on top.
          'symbol-sort-key': ['get', 'sort'],
          'text-field': ['step', ['zoom'], '', 13.5, ['get', 'line']],
          'text-font': MAP_FONT_BOLD,
          'text-size': ['interpolate', ['linear'], ['zoom'], 13.5, 8.5, 17, 11.5],
          'text-rotation-alignment': 'viewport',
          'text-optional': true,
          'text-padding': 0,
        },
        paint: {
          'text-color': '#FFFFFF',
          'text-halo-color': [
            'match',
            ['get', 'mode'],
            'train',
            VEHICLE_LABEL_HALO.train,
            'tram',
            VEHICLE_LABEL_HALO.tram,
            VEHICLE_LABEL_HALO.bus,
          ],
          'text-halo-width': 1.6,
        },
      });
      map.addLayer({
        id: LAYER.halo,
        type: 'circle',
        source: SRC.markers,
        filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'pulse'], true]],
        paint: {
          'circle-radius': 14,
          'circle-color': ['match', ['get', 'kind'], 'police', KIND_COLORS.police, KIND_COLORS.news],
          'circle-opacity': 0.25,
        },
      });
      map.addLayer({
        id: LAYER.clusters,
        type: 'circle',
        source: SRC.markers,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': dark ? '#2A3950' : '#FFFFFF',
          'circle-stroke-color': dark ? '#5B6F8C' : '#94A3B8',
          'circle-stroke-width': 1.5,
          'circle-radius': ['step', ['get', 'point_count'], 14, 5, 17, 15, 21],
        },
      });
      map.addLayer({
        id: LAYER.clusterCount,
        type: 'symbol',
        source: SRC.markers,
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-font': MAP_FONT_BOLD,
          'text-size': 12,
          'text-allow-overlap': true,
        },
        paint: { 'text-color': dark ? '#E2E8F0' : '#1E293B' },
      });
      map.addLayer({
        id: LAYER.selected,
        type: 'circle',
        source: SRC.markers,
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'rank'], 1, 15, 4, 20],
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': dark ? '#F1F5F9' : '#1E293B',
          'circle-stroke-width': 2,
        },
      });
      map.addLayer({
        id: LAYER.markers,
        type: 'symbol',
        source: SRC.markers,
        filter: ['!', ['has', 'point_count']],
        layout: {
          'icon-image': ['get', 'icon'],
          'icon-size': ['interpolate', ['linear'], ['get', 'rank'], 1, 0.78, 2, 0.9, 3, 1, 4, 1.18],
          'icon-allow-overlap': true,
          'symbol-sort-key': ['get', 'rank'],
          'text-field': ['step', ['zoom'], '', 13.5, ['get', 'label']],
          'text-font': MAP_FONT_REGULAR,
          'text-size': 11,
          'text-offset': [0, 1.5],
          'text-anchor': 'top',
          'text-optional': true,
          'text-max-width': 10,
        },
        paint: {
          'text-color': dark ? '#C9C2F0' : '#4C3FA6',
          'text-halo-color': MAP_BACKGROUND[tone],
          'text-halo-width': 1.4,
        },
      });
      map.addLayer({
        id: LAYER.aircraft,
        type: 'symbol',
        source: SRC.aircraft,
        layout: {
          'icon-image': ['get', 'icon'],
          'icon-size': ['match', ['get', 'kind'], 'helicopter', 0.95, 0.8],
          'icon-rotate': ['match', ['get', 'kind'], 'helicopter', 0, ['get', 'track']],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
        },
      });
      map.addLayer({
        id: LAYER.hotel,
        type: 'symbol',
        source: SRC.hotel,
        layout: {
          'icon-image': ICON.hotel,
          'icon-size': 1.05,
          'icon-allow-overlap': true,
          'text-field': ['step', ['zoom'], '', 12, ['get', 'name']],
          'text-font': MAP_FONT_BOLD,
          'text-size': 11.5,
          'text-offset': [0, 1.45],
          'text-anchor': 'top',
          'text-optional': true,
        },
        paint: {
          'text-color': dark ? '#F1F5F9' : '#1E293B',
          'text-halo-color': MAP_BACKGROUND[tone],
          'text-halo-width': 1.6,
        },
      });
      map.addLayer({
        id: LAYER.transitSelected,
        type: 'circle',
        source: SRC.transit,
        filter: ['==', ['get', 'selected'], true],
        paint: {
          'circle-radius': 17,
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': dark ? '#F1F5F9' : '#1E293B',
          'circle-stroke-width': 2,
          'circle-translate': HUB_OFFSET,
        },
      });
      map.addLayer({
        id: LAYER.transit,
        type: 'symbol',
        source: SRC.transit,
        layout: {
          'icon-image': ['get', 'icon'],
          'icon-size': 0.92,
          'icon-offset': [HUB_OFFSET[0] / 0.92, HUB_OFFSET[1] / 0.92],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'text-field': ['get', 'label'],
          'text-font': MAP_FONT_BOLD,
          'text-size': 11,
          'text-anchor': 'left',
          'text-offset': [(HUB_OFFSET[0] + 15) / 11, HUB_OFFSET[1] / 11],
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: {
          'text-color': [
            'match',
            ['get', 'status'],
            'disrupted',
            TRANSIT_STATUS_COLORS.disrupted,
            'delays',
            dark ? TRANSIT_STATUS_COLORS.delays : '#B7791F',
            dark ? '#E2E8F0' : '#1E293B',
          ],
          'text-halo-color': MAP_BACKGROUND[tone],
          'text-halo-width': 1.6,
        },
      });

      map.on('click', (e) => {
        const hit = map.queryRenderedFeatures(e.point, { layers: CLICKABLE })[0] as MapGeoJSONFeature | undefined;
        if (!hit) {
          onSelectRef.current(null);
          return;
        }
        if (hit.layer.id === LAYER.clusters) {
          const clusterId = hit.properties?.cluster_id as number;
          const source = map.getSource(SRC.markers) as GeoJSONSource;
          void source.getClusterExpansionZoom(clusterId).then((zoom) => {
            const [lon, lat] = (hit.geometry as Point).coordinates;
            map.easeTo({ center: [lon, lat], zoom: zoom + 0.3 });
          });
          return;
        }
        onSelectRef.current(String(hit.properties?.id));
      });
      map.on('mousemove', (e) => {
        const over = map.queryRenderedFeatures(e.point, { layers: CLICKABLE }).length > 0;
        map.getCanvas().style.cursor = over ? 'pointer' : '';
      });

      setReady(true);
    });

    const resize = new ResizeObserver(() => map.resize());
    resize.observe(container);

    return () => {
      resize.disconnect();
      setReady(false);
      mapRef.current = null;
      map.remove();
    };
    // The hotel position is fixed; the map is rebuilt only when the tone changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tone]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource(SRC.markers) as GeoJSONSource | undefined)?.setData(toFeatureCollection(markers));
  }, [ready, markers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource(SRC.aircraft) as GeoJSONSource | undefined)?.setData(toFeatureCollection(aircraft));
  }, [ready, aircraft]);

  // The badge sits at the hotel; the pin colour and the "+12'" label come from the stops.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const features = transitHub
      ? toFeatureCollection([{ ...transitHub, latitude: hotel.latitude, longitude: hotel.longitude }]).features.map(
          (f) => {
            const maxDelay = Math.max(0, ...(transitHub.stops ?? []).map((s) => s.maxDelayMinutes));
            return {
              ...f,
              properties: {
                ...f.properties,
                status: transitHub.status ?? 'unknown',
                label: maxDelay >= 3 ? `+${maxDelay}'` : '',
                selected: selectedId === transitHub.id,
              },
            };
          },
        )
      : [];
    (map.getSource(SRC.transit) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features });
  }, [ready, transitHub, selectedId, hotel.latitude, hotel.longitude]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.setFilter(LAYER.selected, ['all', ['!', ['has', 'point_count']], ['==', ['get', 'id'], selectedId ?? '']]);
    map.setFilter(LAYER.vehicleSelected, ['==', ['get', 'id'], selectedId ?? '']);
    map.setFilter(LAYER.stationSelected, ['==', ['get', 'id'], selectedId ?? '']);
  }, [ready, selectedId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource(SRC.stations) as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: stations.map((s) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [s.longitude, s.latitude] },
        properties: (() => {
          const cells = stationCells(s.modes);
          return {
            id: `${STATION_ID_PREFIX}${s.id}`,
            label: stationLabel(s),
            tier: s.tier,
            departures: s.departures,
            cells: cells.length,
            icon: stationIconId(cells),
            iconSelected: stationIconId(cells, true),
          };
        })(),
      })),
    });
  }, [ready, stations]);

  // Vehicles glide along the paths from the server, by server time.
  const vehiclesRef = useRef({ vehicles, offset: vehicleClockOffsetMs, selectedId });
  vehiclesRef.current = { vehicles, offset: vehicleClockOffsetMs, selectedId };
  /** Direction shown per vehicle: kept while it stands, turned smoothly while it moves. */
  const headingsRef = useRef(new Map<string, number>());
  const hasVehicles = vehicles.length > 0;
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const source = map.getSource(SRC.vehicles) as GeoJSONSource | undefined;
    if (!source) return;
    if (!hasVehicles) {
      source.setData(emptyCollection());
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const every = reduced ? VEHICLE_FRAME_REDUCED_MS : VEHICLE_FRAME_MS;
    let frame = 0;
    let last = 0;
    const headings = headingsRef.current;
    const draw = () => {
      const { vehicles: list, offset, selectedId: selected } = vehiclesRef.current;
      const at = Date.now() + offset;
      const features: Feature<Point>[] = [];
      const seen = new Set<string>();
      for (const v of list) {
        if (at >= v.endsAt || v.path.length === 0) continue;
        if (at - v.path[v.path.length - 1][2] > VEHICLE_STALE_MS) continue;
        const [lon, lat] = positionAlongPath(v.path, at);
        const id = `${VEHICLE_ID_PREFIX}${v.id}`;
        const shown = headings.get(id);
        const travel = travelHeading(v.path, at);
        // A vehicle first seen standing faces its next stretch.
        const heading =
          shown == null
            ? (travel ?? headingAlongPath(v.path, at) ?? 0)
            : travel == null
              ? shown
              : turnTowards(shown, travel, reduced ? 1 : VEHICLE_TURN_SHARE);
        headings.set(id, heading);
        seen.add(id);
        const delay = v.delayMinutes ?? 0;
        const state: VehicleDelayState =
          delay >= TRANSIT_MAJOR_DELAY_MINUTES ? 'veryLate' : delay >= TRANSIT_DELAY_MINUTES ? 'late' : 'ok';
        const shape: VehicleShape = v.mode === 'train' || v.mode === 'tram' ? v.mode : 'bus';
        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [lon, lat] },
          properties: {
            id,
            mode: v.mode,
            line: v.line,
            delay,
            bearing: Math.round(heading),
            icon: vehicleIconId(shape, state),
            sort: id === selected ? 3 : shape === 'train' ? 0 : delay >= TRANSIT_DELAY_MINUTES ? 2 : 1,
          },
        });
      }
      for (const id of headings.keys()) if (!seen.has(id)) headings.delete(id);
      source.setData({ type: 'FeatureCollection', features });
    };
    const tick = (t: number) => {
      if (t - last >= every) {
        last = t;
        draw();
      }
      frame = requestAnimationFrame(tick);
    };
    draw();
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ready, hasVehicles]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.setPadding(padding);
  }, [ready, padding]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !focus) return;
    map.flyTo({
      center: [focus.longitude, focus.latitude],
      zoom: focus.zoom ?? Math.max(map.getZoom(), 15),
      duration: 900,
      essential: true,
    });
  }, [ready, focus]);

  // 2D/3D: tilt the map and raise the buildings, or lay everything flat and face north again.
  useEffect(() => {
    const map = mapRef.current;
    threeDControlRef.current?.update(threeD, threeD ? threeDLabels.toTwoD : threeDLabels.toThreeD);
    if (!ready || !map) return;
    if (map.getLayer(BUILDINGS_3D_LAYER)) map.setLayoutProperty(BUILDINGS_3D_LAYER, 'visibility', threeD ? 'visible' : 'none');
    if (threeD) {
      map.dragRotate.enable();
      map.touchZoomRotate.enableRotation();
      map.keyboard.enableRotation();
      map.easeTo({
        pitch: THREE_D_PITCH,
        bearing: map.getBearing() || -17,
        zoom: Math.max(map.getZoom(), THREE_D_MIN_ZOOM),
        duration: 900,
      });
    } else {
      map.dragRotate.disable();
      map.touchZoomRotate.disableRotation();
      map.keyboard.disableRotation();
      map.easeTo({ pitch: 0, bearing: 0, duration: 700 });
    }
  }, [ready, threeD, threeDLabels.toThreeD, threeDLabels.toTwoD]);

  // Gentle pulse for fresh, serious reports. Off when the system asks for less motion.
  const hasPulse = markers.some((m) => m.pulse && m.latitude != null);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !hasPulse) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const started = performance.now();
    const tick = (t: number) => {
      const phase = ((t - started) % 2000) / 2000;
      if (map.getLayer(LAYER.halo)) {
        map.setPaintProperty(LAYER.halo, 'circle-radius', 13 + phase * 14);
        map.setPaintProperty(LAYER.halo, 'circle-opacity', 0.32 * (1 - phase));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ready, hasPulse]);

  return (
    <div
      ref={containerRef}
      className={dark ? 'monitor-map monitor-map--dark h-full w-full' : 'monitor-map h-full w-full'}
      style={{ background: MAP_BACKGROUND[tone] }}
    />
  );
}
