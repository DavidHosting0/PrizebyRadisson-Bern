'use client';

import clsx from 'clsx';
import { useLocale, useTranslations } from 'next-intl';
import type { MapItem } from './monitor-map-items';
import { formatAgo, formatEventWhen, formatMoment, KindIcon, panelStyle } from './monitor-map-ui';

type Props = {
  dark: boolean;
  reports: MapItem[];
  events: MapItem[];
  /** Departures at the hotel (one row) followed by disruptions near Bern. */
  transit: MapItem[];
  helicopters: MapItem[];
  selectedId: string | null;
  onPick: (item: MapItem) => void;
  onClose?: () => void;
  now: number;
  className?: string;
};

const MAX_REPORTS = 40;

/** Everything visible on the map as one list, newest reports first, then events and helicopters. */
export function FeedPanel({
  dark,
  reports,
  events,
  transit,
  helicopters,
  selectedId,
  onPick,
  onClose,
  now,
  className,
}: Props) {
  const t = useTranslations('monitorMap');
  const s = panelStyle(dark);
  const total = reports.length + events.length + transit.length + helicopters.length;

  return (
    <aside
      className={clsx(
        'flex min-h-0 flex-col',
        dark ? 'bg-[#1A2332] text-slate-100' : 'bg-surface text-ink',
        className,
      )}
      aria-label={t('feed.title')}
    >
      <div className={clsx('flex items-center justify-between border-b px-4 py-3', s.divider)}>
        <p className="text-sm font-semibold">
          {t('feed.title')} <span className={clsx('font-normal', s.muted)}>· {total}</span>
        </p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className={clsx('rounded-md p-1 lg:hidden', s.muted, s.hover, s.focus)}
            aria-label={t('detail.close')}
          >
            <CloseGlyph />
          </button>
        )}
      </div>
      <div className={clsx('min-h-0 flex-1 overflow-y-auto', dark && 'sidebar-scroll')}>
        {total === 0 && <p className={clsx('px-4 py-6 text-sm', s.muted)}>{t('feed.empty')}</p>}
        <Section dark={dark} title={t('feed.reports')} items={reports.slice(0, MAX_REPORTS)}>
          {(item) => (
            <Row
              key={item.id}
              dark={dark}
              item={item}
              selected={item.id === selectedId}
              onPick={onPick}
              meta={<ReportMeta item={item} now={now} />}
            />
          )}
        </Section>
        <Section dark={dark} title={t('feed.events')} items={events}>
          {(item) => (
            <Row
              key={item.id}
              dark={dark}
              item={item}
              selected={item.id === selectedId}
              onPick={onPick}
              meta={<EventMeta item={item} now={now} />}
            />
          )}
        </Section>
        <Section dark={dark} title={t('feed.transit')} items={transit}>
          {(item) => (
            <Row
              key={item.id}
              dark={dark}
              item={item}
              selected={item.id === selectedId}
              onPick={onPick}
              meta={<TransitMeta item={item} now={now} />}
            />
          )}
        </Section>
        <Section dark={dark} title={t('feed.helicopters')} items={helicopters}>
          {(item) => (
            <Row
              key={item.id}
              dark={dark}
              item={item}
              selected={item.id === selectedId}
              onPick={onPick}
              meta={t('feed.live')}
            />
          )}
        </Section>
      </div>
    </aside>
  );
}

function Section({
  dark,
  title,
  items,
  children,
}: {
  dark: boolean;
  title: string;
  items: MapItem[];
  children: (item: MapItem) => React.ReactNode;
}) {
  const s = panelStyle(dark);
  if (items.length === 0) return null;
  return (
    <section>
      <p
        className={clsx(
          'sticky top-0 z-[1] px-4 pb-1.5 pt-3 text-[11px] font-medium uppercase tracking-wide',
          dark ? 'bg-[#1A2332]' : 'bg-surface',
          s.muted,
        )}
      >
        {title}
      </p>
      <ul>{items.map(children)}</ul>
    </section>
  );
}

function Row({
  dark,
  item,
  selected,
  onPick,
  meta,
}: {
  dark: boolean;
  item: MapItem;
  selected: boolean;
  onPick: (item: MapItem) => void;
  meta: React.ReactNode;
}) {
  const t = useTranslations('monitorMap');
  const s = panelStyle(dark);
  const onMap = item.latitude != null;
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(item)}
        aria-current={selected || undefined}
        className={clsx(
          'flex w-full items-start gap-3 px-4 py-2.5 text-left transition-colors duration-tap',
          s.focus,
          selected ? s.active : s.hover,
        )}
      >
        <KindIcon kind={item.kind} status={item.status} className={clsx('mt-0.5', !onMap && 'opacity-50')} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm font-medium leading-snug">{item.title}</span>
          <span className={clsx('mt-0.5 block text-xs', s.muted)}>
            {meta}
            {!onMap && ` · ${t('feed.noPosition')}`}
          </span>
          {item.dangerTypes.length > 0 && (
            <span className="mt-1 flex flex-wrap gap-1">
              {item.dangerTypes.map((d) => (
                <span key={d} className={clsx('rounded-full px-1.5 py-px text-[10px] font-medium', s.chip)}>
                  {t(`dangerType.${d}` as 'dangerType.demo')}
                </span>
              ))}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

function ReportMeta({ item, now }: { item: MapItem; now: number }) {
  const t = useTranslations('monitorMap');
  const locale = useLocale();
  const parts = [t(`kind.${item.kind}`), item.time ? formatAgo(item.time, now, locale) : null, item.locationLabel];
  return <>{parts.filter(Boolean).join(' · ')}</>;
}

function EventMeta({ item, now }: { item: MapItem; now: number }) {
  const t = useTranslations('monitorMap');
  const te = useTranslations('eventRadar');
  const locale = useLocale();
  const e = item.event!;
  const parts = [
    formatEventWhen(e, now, locale, (date) => t('when.until', { date })),
    e.venue,
    te(`size.${e.size}`),
  ];
  return <>{parts.filter(Boolean).join(' · ')}</>;
}

function TransitMeta({ item, now }: { item: MapItem; now: number }) {
  const t = useTranslations('monitorMap');
  const locale = useLocale();
  if (item.kind === 'transit') {
    const stops = item.stops ?? [];
    const delayed = stops.reduce((n, st) => n + st.delayedCount, 0);
    const cancelled = stops.reduce((n, st) => n + st.cancelledCount, 0);
    const parts = [
      delayed > 0 ? t('status.transitDelays', { count: delayed }) : null,
      cancelled > 0 ? t('status.transitCancelled', { count: cancelled }) : null,
    ].filter(Boolean);
    return <>{parts.length > 0 ? parts.join(' · ') : stops.length > 0 ? t('status.transitOk') : t('status.transitNoData')}</>;
  }
  const d = item.disruption;
  const parts = [
    d?.startsAt ? t('feed.since', { time: formatMoment(d.startsAt, now, locale, true) }) : null,
    d && d.lines.length > 0 ? d.lines.slice(0, 3).join(', ') : null,
    item.locationLabel,
  ];
  return <>{parts.filter(Boolean).join(' · ')}</>;
}

export function CloseGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
