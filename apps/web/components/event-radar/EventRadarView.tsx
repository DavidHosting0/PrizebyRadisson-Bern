'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  EVENT_RADAR_CATEGORIES,
  EVENT_RADAR_CITIES,
  EVENT_RADAR_SIZES,
  intlLocale,
  isSupportedLocale,
  type EventRadarCategory,
  type EventRadarCity,
  type EventRadarSize,
  type OccupancyDayDto,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useEventRadarEvents, useEventRadarOccupancy, useEventRadarSources } from '@/lib/hooks/useEventRadar';
import { AppPageBody, AppPageChrome, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { Button } from '@/components/ui/Button';
import { EventTimeline } from './EventTimeline';
import { EventList } from './EventList';
import { EventDetailPanel } from './EventDetailPanel';
import { SourceStatusList } from './SourceStatusList';
import { DayPanel } from './DayPanel';
import { buildSeries } from './event-series';
import { CITY_KEY, SIZE_KEY, SIZE_STYLE } from './event-radar-style';
import {
  addDays,
  dataWindow,
  isPageStart,
  RANGE_MODES,
  rangeFor,
  shiftAnchor,
  startOfDay,
  toDateKey,
  type RangeMode,
} from './event-radar-dates';

type View = 'timeline' | 'list' | 'sources';

const SIZE_HINT: Record<EventRadarSize, string> = {
  XL: '> 20 000',
  L: '5 000–20 000',
  M: '1 000–5 000',
  S: '< 1 000',
  INFO: '',
};

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex rounded-btn border border-sidebar-border bg-sidebar p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={clsx(
            'min-h-[36px] rounded-[8px] px-3 text-xs font-medium transition-colors duration-tap',
            value === o.value ? 'bg-white/[0.12] text-white' : 'text-sidebar-muted hover:text-white',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EventRadarView({ onEnterMobile }: { onEnterMobile?: () => void }) {
  const t = useTranslations('eventRadar');
  const rawLocale = useLocale();
  const locale = isSupportedLocale(rawLocale) ? intlLocale(rawLocale) : 'de-CH';
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const [view, setView] = useState<View>('timeline');
  const [mode, setMode] = useState<RangeMode>('threeWeeks');
  // First visible day and how many days fill the width. Panning moves start; the toolbar (arrows,
  // today, range) also bumps seq so the timeline jumps there.
  const [win, setWin] = useState(() => ({ ...rangeFor('threeWeeks', startOfDay(new Date())), seq: 0 }));
  const [today] = useState(() => startOfDay(new Date()));
  const [sizes, setSizes] = useState<Record<EventRadarSize, boolean>>({ XL: true, L: true, M: true, S: true, INFO: true });
  const [cities, setCities] = useState<Record<EventRadarCity, boolean>>({
    BERN: true,
    THUN: true,
    FRIBOURG: true,
    INTERLAKEN: true,
    CH: true,
  });
  const [category, setCategory] = useState<EventRadarCategory | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const selectEvent = (id: string | null) => {
    setSelectedId(id);
    if (id) setSelectedDay(null);
  };
  const selectDay = (key: string | null) => {
    setSelectedDay(key);
    if (key) setSelectedId(null);
  };

  const { start, days } = win;
  const end = addDays(start, days - 1);
  const goTo = (m: RangeMode, anchorDay: Date) => {
    const r = rangeFor(m, anchorDay);
    setWin((w) => ({ start: r.start, days: r.days, seq: w.seq + 1 }));
  };
  const changeMode = (m: RangeMode) => {
    setMode(m);
    goTo(m, start);
  };
  // Back goes to the start of the current page first when the view was panned off it.
  const goPrev = () => goTo(mode, isPageStart(mode, start) ? shiftAnchor(mode, start, -1) : start);
  const goNext = () => goTo(mode, shiftAnchor(mode, rangeFor(mode, start).start, 1));
  const onPan = (first: Date) => setWin((w) => ({ ...w, start: first }));

  // Events for the visible days plus a margin on both sides, so panning finds them already loaded.
  const data = dataWindow(mode, start, days);
  const eventsQuery = useEventRadarEvents(toDateKey(data.from), toDateKey(data.to));
  // Readings exist from about 3 months back to the forecast horizon: load that span once.
  const occupancyQuery = useEventRadarOccupancy(
    toDateKey(addDays(today, -100)),
    toDateKey(addDays(today, 125)),
    view !== 'sources',
  );
  const sourcesQuery = useEventRadarSources();
  const scanning = sourcesQuery.data?.scanning ?? false;
  const occupancyRunning = sourcesQuery.data?.occupancy?.running ?? false;
  const aiRunning = sourcesQuery.data?.ai?.running ?? false;

  const occupancyMap = useMemo(() => {
    if (!occupancyQuery.data) return null;
    return new Map<string, OccupancyDayDto>(occupancyQuery.data.days.map((d) => [d.date, d]));
  }, [occupancyQuery.data]);

  const wasCapturing = useRef(false);
  useEffect(() => {
    if (wasCapturing.current && !occupancyRunning) {
      void queryClient.invalidateQueries({ queryKey: ['event-radar-occupancy'] });
      void queryClient.invalidateQueries({ queryKey: ['event-radar-occupancy-day'] });
    }
    wasCapturing.current = occupancyRunning;
  }, [occupancyRunning, queryClient]);

  // New AI estimates change sizes and the detail panel: reload the events when a run ends.
  const wasAnalysing = useRef(false);
  useEffect(() => {
    if (wasAnalysing.current && !aiRunning) {
      void queryClient.invalidateQueries({ queryKey: ['event-radar-events'] });
    }
    wasAnalysing.current = aiRunning;
  }, [aiRunning, queryClient]);

  const wasScanning = useRef(false);
  useEffect(() => {
    if (wasScanning.current && !scanning) {
      void queryClient.invalidateQueries({ queryKey: ['event-radar-events'] });
    }
    wasScanning.current = scanning;
  }, [scanning, queryClient]);

  const scanMutation = useMutation({
    mutationFn: () => api('/event-radar/admin/scan', { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['event-radar-sources'] }),
  });
  const captureMutation = useMutation({
    mutationFn: () => api('/event-radar/admin/occupancy/capture', { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['event-radar-sources'] }),
  });
  const analyseMutation = useMutation({
    mutationFn: () => api('/event-radar/admin/ai/analyse', { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['event-radar-sources'] }),
  });
  const toggleMutation = useMutation({
    mutationFn: (p: { id: string; enabled: boolean }) =>
      api(`/event-radar/admin/sources/${p.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: p.enabled }) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['event-radar-sources'] });
      void queryClient.invalidateQueries({ queryKey: ['event-radar-events'] });
    },
  });

  const allEvents = useMemo(() => eventsQuery.data?.events ?? [], [eventsQuery.data]);
  const preFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEvents.filter(
      (ev) =>
        cities[ev.city] &&
        (category === 'ALL' || ev.category === category) &&
        (!q || `${ev.title} ${ev.venue ?? ''} ${ev.description ?? ''}`.toLowerCase().includes(q)),
    );
  }, [allEvents, cities, category, search]);
  /** All loaded events that pass the filters (the timeline also draws the margin it pans into). */
  const visible = useMemo(() => preFiltered.filter((ev) => sizes[ev.size]), [preFiltered, sizes]);
  const startKey = toDateKey(start);
  const endKey = toDateKey(end);
  const inRange = useMemo(() => {
    const from = new Date(`${startKey}T00:00:00`);
    const to = addDays(new Date(`${endKey}T00:00:00`), 1);
    return (ev: { startsAt: string; endsAt: string }) =>
      new Date(ev.startsAt).getTime() < to.getTime() && new Date(ev.endsAt).getTime() >= from.getTime();
  }, [startKey, endKey]);
  /** Events on the visible days, for the list, the counts and the description. */
  const inView = useMemo(() => visible.filter(inRange), [visible, inRange]);
  const sizeCounts = useMemo(() => {
    const c: Record<EventRadarSize, number> = { XL: 0, L: 0, M: 0, S: 0, INFO: 0 };
    preFiltered.filter(inRange).forEach((ev) => (c[ev.size] += 1));
    return c;
  }, [preFiltered, inRange]);

  const selected = visible.find((ev) => ev.id === selectedId) ?? null;
  const series = useMemo(() => buildSeries(visible), [visible]);
  const dayEvents = useMemo(() => {
    if (!selectedDay) return [];
    const [y, m, d] = selectedDay.split('-').map(Number);
    const dayStart = new Date(y, m - 1, d).getTime();
    const dayEnd = new Date(y, m - 1, d + 1).getTime();
    return visible
      .filter((ev) => new Date(ev.startsAt).getTime() < dayEnd && new Date(ev.endsAt).getTime() >= dayStart)
      .sort((a, b) => (a.size === 'INFO' ? 1 : 0) - (b.size === 'INFO' ? 1 : 0) || a.startsAt.localeCompare(b.startsAt));
  }, [selectedDay, visible]);

  const rangeLabel = useMemo(() => {
    const paged = isPageStart(mode, start);
    if (mode === 'month' && paged) return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(start);
    if (mode === 'quarter' && paged) {
      const f = new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' });
      return `${f.format(start)} – ${f.format(end)}`;
    }
    const f = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
    const fy = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
    return `${f.format(start)} – ${fy.format(end)}`;
  }, [mode, start, end, locale]);

  const lastScan = eventsQuery.data?.lastScanAt
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(eventsQuery.data.lastScanAt))
    : null;

  const description = [
    t('description', { count: inView.filter((e) => e.size !== 'INFO').length }),
    lastScan ? t('lastScan', { time: lastScan }) : t('neverScanned'),
  ].join(' · ');

  const toolbar = (
    <>
      <div className="flex w-full flex-wrap items-center gap-3">
        <Segmented<View>
          value={view}
          onChange={setView}
          options={[
            { value: 'timeline', label: t('view.timeline') },
            { value: 'list', label: t('view.list') },
            { value: 'sources', label: t('view.sources') },
          ]}
        />
        {view !== 'sources' && (
          <>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={t('nav.prev')}
                onClick={goPrev}
                className="flex h-9 w-9 items-center justify-center rounded-btn border border-sidebar-border text-sidebar-muted hover:bg-white/10 hover:text-white"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden>
                  <path d="M15 6l-6 6 6 6" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => goTo(mode, startOfDay(new Date()))}
                className="h-9 rounded-btn border border-sidebar-border px-3 text-xs font-medium text-sidebar-muted hover:bg-white/10 hover:text-white"
              >
                {t('nav.today')}
              </button>
              <button
                type="button"
                aria-label={t('nav.next')}
                onClick={goNext}
                className="flex h-9 w-9 items-center justify-center rounded-btn border border-sidebar-border text-sidebar-muted hover:bg-white/10 hover:text-white"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden>
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </button>
            </div>
            <span className="text-sm font-semibold capitalize text-white">{rangeLabel}</span>
            <div className="ml-auto">
              <Segmented<RangeMode>
                value={mode}
                onChange={changeMode}
                options={RANGE_MODES.map((m) => ({ value: m, label: t(`range.${m}`) }))}
              />
            </div>
          </>
        )}
      </div>
      {view !== 'sources' && (
        <div className="flex w-full flex-wrap items-center gap-2">
          {EVENT_RADAR_SIZES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSizes((prev) => ({ ...prev, [s]: !prev[s] }))}
              aria-pressed={sizes[s]}
              className={clsx(
                'inline-flex min-h-[34px] items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors duration-tap',
                sizes[s]
                  ? 'border-sidebar-border bg-white/[0.06] text-white'
                  : 'border-dashed border-sidebar-border/70 text-sidebar-muted/70',
              )}
            >
              <span className={clsx('h-2.5 w-2.5 rounded-[3px]', sizes[s] ? SIZE_STYLE[s].dot : 'bg-slate-600')} />
              {t(SIZE_KEY[s])}
              {SIZE_HINT[s] && <span className="text-sidebar-muted">{SIZE_HINT[s]}</span>}
              <span className="tabular-nums text-sidebar-muted">{sizeCounts[s]}</span>
            </button>
          ))}
          <span className="mx-1 hidden h-5 w-px bg-sidebar-border md:block" />
          {EVENT_RADAR_CITIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCities((prev) => ({ ...prev, [c]: !prev[c] }))}
              aria-pressed={cities[c]}
              className={clsx(
                'min-h-[34px] rounded-full border px-3 text-xs font-medium transition-colors duration-tap',
                cities[c]
                  ? 'border-sky-500/50 bg-sky-500/10 text-sky-100'
                  : 'border-dashed border-sidebar-border/70 text-sidebar-muted/70',
              )}
            >
              {t(CITY_KEY[c])}
            </button>
          ))}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as EventRadarCategory | 'ALL')}
              className={clsx(APP_DARK_INPUT, 'h-9 py-0')}
              aria-label={t('filter.category')}
            >
              <option value="ALL">{t('filter.allCategories')}</option>
              {EVENT_RADAR_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`category.${c}`)}
                </option>
              ))}
            </select>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('filter.search')}
              className={clsx(APP_DARK_INPUT, 'h-9 w-52')}
            />
          </div>
        </div>
      )}
    </>
  );

  let main: React.ReactNode;
  if (view === 'sources') {
    main = sourcesQuery.data ? (
      <SourceStatusList
        sources={sourcesQuery.data.sources}
        occupancy={sourcesQuery.data.occupancy}
        locale={locale}
        isAdmin={isAdmin}
        busy={toggleMutation.isPending}
        onToggle={(id, enabled) => toggleMutation.mutate({ id, enabled })}
        onCaptureOccupancy={() => captureMutation.mutate()}
        capturingOccupancy={captureMutation.isPending}
        ai={sourcesQuery.data.ai}
        onAnalyse={() => analyseMutation.mutate()}
        startingAi={analyseMutation.isPending}
      />
    ) : (
      <p className="p-6 text-sm text-sidebar-muted">{t('loading')}</p>
    );
  } else if (eventsQuery.isLoading && !eventsQuery.data) {
    main = <p className="p-6 text-sm text-sidebar-muted">{t('loading')}</p>;
  } else if (eventsQuery.error && !eventsQuery.data) {
    main = <p className="p-6 text-sm text-rose-300">{t('loadError')}</p>;
  } else if (view === 'timeline') {
    main = (
      <div className="p-3 md:p-4">
        <div className="overflow-hidden rounded-card border border-sidebar-border/60 bg-[#152030]">
          <EventTimeline
            events={visible}
            start={start}
            days={days}
            navSeq={win.seq}
            onPan={onPan}
            mode={mode}
            selectedId={selectedId}
            onSelect={selectEvent}
            selectedDay={selectedDay}
            onSelectDay={selectDay}
            occupancy={occupancyQuery.isError ? new Map() : occupancyMap}
            occupancyAt={occupancyQuery.data?.status.lastSuccessAt ?? null}
            locale={locale}
          />
        </div>
        {!lastScan && <p className="mt-3 text-sm text-sidebar-muted">{t('firstScanHint')}</p>}
      </div>
    );
  } else {
    main = <EventList events={inView} series={series} selectedId={selectedId} onSelect={selectEvent} locale={locale} />;
  }

  const closeDetail = () => {
    setSelectedId(null);
    setSelectedDay(null);
  };
  const detail = selected ? (
    <EventDetailPanel
      event={selected}
      locale={locale}
      onClose={closeDetail}
      series={series.get(selected.id)}
      onSelectEvent={selectEvent}
      occupancy={occupancyMap}
      onSelectDay={selectDay}
      aiStatus={sourcesQuery.data?.ai}
    />
  ) : selectedDay ? (
    <DayPanel dateKey={selectedDay} events={dayEvents} locale={locale} onClose={closeDetail} onSelectEvent={selectEvent} />
  ) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={t('title')}
        description={description}
        actions={
          <>
            {isAdmin && (
              <Button
                type="button"
                variant="secondary"
                className="border-sidebar-border bg-white/5 text-white shadow-none hover:bg-white/10"
                disabled={scanning || scanMutation.isPending}
                onClick={() => scanMutation.mutate()}
              >
                {scanning ? t('scanning') : t('scanNow')}
              </Button>
            )}
            <AppChromeTools onEnterMobile={onEnterMobile} />
          </>
        }
        toolbar={toolbar}
      />
      <AppPageBody className="flex overflow-hidden">
        <div className="sidebar-scroll min-h-0 min-w-0 flex-1 overflow-y-auto">{main}</div>
        {detail && view !== 'sources' && (
          <>
            <aside className="hidden w-[380px] shrink-0 border-l border-sidebar-border/60 bg-[#1A2332] lg:block">
              {detail}
            </aside>
            <div
              className="fixed inset-0 z-40 flex justify-end bg-black/50 lg:hidden"
              onClick={closeDetail}
              role="presentation"
            >
              <div
                className="h-full w-full max-w-md bg-[#1A2332] shadow-lift"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
              >
                {detail}
              </div>
            </div>
          </>
        )}
      </AppPageBody>
    </div>
  );
}
