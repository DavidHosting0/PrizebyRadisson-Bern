'use client';

import { useEffect, useRef, useState } from 'react';
import type { Point } from 'geojson';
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
import { addMapIcons, ICON, KIND_COLORS } from './map-icons';
import { buildMapStyle, MAP_BACKGROUND, MAP_FONT_BOLD, MAP_FONT_REGULAR, type MapTone } from './map-style';
import { circleLine, toFeatureCollection, type MapItem } from './monitor-map-items';

// MapLibre looks for its worker next to its own script, which the bundler moves. The worker is
// copied to public/vendor by scripts/copy-maplibre-worker.mjs (before dev and build); the version
// in the query string makes browsers fetch it again after an upgrade.
setWorkerUrl(`/vendor/maplibre-gl-worker.mjs?v=${getVersion()}`);

export const BERN_CENTER: [number, number] = [7.4474, 46.948];

export type FocusRequest = { longitude: number; latitude: number; zoom?: number; nonce: number };

export type MapPadding = { top: number; right: number; bottom: number; left: number };

type Props = {
  tone: MapTone;
  /** Police, news and events: clustered when zoomed out. */
  markers: MapItem[];
  aircraft: MapItem[];
  hotel: { name: string; latitude: number; longitude: number };
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  focus: FocusRequest | null;
  /** Space the floating panels cover, so the map centres in the free part. */
  padding: MapPadding;
};

const SRC = { markers: 'mm-markers', aircraft: 'mm-aircraft', hotel: 'mm-hotel', ring: 'mm-hotel-ring' } as const;
const LAYER = {
  ring: 'mm-hotel-ring',
  halo: 'mm-halo',
  clusters: 'mm-clusters',
  clusterCount: 'mm-cluster-count',
  markers: 'mm-markers',
  selected: 'mm-selected',
  aircraft: 'mm-aircraft',
  hotel: 'mm-hotel',
} as const;

const CLICKABLE = [LAYER.clusters, LAYER.markers, LAYER.aircraft];

function emptyCollection() {
  return { type: 'FeatureCollection' as const, features: [] };
}

export function MonitorMapCanvas({
  tone,
  markers,
  aircraft,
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

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.setFilter(LAYER.selected, ['all', ['!', ['has', 'point_count']], ['==', ['get', 'id'], selectedId ?? '']]);
  }, [ready, selectedId]);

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
