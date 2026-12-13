'use client';

import { useEffect, useRef, useState } from 'react';
import type { Feature, Point } from 'geojson';
import {
  headingAlongPath,
  positionAlongPath,
  TRANSIT_DELAY_MINUTES,
  TRANSIT_MAJOR_DELAY_MINUTES,
  VEHICLES_MIN_ZOOM,
  type MonitorMapVehicle,
} from '@housekeeping/shared';
import {
  GeoJSONSource,
  Map as MapLibreMap,
  NavigationControl,
  getVersion,
  setWorkerUrl,
  type MapGeoJSONFeature,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import './monitor-map.css';
import {
  addMapIcons,
  ICON,
  KIND_COLORS,
  TRANSIT_STATUS_COLORS,
  VEHICLE_LABEL_HALO,
  VEHICLE_MODE_COLORS,
  vehicleIconId,
  type VehicleDelayState,
  type VehicleShape,
} from './map-icons';
import { buildMapStyle, MAP_BACKGROUND, MAP_FONT_BOLD, MAP_FONT_REGULAR, type MapTone } from './map-style';
import { circleLine, toFeatureCollection, VEHICLE_ID_PREFIX, type MapItem } from './monitor-map-items';

/** Vehicles move by redrawing their positions this often; smooth enough and light on a wall screen. */
const VEHICLE_FRAME_MS = 120;
/** With reduced motion the vehicles jump every few seconds instead of gliding. */
const VEHICLE_FRAME_REDUCED_MS = 5_000;
/** A vehicle whose path ended this long ago is no longer trusted (refresh failed). */
const VEHICLE_STALE_MS = 90_000;
/** From this zoom the vehicles are drawn as shapes turned in their direction, below it as dots. */
const VEHICLE_MODEL_ZOOM = 14;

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
  hotel: { name: string; latitude: number; longitude: number };
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  focus: FocusRequest | null;
  /** Space the floating panels cover, so the map centres in the free part. */
  padding: MapPadding;
};

const SRC = {
  markers: 'mm-markers',
  aircraft: 'mm-aircraft',
  hotel: 'mm-hotel',
  ring: 'mm-hotel-ring',
  transit: 'mm-transit',
  vehicles: 'mm-vehicles',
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
  vehicles: 'mm-vehicles',
  vehicleModels: 'mm-vehicle-models',
} as const;

const CLICKABLE = [LAYER.clusters, LAYER.markers, LAYER.aircraft, LAYER.transit, LAYER.vehicles, LAYER.vehicleModels];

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
  hotel,
  selectedId,
  onSelect,
  focus,
  padding,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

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
      // Vehicles lie under the pins: reports and events stay readable in the ÖV view.
      // Zoom must be the outermost expression, so the selection ring gets its own (larger) stops.
      const vehicleRadius = (extra: number) =>
        ['interpolate', ['linear'], ['zoom'], VEHICLES_MIN_ZOOM, 2.8 + extra, 13, 3.9 + extra, 15, 5.4 + extra * 2, 17, 7.5 + extra * 3] as [
          'interpolate',
          ...unknown[],
        ];
      map.addLayer({
        id: LAYER.vehicleSelected,
        type: 'circle',
        source: SRC.vehicles,
        minzoom: VEHICLES_MIN_ZOOM,
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'circle-radius': vehicleRadius(5) as never,
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': dark ? '#F1F5F9' : '#1E293B',
          'circle-stroke-width': 2,
        },
      });
      map.addLayer({
        id: LAYER.vehicles,
        type: 'circle',
        source: SRC.vehicles,
        minzoom: VEHICLES_MIN_ZOOM,
        maxzoom: VEHICLE_MODEL_ZOOM,
        paint: {
          'circle-radius': vehicleRadius(0) as never,
          'circle-color': [
            'match',
            ['get', 'mode'],
            'train',
            VEHICLE_MODE_COLORS.train,
            'tram',
            VEHICLE_MODE_COLORS.tram,
            VEHICLE_MODE_COLORS.bus,
          ],
          'circle-stroke-color': [
            'step',
            ['get', 'delay'],
            MAP_BACKGROUND[tone],
            TRANSIT_DELAY_MINUTES,
            TRANSIT_STATUS_COLORS.delays,
            TRANSIT_MAJOR_DELAY_MINUTES,
            TRANSIT_STATUS_COLORS.disrupted,
          ],
          'circle-stroke-width': ['step', ['get', 'delay'], 1.2, TRANSIT_DELAY_MINUTES, 2.2],
        },
      });
      // Closer in: the vehicle shape, turned in the direction of travel, with its line number on top.
      map.addLayer({
        id: LAYER.vehicleModels,
        type: 'symbol',
        source: SRC.vehicles,
        minzoom: VEHICLE_MODEL_ZOOM,
        layout: {
          'icon-image': ['get', 'icon'],
          'icon-rotate': ['get', 'bearing'],
          'icon-rotation-alignment': 'map',
          'icon-pitch-alignment': 'map',
          'icon-size': ['interpolate', ['linear'], ['zoom'], VEHICLE_MODEL_ZOOM, 0.62, 15, 0.78, 16, 0.98, 17, 1.25, 18, 1.6],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          // Trains below trams and buses, the selected vehicle on top.
          'symbol-sort-key': ['get', 'sort'],
          'text-field': ['get', 'line'],
          'text-font': MAP_FONT_BOLD,
          'text-size': ['interpolate', ['linear'], ['zoom'], VEHICLE_MODEL_ZOOM, 9, 17, 11.5],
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
  }, [ready, selectedId]);

  // Vehicles glide along the paths from the server, by server time.
  const vehiclesRef = useRef({ vehicles, offset: vehicleClockOffsetMs, selectedId });
  vehiclesRef.current = { vehicles, offset: vehicleClockOffsetMs, selectedId };
  /** Last known direction per vehicle, for the rare path that does not move at all. */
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
        const heading = headingAlongPath(v.path, at) ?? headings.get(id) ?? 0;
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
