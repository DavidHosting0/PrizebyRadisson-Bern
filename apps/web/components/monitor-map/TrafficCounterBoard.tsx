'use client';

import clsx from 'clsx';
import { useLocale, useTranslations } from 'next-intl';
import type { MonitorMapTrafficCounter, TrafficCounterDirection } from '@housekeeping/shared';
import { TRAFFIC_LEVEL_COLORS } from './map-icons';
import { panelStyle } from './monitor-map-ui';

/** Speed per direction of a motorway counting station, with the last half hour as a small curve. */
export function TrafficCounterBoard({ dark, counter }: { dark: boolean; counter: MonitorMapTrafficCounter }) {
  const s = panelStyle(dark);
  return (
    <div className="mt-3 space-y-2">
      {counter.directions.map((d) => (
        <Direction key={d.direction} dark={dark} d={d} className={clsx('rounded-btn border px-3 py-2', s.divider)} />
      ))}
    </div>
  );
}

function Direction({ dark, d, className }: { dark: boolean; d: TrafficCounterDirection; className?: string }) {
  const t = useTranslations('monitorMap.traffic');
  const locale = useLocale();
  const s = panelStyle(dark);
  const nf = new Intl.NumberFormat(locale);
  const color = TRAFFIC_LEVEL_COLORS[d.level];
  const details = [
    d.flowPerHour != null ? t('flow', { count: Math.round(d.flowPerHour / 10) * 10 }) : null,
    d.lorryShare != null && d.flowPerHour ? t('lorries', { pct: Math.round(d.lorryShare * 100) }) : null,
    d.lanes > 0 ? t('lanes', { count: d.lanes }) : null,
  ].filter(Boolean);
  const speeds = [
    d.carSpeedKmh != null ? `${t('car')} ${nf.format(Math.round(d.carSpeedKmh))}` : null,
    d.lorrySpeedKmh != null ? `${t('lorry')} ${nf.format(Math.round(d.lorrySpeedKmh))}` : null,
  ].filter(Boolean);
  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[13px] font-medium">
          {d.towards ? t('towards', { place: d.towards }) : t(`direction.${d.direction}`)}
        </p>
        <span className="flex shrink-0 items-center gap-1.5 text-[11.5px]">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
          {t(`level.${d.level}`)}
        </span>
      </div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="font-mono text-xl font-semibold tabular-nums leading-none">
          {d.speedKmh != null ? nf.format(Math.round(d.speedKmh)) : '–'}
        </span>
        <span className={clsx('text-xs', s.muted)}>km/h</span>
        {speeds.length > 0 && (
          <span className={clsx('ml-auto font-mono text-[11.5px] tabular-nums', s.muted)}>{speeds.join(' · ')}</span>
        )}
      </div>
      {details.length > 0 && <p className={clsx('mt-1 text-[11.5px]', s.muted)}>{details.join(' · ')}</p>}
      <Sparkline dark={dark} history={d.history} color={color} label={t('speedHistory')} />
    </div>
  );
}

const HISTORY_SECONDS = 30 * 60;

/** Speed over the last half hour; gaps where the map was closed stay empty. */
function Sparkline({
  dark,
  history,
  color,
  label,
}: {
  dark: boolean;
  history: TrafficCounterDirection['history'];
  color: string;
  label: string;
}) {
  const points = history.filter((h): h is [number, number, number | null] => h[1] != null);
  if (points.length < 2) return null;
  const width = 300;
  const height = 30;
  const end = points[points.length - 1][0];
  const start = end - HISTORY_SECONDS;
  const top = Math.max(120, ...points.map((p) => p[1]));
  const x = (sec: number) => ((sec - start) / HISTORY_SECONDS) * width;
  const y = (kmh: number) => height - 2 - (kmh / top) * (height - 4);
  // Counters come every two to three minutes; a new line only after a gap of more than five.
  const runs: string[] = [];
  let run: string[] = [];
  let last = -Infinity;
  for (const [sec, kmh] of points) {
    if (sec < start) continue;
    if (sec - last > 300 && run.length > 0) {
      runs.push(run.join(' '));
      run = [];
    }
    run.push(`${x(sec).toFixed(1)},${y(kmh).toFixed(1)}`);
    last = sec;
  }
  if (run.length > 0) runs.push(run.join(' '));
  return (
    <figure className="mt-1.5" aria-label={label} title={label}>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="block h-[30px] w-full">
        <line
          x1={0}
          x2={width}
          y1={y(80)}
          y2={y(80)}
          stroke={dark ? 'rgba(148,163,184,0.25)' : 'rgba(100,116,139,0.25)'}
          strokeDasharray="3 4"
          vectorEffect="non-scaling-stroke"
        />
        {runs.map((pts) =>
          pts.includes(' ') ? (
            <polyline
              key={pts}
              points={pts}
              fill="none"
              stroke={color}
              strokeWidth={1.8}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          ) : null,
        )}
      </svg>
    </figure>
  );
}
