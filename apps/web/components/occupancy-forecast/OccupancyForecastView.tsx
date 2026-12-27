'use client';

import { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useLocale, useTranslations } from 'next-intl';
import { hotelTodayIso, intlLocale, isSupportedLocale, type OccupancyStatusDto } from '@housekeeping/shared';
import { useOccupancyForecast, useRefreshOccupancyForecast } from '@/lib/hooks/useOccupancyForecast';
import {
  addDays,
  clampKey,
  dateOfKey,
  dayKeys,
  FORECAST_RANGES,
  forecastBounds,
  isDateKey,
  summarize,
  type ForecastRange,
} from '@/lib/occupancy-forecast';
import { AppPageBody, AppPageChrome, APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { useMinuteClock } from '@/components/nav/AreaSidebar';
import { useToast } from '@/components/toast/ToastProvider';
import { Button } from '@/components/ui/Button';
import { DateInput } from '@/components/ui/DateInput';
import { DayDetail } from './DayDetail';
import { ForecastTable } from './ForecastTable';

const HOTEL_TZ = 'Europe/Zurich';
/** The server reads EMMA every hour; older than this means reads are failing. */
const STALE_AFTER_MS = 3 * 3_600_000;
/** Before the first answer the horizon is not known yet; the server's default. */
const DEFAULT_HORIZON_DAYS = 60;

const NAV_BUTTON =
  'flex h-9 items-center justify-center rounded-btn border border-sidebar-border text-sidebar-muted transition-colors hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-35';

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden>
      <path d={dir === 'left' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} />
    </svg>
  );
}

/** One headline of the period; a click opens that day. */
function PeakTile({ label, value, day, onClick }: { label: string; value: string; day?: string; onClick?: () => void }) {
  const body = (
    <>
      <span className="block text-xs text-sidebar-muted">{label}</span>
      <span className="mt-1 flex flex-wrap items-baseline gap-x-2 [@container(min-width:980px)_and_(max-width:1279.98px)]:flex-col">
        <span className="text-xl font-semibold leading-tight text-white">{value}</span>
        {day && <span className="text-sm text-slate-300">{day}</span>}
      </span>
    </>
  );
  const box = clsx(APP_DARK_CARD, 'flex flex-col px-4 py-3 text-left');
  return onClick ? (
    <button type="button" onClick={onClick} className={clsx(box, 'transition-colors hover:bg-sidebar-hover')}>
      {body}
    </button>
  ) : (
    <div className={box}>{body}</div>
  );
}

export function OccupancyForecastView({ onEnterMobile }: { onEnterMobile?: () => void }) {
  const t = useTranslations('occupancyForecast');
  const tCommon = useTranslations('common');
  const rawLocale = useLocale();
  const locale = isSupportedLocale(rawLocale) ? intlLocale(rawLocale) : 'de-CH';
  const toast = useToast();
  const now = useMinuteClock();
  const today = hotelTodayIso();
  const detailRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const [range, setRange] = useState<ForecastRange>(14);
  // null follows today, so a page left open overnight moves on by itself.
  const [anchor, setAnchor] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const start = anchor ?? today;
  const end = addDays(start, range - 1);
  const query = useOccupancyForecast(start, end);
  const refresh = useRefreshOccupancyForecast();
  const status: OccupancyStatusDto | undefined = query.data?.status;
  const bounds = forecastBounds(today, status?.horizonDays ?? DEFAULT_HORIZON_DAYS);

  const inPeriod = (key: string) => key >= start && key <= end;
  const selected = picked && inPeriod(picked) ? picked : inPeriod(today) ? today : start;

  const goTo = (key: string) => {
    const next = clampKey(key, bounds);
    setAnchor(next === today ? null : next);
    listRef.current?.scrollTo({ top: 0 });
  };
  const jumpTo = (value: string) => {
    // The date field reports half-typed years too; only real days of the forecast count.
    if (!isDateKey(value) || value < bounds.min || value > bounds.max) return;
    goTo(value);
    setPicked(value);
  };
  const select = (key: string) => {
    setPicked(key);
    // On smaller screens the day card sits above the table.
    detailRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const keys = useMemo(() => dayKeys(start, range), [start, range]);
  // While another period loads, the previous answer is still there: only take days of this one.
  const visible = useMemo(
    () => (query.data?.days ?? []).filter((d) => d.date >= start && d.date <= end),
    [query.data, start, end],
  );
  const days = useMemo(() => new Map(visible.map((d) => [d.date, d])), [visible]);
  const summary = useMemo(() => summarize(visible), [visible]);

  const shortDay = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const day = (key: string) => shortDay.format(dateOfKey(key));
  const rangeLabel = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).formatRange(dateOfKey(start), dateOfKey(end));

  const readAt = status?.lastSuccessAt ? new Date(status.lastSuccessAt) : null;
  const readToday = readAt ? hotelTodayIso() === new Intl.DateTimeFormat('en-CA', { timeZone: HOTEL_TZ }).format(readAt) : false;
  const readLabel = readAt
    ? new Intl.DateTimeFormat(locale, {
        ...(readToday ? {} : { day: 'numeric', month: 'short' }),
        hour: '2-digit',
        minute: '2-digit',
        timeZone: HOTEL_TZ,
      }).format(readAt)
    : null;
  const stale = readAt ? now.getTime() - readAt.getTime() > STALE_AFTER_MS : false;
  const reading = status?.running ?? false;
  const failed = status?.lastRun?.status === 'failed' && !reading;

  const onRefresh = () =>
    refresh.mutate(undefined, {
      onSuccess: (r) => {
        if (!r.started && !r.running) toast.push(t('refreshTooSoon'));
      },
      onError: () => toast.push(t('refreshError'), 'warning'),
    });

  const asOf = readLabel && (
    <span className="hidden items-center gap-1.5 whitespace-nowrap text-xs text-sidebar-muted sm:inline-flex" title={t('asOfHint')}>
      <span className={clsx('h-2 w-2 rounded-full', stale || failed ? 'bg-amber-400' : 'bg-emerald-400')} aria-hidden />
      {t('asOf', { time: readLabel })}
    </span>
  );

  const toolbar = (
    <div className="flex w-full flex-wrap items-center gap-3">
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={t('prev')}
          disabled={start <= bounds.min}
          onClick={() => goTo(addDays(start, -range))}
          className={clsx(NAV_BUTTON, 'w-9')}
        >
          <Chevron dir="left" />
        </button>
        <button
          type="button"
          onClick={() => {
            goTo(today);
            setPicked(null);
          }}
          className={clsx(NAV_BUTTON, 'px-3 text-xs font-medium')}
        >
          {t('today')}
        </button>
        <button
          type="button"
          aria-label={t('next')}
          disabled={end >= bounds.max}
          onClick={() => goTo(addDays(start, range))}
          className={clsx(NAV_BUTTON, 'w-9')}
        >
          <Chevron dir="right" />
        </button>
      </div>
      <span className="text-sm font-semibold text-white">{rangeLabel}</span>
      <div className="ml-auto flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-sidebar-muted">
          <span className="whitespace-nowrap">{t('jumpTo')}</span>
          <span className="w-40">
            {/* Remounted when the day changes elsewhere, so typing a date is never interrupted. */}
            <DateInput
              key={selected}
              size="sm"
              defaultValue={selected}
              min={bounds.min}
              max={bounds.max}
              onChange={(e) => jumpTo(e.target.value)}
            />
          </span>
        </label>
        <div className="inline-flex rounded-btn border border-sidebar-border bg-sidebar p-0.5" role="group" aria-label={t('range')}>
          {FORECAST_RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              onClick={() => setRange(r)}
              className={clsx(
                'min-h-[34px] rounded-[8px] px-3 text-xs font-medium transition-colors duration-tap',
                range === r ? 'bg-white/[0.12] text-white' : 'text-sidebar-muted hover:text-white',
              )}
            >
              {t('days', { count: r })}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    // Laid out by the room beside the sidebar, which can be folded, not by the window: from 980 px
    // the day card stands next to the table, each side scrolling on its own.
    <div className="flex min-h-0 min-w-0 flex-1 flex-col [container-type:inline-size]">
      <AppPageChrome
        title={t('title')}
        status={asOf}
        description={t('description')}
        toolbar={toolbar}
        actions={
          <>
            <Button
              type="button"
              variant="action"
              className="!min-h-[40px] whitespace-nowrap !py-2 text-xs"
              disabled={reading || refresh.isPending}
              onClick={onRefresh}
            >
              {reading ? t('reading') : t('refresh')}
            </Button>
            <AppChromeTools onEnterMobile={onEnterMobile} mobileLabel={tCommon('mobileView')} />
          </>
        }
      />
      <AppPageBody className="[@container(min-width:980px)]:flex [@container(min-width:980px)]:overflow-hidden">
        <div className="flex flex-col gap-4 p-4 md:p-5 [@container(min-width:980px)]:min-h-0 [@container(min-width:980px)]:min-w-0 [@container(min-width:980px)]:flex-1 [@container(min-width:980px)]:flex-row">
          <div
            ref={detailRef}
            className="sidebar-scroll scroll-mt-4 [@container(min-width:980px)]:order-2 [@container(min-width:980px)_and_(max-width:1279.98px)]:w-[310px] [@container(min-width:980px)]:shrink-0 [@container(min-width:980px)]:overflow-y-auto [@container(min-width:1280px)]:w-[380px]"
          >
            {query.data && <DayDetail dateKey={selected} day={days.get(selected)} today={today} locale={locale} />}
          </div>

          <div ref={listRef} className="sidebar-scroll min-w-0 space-y-4 [@container(min-width:980px)]:flex-1 [@container(min-width:980px)]:overflow-y-auto">
            {(stale || failed) && readLabel && (
              <p className="rounded-card border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100" role="status">
                {t('staleNotice', { time: readLabel })}
              </p>
            )}
            {query.isError && !query.data ? (
              <div className={clsx(APP_DARK_CARD, 'p-6 text-sm text-slate-300')}>
                <p>{t('loadError')}</p>
                <button type="button" onClick={() => void query.refetch()} className="mt-3 font-medium text-sky-300 hover:text-sky-200">
                  {t('retry')}
                </button>
              </div>
            ) : !query.data ? (
              <p className={clsx(APP_DARK_CARD, 'p-6 text-sm text-sidebar-muted')}>{t('loading')}</p>
            ) : !readAt && visible.length === 0 ? (
              <p className={clsx(APP_DARK_CARD, 'p-6 text-sm text-slate-300')}>{failed ? t('neverReadFailed') : t('neverRead')}</p>
            ) : (
              <div className={clsx('space-y-4 transition-opacity', query.isPlaceholderData && 'opacity-60')}>
                <div className="grid grid-cols-2 gap-3 [@container(min-width:720px)]:grid-cols-4">
                  <PeakTile label={t('peak.average')} value={`${summary.occupancyPercent} %`} />
                  {(
                    [
                      ['fullest', summary.fullest, ' %'],
                      ['arrivals', summary.mostArrivals, ''],
                      ['departures', summary.mostDepartures, ''],
                    ] as const
                  ).map(([id, peak, unit]) => (
                    <PeakTile
                      key={id}
                      label={t(`peak.${id}`)}
                      value={peak ? `${peak.value}${unit}` : '–'}
                      day={peak ? day(peak.date) : undefined}
                      onClick={peak ? () => select(peak.date) : undefined}
                    />
                  ))}
                </div>
                {/* clip, not hidden: the table head must still stick to the scrolling column. */}
                <div className={clsx(APP_DARK_CARD, 'overflow-clip [container-type:inline-size]')}>
                  <ForecastTable
                    keys={keys}
                    days={days}
                    summary={summary}
                    today={today}
                    selected={selected}
                    locale={locale}
                    onSelect={select}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </AppPageBody>
    </div>
  );
}
