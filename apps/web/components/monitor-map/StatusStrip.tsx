'use client';

import clsx from 'clsx';
import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import type { MapItem, MapSummary } from './monitor-map-items';
import { KindIcon, panelStyle } from './monitor-map-ui';

type Props = {
  dark: boolean;
  summary: MapSummary;
  showEvents: boolean;
  onPickSafety: (top: MapItem | null) => void;
  onPickEvents: (top: MapItem | null) => void;
  className?: string;
};

/** One quiet row on top of the map: what is going on right now, at a glance. */
export function StatusStrip({ dark, summary, showEvents, onPickSafety, onPickEvents, className }: Props) {
  const t = useTranslations('monitorMap.status');
  const te = useTranslations('eventRadar');
  const { safety, eventsToday, aviation } = summary;

  const eventTop = eventsToday.top?.event;
  const eventValue = eventTop
    ? eventTop.expectedVisitors
      ? t('eventVisitors', { count: eventTop.expectedVisitors })
      : te(`size.${eventTop.size}`)
    : null;

  return (
    <div className={clsx('flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]', className)}>
      <Tile
        dark={dark}
        onClick={() => onPickSafety(safety.top)}
        label={t('safety')}
        icon={<KindIcon kind="police" className="h-5 w-5" />}
        alert={safety.urgent}
        value={safety.count > 0 ? t('safetyCount', { count: safety.count }) : t('safetyNone')}
        detail={safety.top?.title}
      />
      {showEvents && (
        <Tile
          dark={dark}
          onClick={() => onPickEvents(eventsToday.top)}
          label={t('eventsToday')}
          icon={<KindIcon kind="event" className="h-5 w-5" />}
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
      <Tile
        dark={dark}
        label={t('aviation')}
        icon={<KindIcon kind={aviation.helicopters > 0 ? 'helicopter' : 'aircraft'} className="h-5 w-5" />}
        value={t('aviationValue', { planes: aviation.planes, helicopters: aviation.helicopters })}
      />
    </div>
  );
}

function Tile({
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
      <span className="relative mt-0.5">
        {icon}
        {alert && (
          <span
            className={clsx(
              'absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#D46A6A] ring-2',
              dark ? 'ring-[#1A2332]' : 'ring-white',
            )}
          />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={clsx('block text-[11px] font-medium uppercase tracking-wide', s.muted)}>{label}</span>
        <span className="block truncate text-sm font-medium">{value}</span>
        {detail && <span className={clsx('block truncate text-xs', s.muted)}>{detail}</span>}
      </span>
    </>
  );
  const classes = clsx(s.panel, 'flex w-[220px] shrink-0 items-start gap-2.5 px-3 py-2 text-left sm:w-[240px]');
  if (!onClick) return <div className={classes}>{body}</div>;
  return (
    <button type="button" onClick={onClick} className={clsx(classes, s.hover, s.focus, 'transition-colors duration-tap')}>
      {body}
    </button>
  );
}
