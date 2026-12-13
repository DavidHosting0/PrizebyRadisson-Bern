'use client';

import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  TRANSIT_DELAY_MINUTES,
  TRANSIT_MAJOR_DELAY_MINUTES,
  type TransitDeparture,
  type TransitMode,
  type TransitOccupancy,
  type TransitStop,
} from '@housekeeping/shared';
import { TRANSIT_STATUS_COLORS } from './map-icons';
import { formatClock, panelStyle } from './monitor-map-ui';

const MODES: TransitMode[] = ['train', 'tram', 'bus'];
const ROWS_PER_STOP = 10;

type Props = {
  dark: boolean;
  stops: TransitStop[];
  fetchedAt: string | null;
  now: number;
};

/** Departure board for the stops at the hotel; tabs only when there is more than one kind of transport. */
export function TransitBoard({ dark, stops, fetchedAt, now }: Props) {
  const t = useTranslations('monitorMap.transit');
  const locale = useLocale();
  const s = panelStyle(dark);

  const modes = MODES.filter((m) => stops.some((st) => st.mode === m));
  const [mode, setMode] = useState<TransitMode>(modes[0] ?? 'train');
  const active = modes.includes(mode) ? mode : (modes[0] ?? 'train');
  const shown = stops.filter((st) => st.mode === active);

  return (
    <div className="mt-3">
      {modes.length > 1 && (
        <div role="tablist" className={clsx('flex rounded-btn p-0.5', dark ? 'bg-black/20' : 'bg-surface-muted')}>
          {modes.map((m) => {
            const selected = m === active;
            const worst = stops
              .filter((st) => st.mode === m)
              .reduce<'ok' | 'delays' | 'disrupted'>(
                (w, st) => (st.status === 'disrupted' ? 'disrupted' : st.status === 'delays' && w === 'ok' ? 'delays' : w),
                'ok',
              );
            return (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setMode(m)}
                className={clsx(
                  'flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[8px] px-2 py-1 text-xs font-medium transition-colors duration-tap',
                  s.focus,
                  selected
                    ? dark
                      ? 'bg-white/[0.12] text-white'
                      : 'bg-white text-ink shadow-card'
                    : clsx(s.muted, dark ? 'hover:text-white' : 'hover:text-ink'),
                )}
              >
                {t(`tabs.${m}`)}
                {worst !== 'ok' && (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: TRANSIT_STATUS_COLORS[worst] }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      <div
        className={clsx('-mx-1 max-h-[42vh] overflow-y-auto px-1', modes.length > 1 && 'mt-2', dark && 'sidebar-scroll')}
      >
        {shown.map((stop) => (
          <StopBoard key={stop.id} dark={dark} stop={stop} now={now} />
        ))}
      </div>

      {fetchedAt && (
        <p className={clsx('mt-2 text-[11px]', s.muted)}>
          {t('source', { time: formatClock(fetchedAt, locale) })}
        </p>
      )}
    </div>
  );
}

/** "75 m" or "1,5 km", in the format of the language. */
function formatDistance(metres: number, locale: string): string {
  return metres < 1000
    ? new Intl.NumberFormat(locale, { style: 'unit', unit: 'meter' }).format(Math.round(metres / 10) * 10)
    : new Intl.NumberFormat(locale, { style: 'unit', unit: 'kilometer', maximumFractionDigits: 1 }).format(metres / 1000);
}

function StopBoard({ dark, stop, now }: { dark: boolean; stop: TransitStop; now: number }) {
  const t = useTranslations('monitorMap.transit');
  const locale = useLocale();
  const s = panelStyle(dark);
  const upcoming = useMemo(
    () =>
      stop.departures
        .filter((d) => new Date(d.expectedAt ?? d.scheduledAt).getTime() >= now - 60_000)
        .slice(0, ROWS_PER_STOP),
    [stop.departures, now],
  );

  return (
    <section className="py-1">
      <p className={clsx('flex items-baseline justify-between pb-1 pt-1.5 text-xs font-medium', s.muted)}>
        <span>{stop.name}</span>
        <span className="tabular-nums">{formatDistance(stop.distanceMeters, locale)}</span>
      </p>
      {upcoming.length === 0 ? (
        <p className={clsx('py-2 text-sm', s.muted)}>{stop.error ? t('stopError') : t('noDepartures')}</p>
      ) : (
        <ul className={clsx('divide-y', dark ? 'divide-white/[0.06]' : 'divide-border/70')}>
          {upcoming.map((d) => (
            <DepartureRow key={d.id} dark={dark} departure={d} mode={stop.mode} locale={locale} />
          ))}
        </ul>
      )}
    </section>
  );
}

function DepartureRow({
  dark,
  departure: d,
  mode,
  locale,
}: {
  dark: boolean;
  departure: TransitDeparture;
  mode: TransitMode;
  locale: string;
}) {
  const t = useTranslations('monitorMap.transit');
  const s = panelStyle(dark);
  const delay = d.delayMinutes ?? 0;
  const delayClass =
    delay >= TRANSIT_MAJOR_DELAY_MINUTES
      ? dark
        ? 'text-[#F09A9A]'
        : 'text-danger'
      : delay >= TRANSIT_DELAY_MINUTES
        ? dark
          ? 'text-[#E8BC7C]'
          : 'text-[#B7791F]'
        : s.muted;

  return (
    <li className="flex items-center gap-2.5 py-1.5 text-sm">
      <span className={clsx('w-11 shrink-0 tabular-nums', d.cancelled && 'line-through opacity-60')}>
        {formatClock(d.scheduledAt, locale)}
      </span>
      <span
        className={clsx(
          'min-w-[2.6rem] shrink-0 rounded-[6px] px-1.5 py-px text-center text-xs font-semibold',
          dark ? 'bg-white/[0.08] text-slate-100' : 'bg-surface-muted text-ink',
        )}
      >
        {d.line}
      </span>
      <span className={clsx('min-w-0 flex-1 truncate', d.cancelled && 'line-through opacity-60')}>{d.destination}</span>
      {d.cancelled ? (
        <span className={clsx('shrink-0 text-xs font-medium', dark ? 'text-[#F09A9A]' : 'text-danger')}>
          {t('cancelled')}
        </span>
      ) : (
        <>
          {delay > 0 && <span className={clsx('shrink-0 text-xs font-semibold tabular-nums', delayClass)}>+{delay}&prime;</span>}
          {d.occupancy && <OccupancyMeter level={d.occupancy} label={t(`occupancy.${d.occupancy}`)} />}
          {mode === 'train' && d.platform && (
            <span className={clsx('w-12 shrink-0 text-right text-xs tabular-nums', s.muted)}>
              {t('platform', { platform: d.platform })}
            </span>
          )}
        </>
      )}
    </li>
  );
}

const OCCUPANCY_COLOR: Record<TransitOccupancy, string> = {
  1: TRANSIT_STATUS_COLORS.ok,
  2: TRANSIT_STATUS_COLORS.delays,
  3: TRANSIT_STATUS_COLORS.disrupted,
};

/** Three small bars, filled up to the expected occupancy (2nd class). */
function OccupancyMeter({ level, label }: { level: TransitOccupancy; label: string }) {
  return (
    <span className="flex h-3 shrink-0 items-end gap-[2px]" role="img" aria-label={label} title={label}>
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className="w-[3px] rounded-[1px]"
          style={{
            height: `${4 + i * 2.5}px`,
            backgroundColor: i <= level ? OCCUPANCY_COLOR[level] : 'currentColor',
            opacity: i <= level ? 1 : 0.2,
          }}
        />
      ))}
    </span>
  );
}
