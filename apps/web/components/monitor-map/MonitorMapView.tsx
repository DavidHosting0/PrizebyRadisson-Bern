'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useLocale, useTranslations } from 'next-intl';
import { usePermission } from '@/lib/auth-context';
import { useMonitorMapSnapshot } from '@/lib/hooks/useMonitorMapSnapshot';
import { useMonitorMapTransit } from '@/lib/hooks/useMonitorMapTransit';
import { useMonitorMapVehicles } from '@/lib/hooks/useMonitorMapVehicles';
import { useMonitorMapStations } from '@/lib/hooks/useMonitorMapStations';
import { useMonitorMapTraffic } from '@/lib/hooks/useMonitorMapTraffic';
import { useEventRadarEvents } from '@/lib/hooks/useEventRadar';
import { addDays, toDateKey } from '@/components/event-radar/event-radar-dates';
import { AppPageChrome } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import type { FocusRequest, MapPadding } from './MonitorMapCanvas';
import { DetailCard } from './DetailCard';
import { FeedPanel } from './FeedPanel';
import { LayerPanel } from './LayerPanel';
import { MapSearch } from './MapSearch';
import { buildSources } from './SourceStatus';
import { StatusStrip } from './StatusStrip';
import {
  stationItem,
  summarize,
  TRANSIT_HUB_ID,
  VEHICLE_ID_PREFIX,
  vehicleItem,
  viewOf,
  visibleItems,
  VIEW_LAYERS,
  type LayerKey,
  type LayerState,
  type MapData,
  type MapItem,
  type MapItemKind,
  type RangeKey,
  type ViewKey,
} from './monitor-map-items';
import { formatClock } from './monitor-map-ui';
import { useTheme } from '@/lib/theme-context';

const MonitorMapCanvas = dynamic(() => import('./MonitorMapCanvas').then((m) => m.MonitorMapCanvas), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#121a26]" />,
});

/** Re-render once a minute so "vor 5 Min." and the time windows stay right. */
function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Which layer shows an item, so picking a search result can switch it on. */
const LAYER_OF_KIND: Record<MapItemKind, LayerKey> = {
  police: 'police',
  news: 'news',
  event: 'events',
  aircraft: 'aviation',
  helicopter: 'aviation',
  transit: 'transit',
  disruption: 'transit',
  vehicle: 'vehicles',
  station: 'stops',
  roadSituation: 'traffic',
  trafficCounter: 'traffic',
};

const ALL_LAYERS: LayerState = {
  police: true,
  news: true,
  events: true,
  aviation: true,
  transit: true,
  stops: true,
  vehicles: true,
  traffic: true,
};

/** A yes/no setting kept in this browser (list hidden, 3D view). */
function useStoredFlag(key: string, initial: boolean): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    const stored = window.localStorage.getItem(key);
    if (stored != null) setValue(stored === '1');
  }, [key]);
  const set = useCallback(
    (next: boolean) => {
      setValue(next);
      window.localStorage.setItem(key, next ? '1' : '0');
    },
    [key],
  );
  return [value, set];
}

/** True while the user types in a field: "/" then belongs to the text, not to the search. */
function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

function useIsLarge() {
  const [large, setLarge] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setLarge(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return large;
}

export function MonitorMapView({
  tone = 'light',
  onEnterMobile,
}: {
  tone?: 'light' | 'dark';
  onEnterMobile?: () => void;
} = {}) {
  const dark = tone === 'dark';
  // Page around the map: dark classes with derived light colours. The map itself has two styles.
  const { theme } = useTheme();
  const mapTone = theme === 'light' ? 'light' : tone;
  const t = useTranslations('monitorMap');
  const locale = useLocale();
  const now = useNow(60_000);
  const isLarge = useIsLarge();

  const canSeeEvents = usePermission('EVENT_RADAR_READ');
  const { data, isLoading, error, dataUpdatedAt } = useMonitorMapSnapshot();
  const today = useMemo(() => new Date(now), [now]);
  const fromKey = toDateKey(today);
  const toKey = toDateKey(addDays(today, 6));
  const eventsQuery = useEventRadarEvents(fromKey, toKey, canSeeEvents);
  // Always loaded: the status row shows public transport whatever layers are on.
  const transitQuery = useMonitorMapTransit();
  // Also always loaded: the status row tells about jams and closures on the roads.
  const trafficQuery = useMonitorMapTraffic();

  const [layers, setLayers] = useState<LayerState>(VIEW_LAYERS.all);
  const [range, setRange] = useState<RangeKey>('days3');
  const [dangerOnly, setDangerOnly] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const [layersOpen, setLayersOpen] = useState(true);
  const [listOpen, setListOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [feedHidden, setFeedHidden] = useStoredFlag('monitorMap.feedHidden', false);
  const [threeD, setThreeD] = useStoredFlag('monitorMap.threeD', false);

  // Small screens start with the panel folded so the map has room.
  useEffect(() => {
    if (!window.matchMedia('(min-width: 1024px)').matches) setLayersOpen(false);
  }, []);

  const available: LayerState = useMemo(
    () => ({
      police: true,
      news: true,
      events: canSeeEvents,
      aviation: true,
      transit: true,
      stops: true,
      vehicles: true,
      traffic: true,
    }),
    [canSeeEvents],
  );
  const effectiveLayers: LayerState = useMemo(
    () => ({ ...layers, events: layers.events && canSeeEvents }),
    [layers, canSeeEvents],
  );

  // Vehicles are loaded only while their layer is on: the server then asks for delays once a minute.
  const vehiclesQuery = useMonitorMapVehicles(effectiveLayers.vehicles);
  const vehicles = useMemo(
    () => (effectiveLayers.vehicles ? (vehiclesQuery.data?.vehicles ?? []) : []),
    [effectiveLayers.vehicles, vehiclesQuery.data],
  );
  const vehicleNote = useMemo(() => {
    const v = vehiclesQuery.data;
    if (!effectiveLayers.vehicles) return null;
    if (vehiclesQuery.isError) return t('vehicles.loadError');
    if (!v) return null;
    if (v.timetableStatus === 'preparing') return t('vehicles.preparing');
    if (v.timetableStatus === 'error') return t('vehicles.timetableError');
    if (v.realtimeStatus === 'no-key') return t('vehicles.noKey');
    if (v.realtimeStatus === 'error') return t('vehicles.realtimeError');
    return null;
  }, [effectiveLayers.vehicles, vehiclesQuery.data, vehiclesQuery.isError, t]);

  const trafficNote = useMemo(() => {
    if (!effectiveLayers.traffic) return null;
    if (trafficQuery.isError) return t('traffic.loadError');
    const tr = trafficQuery.data;
    if (!tr) return null;
    const { status: s } = tr.situations;
    const { status: c } = tr.counters;
    if (s === 'no-key' && c === 'no-key') return t('traffic.noKey');
    if (s === 'error' || c === 'error') return t('traffic.error');
    if (s === 'no-key') return t('traffic.noKeySituations');
    if (c === 'no-key') return t('traffic.noKeyCounters');
    if (c === 'preparing') return t('traffic.preparing');
    return null;
  }, [effectiveLayers.traffic, trafficQuery.data, trafficQuery.isError, t]);

  // Stations change only with the timetable; always loaded so the search finds them too.
  const stationsQuery = useMonitorMapStations(true);
  const stationItems = useMemo(() => (stationsQuery.data?.stations ?? []).map(stationItem), [stationsQuery.data]);
  const mapStations = useMemo(
    () => (effectiveLayers.stops ? (stationsQuery.data?.stations ?? []) : []),
    [effectiveLayers.stops, stationsQuery.data],
  );
  const vehicleIds = useMemo(() => new Set(vehicles.map((v) => v.id)), [vehicles]);

  const mapData: MapData | null = useMemo(
    () =>
      data
        ? {
            news: data.news,
            police: data.police,
            aviation: data.aviation,
            events: canSeeEvents ? (eventsQuery.data?.events ?? []) : [],
            transit: transitQuery.data ?? null,
            traffic: trafficQuery.data ?? null,
          }
        : null,
    [data, eventsQuery.data, canSeeEvents, transitQuery.data, trafficQuery.data],
  );

  const hubTitle = t('transit.hubTitle');
  const visible = useMemo(
    () => (mapData ? visibleItems(mapData, { layers: effectiveLayers, range, dangerOnly }, now, hubTitle) : null),
    [mapData, effectiveLayers, range, dangerOnly, now, hubTitle],
  );
  const summary = useMemo(() => (mapData ? summarize(mapData, now) : null), [mapData, now]);

  const markers = useMemo(
    () => (visible ? [...visible.reports, ...visible.events, ...visible.disruptions] : []),
    [visible],
  );
  const aircraft = visible?.aircraft ?? [];
  const transitHub = visible?.transitHub ?? null;
  const helicopters = useMemo(() => aircraft.filter((a) => a.kind === 'helicopter'), [aircraft]);
  const transitList = useMemo(
    () => (visible ? [...(visible.transitHub ? [visible.transitHub] : []), ...visible.disruptions] : []),
    [visible],
  );
  const roadSituations = useMemo(() => visible?.roadSituations ?? [], [visible]);
  const trafficCounters = useMemo(() => visible?.trafficCounters ?? [], [visible]);
  const listTotal = visible
    ? visible.reports.length + visible.events.length + transitList.length + roadSituations.length + helicopters.length
    : 0;

  const counts: Record<LayerKey, number | null> = useMemo(() => {
    const stops = stationsQuery.data ? stationsQuery.data.stations.length : null;
    if (!mapData) return { police: 0, news: 0, events: 0, aviation: 0, transit: 0, stops, vehicles: null, traffic: null };
    const all = visibleItems(mapData, { layers: VIEW_LAYERS.all, range, dangerOnly }, now);
    return {
      police: all.reports.filter((r) => r.kind === 'police').length,
      news: all.reports.filter((r) => r.kind === 'news').length,
      events: all.events.length,
      aviation: all.aircraft.length,
      transit: all.disruptions.length,
      traffic: mapData.traffic ? all.roadSituations.length : null,
      stops,
      // Not loaded while the layer is off, so no number then.
      vehicles: effectiveLayers.vehicles && vehiclesQuery.data ? vehicles.length : null,
    };
  }, [mapData, range, dangerOnly, now, effectiveLayers.vehicles, vehiclesQuery.data, vehicles.length, stationsQuery.data]);

  // Search runs over every layer (with the chosen time range), not only the visible ones.
  const searchable = useMemo(() => {
    if (!mapData) return [];
    const all = visibleItems(mapData, { layers: { ...ALL_LAYERS, events: canSeeEvents }, range, dangerOnly }, now, hubTitle);
    return [
      ...all.reports,
      ...all.events,
      ...all.disruptions,
      ...all.roadSituations,
      ...all.trafficCounters,
      ...all.aircraft,
      ...(all.transitHub ? [all.transitHub] : []),
      ...stationItems,
      ...vehicles.map(vehicleItem),
    ];
  }, [mapData, canSeeEvents, range, dangerOnly, now, hubTitle, vehicles, stationItems]);

  const sources = useMemo(
    () =>
      buildSources(
        {
          snapshot: data,
          snapshotError: !!error,
          events: canSeeEvents
            ? {
                enabled: true,
                lastScanAt: eventsQuery.data?.lastScanAt ?? null,
                count: eventsQuery.data?.events.length ?? 0,
                error: eventsQuery.isError,
              }
            : null,
          transit: transitQuery.data ?? null,
          transitError: transitQuery.isError,
          vehicles: { on: effectiveLayers.vehicles, data: vehiclesQuery.data, error: vehiclesQuery.isError },
          stations: { data: stationsQuery.data, error: stationsQuery.isError },
          traffic: { data: trafficQuery.data, error: trafficQuery.isError },
          labels: { noKey: t('sources.noKey'), layerOff: t('sources.layerOff'), never: t('sources.never') },
        },
        now,
      ),
    [
      data,
      error,
      canSeeEvents,
      eventsQuery.data,
      eventsQuery.isError,
      transitQuery.data,
      transitQuery.isError,
      effectiveLayers.vehicles,
      vehiclesQuery.data,
      vehiclesQuery.isError,
      stationsQuery.data,
      stationsQuery.isError,
      trafficQuery.data,
      trafficQuery.isError,
      now,
      t,
    ],
  );

  const byId = useMemo(() => {
    const m = new Map<string, MapItem>();
    for (const item of [
      ...stationItems,
      ...trafficCounters,
      ...roadSituations,
      ...markers,
      ...aircraft,
      ...transitList,
      ...vehicles.map(vehicleItem),
    ]) {
      m.set(item.id, item);
    }
    return m;
  }, [stationItems, trafficCounters, roadSituations, markers, aircraft, transitList, vehicles]);
  const selected = selectedId ? (byId.get(selectedId) ?? null) : null;

  const flyTo = useCallback((longitude: number, latitude: number, zoom?: number) => {
    setFocus({ longitude, latitude, zoom, nonce: Date.now() });
  }, []);

  const pick = useCallback(
    (item: MapItem) => {
      setSelectedId(item.id);
      // Road messages cover kilometres: no need to zoom in as far as on a report.
      const road = item.kind === 'roadSituation' || item.kind === 'trafficCounter';
      if (item.latitude != null && item.longitude != null) flyTo(item.longitude, item.latitude, road ? 14 : undefined);
      if (!isLarge) setListOpen(false);
    },
    [flyTo, isLarge],
  );

  // A search result on a hidden layer switches that layer on first.
  const pickFromSearch = useCallback(
    (item: MapItem) => {
      const layer = LAYER_OF_KIND[item.kind];
      setLayers((prev) => (prev[layer] ? prev : { ...prev, [layer]: true }));
      pick(item);
    },
    [pick],
  );

  // A departure on a station's board shows its bus, tram or train on the map.
  const pickVehicle = useCallback(
    (vehicleId: string) => {
      const item = byId.get(`${VEHICLE_ID_PREFIX}${vehicleId}`);
      if (item) pick(item);
    },
    [byId, pick],
  );

  const applyView = useCallback((view: ViewKey) => setLayers(VIEW_LAYERS[view]), []);
  const toggleLayer = useCallback((key: LayerKey) => setLayers((prev) => ({ ...prev, [key]: !prev[key] })), []);

  // A tile in the status row opens the matching view and shows its top item.
  const pickFromStatus = useCallback(
    (view: ViewKey, top: MapItem | null) => {
      applyView(view);
      if (top) {
        setSelectedId(top.id);
        if (top.latitude != null && top.longitude != null) flyTo(top.longitude, top.latitude);
      }
    },
    [applyView, flyTo],
  );

  // The transit tile opens the ÖV view with the departure board at the hotel.
  const pickTransit = useCallback(() => {
    applyView('transit');
    setSelectedId(TRANSIT_HUB_ID);
    if (data) flyTo(data.hotel.longitude, data.hotel.latitude, 14);
  }, [applyView, flyTo, data]);

  // The road tile switches the traffic layer on and shows the most serious message.
  const pickTraffic = useCallback(
    (top: MapItem | null) => {
      setLayers((prev) => (prev.traffic ? prev : { ...prev, traffic: true }));
      if (top) {
        setSelectedId(top.id);
        if (top.latitude != null && top.longitude != null) flyTo(top.longitude, top.latitude, 13);
      }
    },
    [flyTo],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedId(null);
      const searchKey = (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey));
      if (searchKey && !isTyping(e.target)) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // On large screens the detail card takes the place of the layer panel, as in other map apps.
  const cardOnLeft = isLarge && selected != null;
  const padding: MapPadding = useMemo(
    () => ({ top: 56, right: 0, bottom: 0, left: cardOnLeft ? 376 : isLarge && layersOpen ? 284 : 0 }),
    [isLarge, layersOpen, cardOnLeft],
  );

  const updated = dataUpdatedAt ? formatClock(new Date(dataUpdatedAt).toISOString(), locale) : null;
  const description = updated ? t('updated', { time: updated }) : t('loading');

  let body: React.ReactNode;
  if (isLoading && !data) {
    body = (
      <div className="flex flex-1 items-center justify-center">
        <p className={clsx('text-sm', dark ? 'text-sidebar-muted' : 'text-ink-muted')}>{t('loading')}</p>
      </div>
    );
  } else if (error || !data || !visible || !summary) {
    body = (
      <div className="p-6">
        <p className={clsx('text-sm', dark ? 'text-red-300' : 'text-red-600')}>
          {t('loadError')}
          {error instanceof Error ? ` ${error.message}` : ''}
        </p>
      </div>
    );
  } else {
    body = (
      <div className={clsx('relative flex min-h-0 flex-1', dark ? 'bg-[#121a26]' : 'bg-surface-muted')}>
        <div className="relative min-w-0 flex-1">
          <MonitorMapCanvas
            tone={mapTone}
            markers={markers}
            aircraft={aircraft}
            transitHub={transitHub}
            vehicles={vehicles}
            vehicleClockOffsetMs={vehiclesQuery.data?.clockOffsetMs ?? 0}
            stations={mapStations}
            roadSituations={roadSituations}
            trafficCounters={trafficCounters}
            hotel={data.hotel}
            selectedId={selectedId}
            onSelect={setSelectedId}
            focus={focus}
            padding={padding}
            threeD={threeD}
            onThreeDChange={setThreeD}
            threeDLabels={{ toThreeD: t('controls.threeD'), toTwoD: t('controls.twoD') }}
          />

          <StatusStrip
            dark={dark}
            summary={summary}
            showEvents={canSeeEvents}
            sources={sources}
            onPickSafety={(top) => pickFromStatus('safety', top)}
            onPickEvents={(top) => pickFromStatus('events', top)}
            onPickTransit={pickTransit}
            onPickTraffic={pickTraffic}
            onSearch={() => setSearchOpen(true)}
            className={clsx('absolute left-3 top-3 z-[4]', isLarge && feedHidden ? 'right-[148px]' : 'right-3')}
          />

          {searchOpen && (
            <MapSearch
              dark={dark}
              items={searchable}
              hotel={data.hotel}
              onPick={pickFromSearch}
              onClose={() => setSearchOpen(false)}
              className="absolute left-1/2 top-[54px] z-[6] w-[min(520px,calc(100%-24px))] -translate-x-1/2"
            />
          )}

          {isLarge && feedHidden && (
            <button
              type="button"
              onClick={() => setFeedHidden(false)}
              className={clsx(
                'absolute right-3 top-3 z-[4] flex h-9 items-center gap-2 rounded-card border px-3 text-sm font-medium',
                dark
                  ? 'border-sidebar-border/70 bg-[#1A2332]/95 text-slate-100 hover:bg-[#222d3f]'
                  : 'border-border bg-white/95 text-ink shadow-card hover:bg-surface-muted',
              )}
              aria-label={t('controls.showList')}
              title={t('controls.showList')}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 6l-6 6 6 6" />
              </svg>
              {t('feed.title')}
              <span className={clsx('font-mono text-xs tabular-nums', dark ? 'text-sidebar-muted' : 'text-ink-muted')}>
                {listTotal}
              </span>
            </button>
          )}

          {!cardOnLeft && (
            <LayerPanel
              dark={dark}
              open={layersOpen}
              onOpenChange={setLayersOpen}
              view={viewOf(effectiveLayers)}
              onView={applyView}
              range={range}
              onRange={setRange}
              layers={effectiveLayers}
              available={available}
              onToggle={toggleLayer}
              dangerOnly={dangerOnly}
              onDangerOnly={setDangerOnly}
              counts={counts}
              notes={{ ...(vehicleNote ? { vehicles: vehicleNote } : {}), ...(trafficNote ? { traffic: trafficNote } : {}) }}
              onHotel={() => flyTo(data.hotel.longitude, data.hotel.latitude, 14)}
              className="absolute left-3 top-[56px] max-h-[calc(100%-68px)] overflow-y-auto"
            />
          )}

          {selected && (
            <DetailCard
              dark={dark}
              item={selected}
              now={now}
              hotel={data.hotel}
              clockOffsetMs={vehiclesQuery.data?.clockOffsetMs ?? 0}
              vehicleIds={vehicleIds}
              onPickVehicle={pickVehicle}
              onClose={() => setSelectedId(null)}
              className="absolute inset-x-2 bottom-[calc(0.5rem+var(--phone-bar,0px))] z-[2] max-h-[75%] overflow-y-auto sm:inset-x-auto sm:left-3 sm:w-[360px] lg:bottom-auto lg:top-[56px] lg:max-h-[calc(100%-68px)]"
            />
          )}

          {!listOpen && !selected && (
            <button
              type="button"
              onClick={() => setListOpen(true)}
              className={clsx(
                'absolute bottom-[calc(0.75rem+var(--phone-bar,0px))] left-3 flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium lg:hidden',
                dark
                  ? 'border-sidebar-border/70 bg-[#1A2332]/95 text-slate-100'
                  : 'border-border bg-white text-ink shadow-card',
              )}
            >
              {t('controls.list')}
              <span className={dark ? 'text-sidebar-muted' : 'text-ink-muted'}>{listTotal}</span>
            </button>
          )}
        </div>

        <FeedPanel
          dark={dark}
          reports={visible.reports}
          events={visible.events}
          transit={transitList}
          traffic={roadSituations}
          helicopters={helicopters}
          selectedId={selectedId}
          hotel={data.hotel}
          onPick={pick}
          onClose={() => setListOpen(false)}
          onHide={() => setFeedHidden(true)}
          now={now}
          className={clsx(
            'z-[3] lg:static lg:h-auto lg:w-72 lg:rounded-none lg:border-0 lg:border-l xl:w-80',
            feedHidden ? 'lg:hidden' : 'lg:flex',
            dark ? 'lg:border-sidebar-border/60' : 'lg:border-border',
            listOpen
              ? clsx(
                  'absolute inset-x-0 bottom-0 flex h-[60%] rounded-t-card border-t pb-[var(--phone-bar,0px)] lg:pb-0',
                  dark ? 'border-sidebar-border/70' : 'border-border',
                )
              : 'hidden',
          )}
        />
      </div>
    );
  }

  if (dark) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <AppPageChrome
          title={t('title')}
          description={description}
          actions={<AppChromeTools onEnterMobile={onEnterMobile} />}
        />
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{body}</div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col md:h-[calc(100dvh-4rem)]">
      <div className="shrink-0 border-b border-border bg-surface px-4 py-3">
        <h1 className="text-lg font-semibold text-ink">{t('title')}</h1>
        <p className="text-xs text-ink-muted">{description}</p>
      </div>
      {body}
    </div>
  );
}
