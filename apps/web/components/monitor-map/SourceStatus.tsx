'use client';

import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type {
  MonitorMapSnapshot,
  MonitorMapStations,
  MonitorMapSyncLayerStatus,
  MonitorMapTraffic,
  MonitorMapTransit,
  TrafficFeedState,
  MonitorMapVehicles,
} from '@housekeeping/shared';
import { TRANSIT_STATUS_COLORS } from './map-icons';
import { formatAge, panelStyle } from './monitor-map-ui';

export type SourceKey =
  | 'police'
  | 'news'
  | 'aviation'
  | 'events'
  | 'departures'
  | 'disruptions'
  | 'roadSituations'
  | 'roadCounters'
  | 'timetable'
  | 'realtime';
export type SourceState = 'ok' | 'stale' | 'error' | 'off';
export type SourceRow = {
  key: SourceKey;
  state: SourceState;
  /** When the data was last fetched successfully. */
  at: string | null;
  count?: number | null;
  /** Error text, timetable version or why the source is off. */
  note?: string | null;
};

const STATE_COLOR: Record<SourceState, string> = {
  ok: TRANSIT_STATUS_COLORS.ok,
  stale: TRANSIT_STATUS_COLORS.delays,
  error: TRANSIT_STATUS_COLORS.disrupted,
  off: TRANSIT_STATUS_COLORS.unknown,
};

const MIN = 60_000;

export type SourceInput = {
  snapshot: MonitorMapSnapshot | undefined;
  snapshotError: boolean;
  events: { enabled: boolean; lastScanAt: string | null; count: number; error: boolean } | null;
  transit: MonitorMapTransit | null;
  transitError: boolean;
  vehicles: { on: boolean; data: MonitorMapVehicles | undefined; error: boolean };
  /** Stations come from the same timetable; they tell its state while the vehicles are off. */
  stations?: { data: MonitorMapStations | undefined; error: boolean };
  /** Traffic messages and counters from ASTRA. */
  traffic?: { data: MonitorMapTraffic | undefined; error: boolean };
  /** Text for "no key" and "layer off", from the messages. */
  labels: { noKey: string; layerOff: string; never: string };
};

function age(at: string | null, now: number): number {
  return at ? now - new Date(at).getTime() : Infinity;
}

/** Each source with its state: fresh, older than its refresh rhythm allows, failing, or switched off. */
export function buildSources(input: SourceInput, now: number): SourceRow[] {
  const { snapshot, labels } = input;
  // News and police sync every 5 minutes, aircraft every 30 seconds.
  const synced = (key: SourceKey, s: MonitorMapSyncLayerStatus | undefined, staleAfter: number): SourceRow => {
    if (!s) return { key, state: input.snapshotError ? 'error' : 'off', at: null };
    if (s.lastError) return { key, state: 'error', at: s.lastSyncAt, count: s.itemCount, note: s.lastError };
    if (!s.lastSyncAt) return { key, state: 'stale', at: null, note: labels.never };
    return { key, state: age(s.lastSyncAt, now) > staleAfter ? 'stale' : 'ok', at: s.lastSyncAt, count: s.itemCount };
  };
  const rows: SourceRow[] = [
    synced('police', snapshot?.syncStatus.police, 20 * MIN),
    synced('news', snapshot?.syncStatus.news, 20 * MIN),
    synced('aviation', snapshot?.syncStatus.aviation, 3 * MIN),
  ];

  // The event radar scans every 6 hours.
  const ev = input.events;
  if (ev?.enabled) {
    rows.push({
      key: 'events',
      state: ev.error ? 'error' : !ev.lastScanAt ? 'stale' : age(ev.lastScanAt, now) > 14 * 60 * MIN ? 'stale' : 'ok',
      at: ev.lastScanAt,
      count: ev.count,
      note: ev.lastScanAt ? null : labels.never,
    });
  }

  const tr = input.transit;
  const stopError = tr?.stops.find((s) => s.error)?.error ?? null;
  rows.push({
    key: 'departures',
    state: input.transitError || stopError ? 'error' : !tr?.departuresFetchedAt ? 'stale' : age(tr.departuresFetchedAt, now) > 5 * MIN ? 'stale' : 'ok',
    at: tr?.departuresFetchedAt ?? null,
    count: tr ? tr.stops.reduce((n, s) => n + s.departures.length, 0) : null,
    note: stopError,
  });
  rows.push({
    key: 'disruptions',
    state:
      input.transitError || tr?.disruptionsStatus === 'error'
        ? 'error'
        : tr?.disruptionsStatus === 'no-key'
          ? 'off'
          : age(tr?.disruptionsFetchedAt ?? null, now) > 10 * MIN
            ? 'stale'
            : 'ok',
    at: tr?.disruptionsFetchedAt ?? null,
    count: tr && tr.disruptionsStatus === 'ok' ? tr.disruptions.length : null,
    note: tr?.disruptionsStatus === 'no-key' ? labels.noKey : (tr?.disruptionsError ?? null),
  });

  // Traffic messages refresh every 5 minutes, counters every minute.
  const tf = input.traffic;
  if (tf) {
    const road = (key: SourceKey, feed: TrafficFeedState | undefined, count: number | undefined, staleAfter: number): SourceRow => {
      if (tf.error || feed?.status === 'error') return { key, state: 'error', at: feed?.fetchedAt ?? null, note: feed?.error ?? null };
      if (!feed) return { key, state: 'stale', at: null, note: labels.never };
      if (feed.status === 'no-key') return { key, state: 'off', at: null, note: labels.noKey };
      if (feed.status === 'preparing') return { key, state: 'stale', at: feed.fetchedAt, note: labels.never };
      return { key, state: age(feed.fetchedAt, now) > staleAfter ? 'stale' : 'ok', at: feed.fetchedAt, count: count ?? null };
    };
    rows.push(road('roadSituations', tf.data?.situations, tf.data?.situations.items.length, 15 * MIN));
    rows.push(road('roadCounters', tf.data?.counters, tf.data?.counters.items.length, 5 * MIN));
  }

  // Vehicles are only loaded while their layer is on.
  const v = input.vehicles;
  const st = input.stations;
  if (!v.on || (!v.data && !v.error)) {
    if (st && (st.data || st.error)) {
      const status = st.data?.timetableStatus;
      rows.push({
        key: 'timetable',
        state: st.error || status === 'error' ? 'error' : status === 'preparing' ? 'stale' : 'ok',
        at: st.data?.generatedAt ?? null,
        count: st.data?.stations.length ?? null,
        note: st.data?.timetableVersion ?? null,
      });
    } else {
      rows.push({ key: 'timetable', state: 'off', at: null, note: v.on ? null : labels.layerOff });
    }
    rows.push({ key: 'realtime', state: 'off', at: null, note: v.on ? null : labels.layerOff });
  } else {
    const d = v.data;
    rows.push({
      key: 'timetable',
      state: v.error || d?.timetableStatus === 'error' ? 'error' : d?.timetableStatus === 'preparing' ? 'stale' : 'ok',
      at: d?.generatedAt ?? null,
      count: d?.vehicles.length ?? null,
      note: d?.timetableError ?? d?.timetableVersion ?? null,
    });
    rows.push({
      key: 'realtime',
      state:
        v.error || d?.realtimeStatus === 'error'
          ? 'error'
          : d?.realtimeStatus === 'no-key'
            ? 'off'
            : age(d?.realtimeAt ?? null, now) > 5 * MIN
              ? 'stale'
              : 'ok',
      at: d?.realtimeAt ?? null,
      note: d?.realtimeStatus === 'no-key' ? labels.noKey : (d?.realtimeError ?? null),
    });
  }
  return rows;
}

/** "Quellen 7/8" in the status row; opens the list of sources with their age. */
export function SourceStatus({ dark, rows, className }: { dark: boolean; rows: SourceRow[]; className?: string }) {
  const t = useTranslations('monitorMap.sources');
  const locale = useLocale();
  const s = panelStyle(dark);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const ref = useRef<HTMLDivElement>(null);

  // Ages tick every second while the list is open.
  useEffect(() => {
    if (!open) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const active = rows.filter((r) => r.state !== 'off');
  const healthy = active.filter((r) => r.state === 'ok').length;
  const worst: SourceState = active.some((r) => r.state === 'error')
    ? 'error'
    : active.some((r) => r.state === 'stale')
      ? 'stale'
      : 'ok';

  return (
    <div ref={ref} className={clsx('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={clsx(
          'flex h-full items-center gap-2 px-3 text-left transition-colors duration-tap',
          s.hover,
          s.focus,
        )}
      >
        <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: STATE_COLOR[worst] }} />
        <span className={clsx('font-mono text-[10px] uppercase tracking-wider', s.muted)}>{t('button')}</span>
        <span className="font-mono text-[12px] tabular-nums">
          {healthy}/{active.length}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('title')}
          className={clsx(s.panel, 'absolute right-0 top-[calc(100%+6px)] z-[5] w-[320px] p-2')}
        >
          <p className={clsx('px-2 pb-1.5 pt-1 font-mono text-[10px] uppercase tracking-wider', s.muted)}>{t('title')}</p>
          <ul className="space-y-0.5">
            {rows.map((r) => (
              <li key={r.key} className="grid grid-cols-[10px_1fr_auto] items-baseline gap-x-2 rounded-md px-2 py-1">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 translate-y-[-1px] rounded-full"
                  style={{ backgroundColor: STATE_COLOR[r.state] }}
                />
                <span className="min-w-0">
                  <span className="text-[13px] font-medium">{t(`name.${r.key}`)}</span>
                  <span className={clsx('ml-1.5 text-[11px]', r.state === 'error' ? 'text-[#E58C8C]' : s.muted)}>
                    {t(`state.${r.state}`)}
                    {r.count != null && ` · ${t('items', { count: r.count })}`}
                  </span>
                  {r.note && (
                    <span className={clsx('block truncate font-mono text-[10.5px]', s.muted)} title={r.note}>
                      {r.note}
                    </span>
                  )}
                </span>
                <span className={clsx('font-mono text-[11px] tabular-nums', s.muted)}>
                  {r.at ? t('ago', { age: formatAge(now - new Date(r.at).getTime(), locale) }) : '–'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
