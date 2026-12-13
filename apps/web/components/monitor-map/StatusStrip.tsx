'use client';

import clsx from 'clsx';
import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import type { MapItem, MapSummary } from './monitor-map-items';
import { KindIcon, panelStyle } from './monitor-map-ui';
import { SourceStatus, type SourceRow } from './SourceStatus';

type Props = {
  dark: boolean;
  summary: MapSummary;
  showEvents: boolean;
  sources: SourceRow[];
  onPickSafety: (top: MapItem | null) => void;
  onPickEvents: (top: MapItem | null) => void;
  onPickTransit: () => void;
  onPickTraffic: (top: MapItem | null) => void;
  onSearch: () => void;
  className?: string;
};

/**
 * One slim line on top of the map: search, what is going on right now, and whether every data
 * source is fresh. Segments shrink and cut their text rather than pushing others out of view.
 */
export function StatusStrip({
  dark,
  summary,
  showEvents,
  sources,
  onPickSafety,
  onPickEvents,
  onPickTransit,
  onPickTraffic,
  onSearch,
  className,
}: Props) {
  const t = useTranslations('monitorMap.status');
  const tm = useTranslations('monitorMap');
  const te = useTranslations('eventRadar');
  const s = panelStyle(dark);
  const { safety, eventsToday, aviation, transit, traffic } = summary;

  const transitProblems = [
    transit.delayed > 0 ? t('transitDelays', { count: transit.delayed }) : null,
    transit.cancelled > 0 ? t('transitCancelled', { count: transit.cancelled }) : null,
  ].filter(Boolean);
  const transitValue = !transit.available
    ? t('transitNoData')
    : transitProblems.length > 0
      ? transitProblems.join(' · ')
      : t('transitOk');

  // Road: incidents first; without any, slow traffic at a counter, then roadworks.
  const trafficValue = !traffic.available
    ? t('trafficNoData')
    : traffic.incidents > 0
      ? t('trafficCount', { count: traffic.incidents })
      : traffic.slow > 0
        ? t('trafficSlow', { count: traffic.slow })
        : t('trafficNone');
  const trafficTop = traffic.top?.roadSituation;
  const trafficDetail = traffic.top
    ? `${tm(`traffic.kind.${trafficTop!.kind}`)} ${traffic.top.title}`
    : traffic.slowTop
      ? traffic.slowTop.title
      : traffic.roadworks > 0
        ? t('trafficRoadworks', { count: traffic.roadworks })
        : undefined;

  const eventTop = eventsToday.top?.event;
  const eventValue = eventTop
    ? eventTop.expectedVisitors
      ? t('eventVisitors', { count: eventTop.expectedVisitors })
      : te(`size.${eventTop.size}`)
    : null;

  return (
    <div className={clsx(s.panel, 'flex h-9 items-stretch', className)}>
      <button
        type="button"
        onClick={onSearch}
        aria-label={tm('search.button')}
        className={clsx(
          'flex shrink-0 items-center gap-2 rounded-l-card border-r px-3 transition-colors duration-tap',
          s.divider,
          s.hover,
          s.focus,
        )}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
        <kbd
          className={clsx(
            'hidden rounded border px-1 font-mono text-[10px] leading-4 sm:inline',
            s.divider,
            s.muted,
          )}
        >
          /
        </kbd>
      </button>

      <div className="flex min-w-0 flex-1 items-stretch overflow-x-auto [scrollbar-width:none]">
        <Segment
          dark={dark}
          onClick={() => onPickSafety(safety.top)}
          label={t('safety')}
          icon={<KindIcon kind="police" small />}
          alert={safety.urgent}
          value={safety.count > 0 ? t('safetyCount', { count: safety.count }) : t('safetyNone')}
          detail={safety.top?.title}
        />
        {showEvents && (
          <Segment
            dark={dark}
            onClick={() => onPickEvents(eventsToday.top)}
            label={t('eventsToday')}
            icon={<KindIcon kind="event" small />}
            value={eventsToday.top ? eventsToday.top.title : t('eventsNone')}
            detail={
              eventsToday.top
                ? [eventValue, eventsToday.count > 1 ? t('eventsMore', { count: eventsToday.count - 1 }) : null]
                    .filter(Boolean)
                    .join(' · ')
                : undefined
            }
          />
        )}
        <Segment
          dark={dark}
          onClick={onPickTransit}
          label={t('transit')}
          icon={<KindIcon kind="transit" status={transit.status} small />}
          alert={transit.status === 'disrupted' || transit.topDisruption?.rank === 3}
          value={transitValue}
          detail={transit.disruptions > 0 ? t('transitDisruptions', { count: transit.disruptions }) : undefined}
        />
        {traffic.configured && (
          <Segment
            dark={dark}
            onClick={() => onPickTraffic(traffic.top ?? traffic.slowTop)}
            label={t('traffic')}
            icon={
              trafficTop ? (
                <KindIcon kind="roadSituation" traffic={trafficTop.kind} small />
              ) : (
                <KindIcon
                  kind="trafficCounter"
                  level={!traffic.available ? 'unknown' : traffic.slow > 0 ? 'slow' : 'free'}
                  small
                />
              )
            }
            alert={traffic.alert}
            value={trafficValue}
            detail={trafficDetail}
          />
        )}
        <Segment
          dark={dark}
          label={t('aviation')}
          icon={<KindIcon kind={aviation.helicopters > 0 ? 'helicopter' : 'aircraft'} small />}
          value={t('aviationValue', { planes: aviation.planes, helicopters: aviation.helicopters })}
        />
      </div>

      <SourceStatus dark={dark} rows={sources} className={clsx('shrink-0 border-l', s.divider)} />
    </div>
  );
}

function Segment({
  dark,
  label,
  icon,
  value,
  detail,
  alert,
  onClick,
}: {
  dark: boolean;
  label: string;
  icon: ReactNode;
  value: string;
  detail?: string | null;
  alert?: boolean;
  onClick?: () => void;
}) {
  const s = panelStyle(dark);
  const body = (
    <>
      <span className="relative shrink-0">
        {icon}
        {alert && (
          <span
            className={clsx(
              'absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-[#D46A6A] ring-2',
              dark ? 'ring-[#1A2332]' : 'ring-white',
            )}
          />
        )}
      </span>
      <span className="min-w-0 truncate text-[13px] font-medium">
        {value}
        {detail && <span className={clsx('font-normal', s.muted)}> · {detail}</span>}
      </span>
    </>
  );
  const classes = clsx(
    'flex min-w-[140px] flex-1 basis-0 items-center gap-2 border-r px-3 text-left last:border-r-0',
    s.divider,
  );
  // The icon says what the segment is; the name and the full text show on hover and for screen readers.
  const title = [label, value, detail].filter(Boolean).join(' · ');
  if (!onClick) {
    return (
      <div className={classes} title={title} aria-label={title}>
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={clsx(classes, s.hover, s.focus, 'transition-colors duration-tap')}
    >
      {body}
    </button>
  );
}
