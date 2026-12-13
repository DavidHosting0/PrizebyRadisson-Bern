'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import {
  AI_MODELS,
  type EventRadarAiDto,
  type EventRadarAiImpact,
  type EventRadarAiStatusDto,
  type EventRadarEventDto,
  type OccupancyDayDto,
} from '@housekeeping/shared';
import {
  CategoryIcon,
  CITY_KEY,
  IconExternal,
  IconSparkles,
  occupancyColor,
  SIZE_KEY,
  SIZE_STYLE,
  STATUS_KEY,
} from './event-radar-style';
import { addDays, dayDiff, startOfDay, toDateKey } from './event-radar-dates';

export function formatEventRange(ev: EventRadarEventDto, locale: string): string {
  const start = new Date(ev.startsAt);
  const end = new Date(ev.endsAt);
  const day = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' });
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
  const days = dayDiff(start, end);
  if (ev.allDay) return days === 0 ? day.format(start) : `${day.format(start)} – ${day.format(end)}`;
  if (days === 0) return `${day.format(start)}, ${time.format(start)}`;
  return `${day.format(start)}, ${time.format(start)} – ${day.format(end)}`;
}

/** Badge colour for the AI's "meaning for the hotel". */
export const AI_IMPACT_STYLE: Record<EventRadarAiImpact, string> = {
  high: 'bg-rose-500/20 text-rose-200',
  medium: 'bg-amber-500/20 text-amber-200',
  low: 'bg-sky-500/15 text-sky-200',
  none: 'bg-white/10 text-slate-300',
};

/** "ca. 3 000–5 000" (or one number when the range is a single value). */
export function formatAiVisitors(ai: Pick<EventRadarAiDto, 'visitorsLow' | 'visitorsHigh'>, nf: Intl.NumberFormat): string {
  return ai.visitorsLow === ai.visitorsHigh
    ? `ca. ${nf.format(ai.visitorsLow)}`
    : `ca. ${nf.format(ai.visitorsLow)}–${nf.format(ai.visitorsHigh)}`;
}

function modelLabel(id: string): string {
  return Object.values(AI_MODELS).find((m) => m.id === id)?.label ?? id;
}

function AiCard({
  event,
  status,
  locale,
}: {
  event: EventRadarEventDto;
  status?: EventRadarAiStatusDto;
  locale: string;
}) {
  const t = useTranslations('eventRadar');
  const ai = event.ai;
  if (!ai) {
    return (
      <div className="flex gap-3 rounded-card border border-dashed border-sidebar-border p-3 text-sm text-sidebar-muted">
        <IconSparkles className="mt-0.5 h-5 w-5 shrink-0 text-violet-300" />
        <p>
          {status && !status.configured
            ? t('ai.notConfigured')
            : t('ai.none', { days: status?.horizonDays ?? 180 })}
        </p>
      </div>
    );
  }
  const nf = new Intl.NumberFormat(locale);
  const dateFmt = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  return (
    <div className="rounded-card border border-violet-400/30 bg-violet-500/[0.07] p-3">
      <div className="flex items-center gap-2">
        <IconSparkles className="h-4 w-4 shrink-0 text-violet-300" />
        <p className="text-[11px] font-semibold uppercase tracking-wide text-violet-200">{t('ai.title')}</p>
        <span className="ml-auto truncate text-[11px] text-sidebar-muted">{modelLabel(ai.model)}</span>
      </div>
      <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-3">
        <Fact label={t('ai.visitors')}>{formatAiVisitors(ai, nf)}</Fact>
        <Fact label={t('ai.hotelImpact')}>
          <span className={clsx('inline-block rounded-full px-2 py-0.5 text-xs font-semibold', AI_IMPACT_STYLE[ai.hotelImpact])}>
            {t(`ai.impact.${ai.hotelImpact}`)}
          </span>
        </Fact>
        <Fact label={t('ai.audience')}>{t(`ai.audienceValue.${ai.audience}`)}</Fact>
        <Fact label={t('ai.confidence')}>{t(`ai.confidenceValue.${ai.confidence}`)}</Fact>
      </dl>
      {ai.reason && <p className="mt-2.5 text-sm leading-relaxed text-slate-200">{ai.reason}</p>}
      <p className="mt-2 text-[11px] leading-snug text-sidebar-muted">
        {ai.usedForSize ? t('ai.usedForSize') : t('ai.notUsedForSize')} ·{' '}
        {t('ai.estimatedAt', { date: dateFmt.format(new Date(ai.analysedAt)) })}
      </p>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wide text-sidebar-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-100">{children}</dd>
    </div>
  );
}

export function EventDetailPanel({
  event,
  locale,
  onClose,
  series,
  onSelectEvent,
  occupancy,
  onSelectDay,
  aiStatus,
}: {
  event: EventRadarEventDto;
  locale: string;
  onClose: () => void;
  /** All dates of the series this event belongs to (by start), if any. */
  series?: EventRadarEventDto[];
  onSelectEvent?: (id: string) => void;
  occupancy?: Map<string, OccupancyDayDto> | null;
  onSelectDay?: (dateKey: string) => void;
  /** AI assessment status (key stored or not), for the hint when an event has no estimate. */
  aiStatus?: EventRadarAiStatusDto;
}) {
  const t = useTranslations('eventRadar');
  const [expanded, setExpanded] = useState(false);
  const style = SIZE_STYLE[event.size];
  const nf = new Intl.NumberFormat(locale);
  const dateFmt = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const nights = Math.max(1, dayDiff(new Date(event.startsAt), new Date(event.endsAt)) + 1);
  const timeFmt = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
  // A game or show on one evening: the clock times say more than "1 day".
  const duration =
    !event.allDay && new Date(event.endsAt).getTime() - new Date(event.startsAt).getTime() < 86_400_000
      ? `${timeFmt.format(new Date(event.startsAt))} – ${timeFmt.format(new Date(event.endsAt))}`
      : t('detail.daysValue', { count: nights });
  const place = [event.venue, event.city !== 'CH' ? t(CITY_KEY[event.city]) : null].filter(Boolean).join(' · ');
  const seriesFmt = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'numeric' });
  // Occupancy of the event's nights (at most two weeks), where EMMA readings exist.
  const occDays = (() => {
    if (!occupancy || occupancy.size === 0) return [];
    const first = startOfDay(new Date(event.startsAt));
    const n = Math.min(14, dayDiff(first, new Date(event.endsAt)) + 1);
    return Array.from({ length: n }, (_, i) => addDays(first, i))
      .map((d) => ({ d, occ: occupancy.get(toDateKey(d)) }))
      .filter((x): x is { d: Date; occ: OccupancyDayDto } => !!x.occ);
  })();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-start gap-3 border-b border-sidebar-border/60 p-4">
        <span className={clsx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', style.solid, style.text)}>
          <CategoryIcon category={event.category} className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className={clsx('text-base font-semibold leading-snug text-white', event.status === 'CANCELLED' && 'line-through')}>
            {event.title}
          </h2>
          {place && <p className="mt-0.5 text-sm text-sidebar-muted">{place}</p>}
          <p className="mt-0.5 text-sm text-slate-200">{formatEventRange(event, locale)}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('detail.close')}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn text-sidebar-muted hover:bg-white/10 hover:text-white"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <div className="sidebar-scroll min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div className="flex flex-wrap gap-2">
          <span className={clsx('rounded-full px-2.5 py-1 text-xs font-semibold', style.badge)}>{t(SIZE_KEY[event.size])}</span>
          <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-slate-200">
            {t(`category.${event.category}`)}
          </span>
          <span
            className={clsx(
              'rounded-full px-2.5 py-1 text-xs font-medium',
              event.status === 'CANCELLED'
                ? 'bg-rose-500/20 text-rose-200'
                : event.status === 'SOLD_OUT'
                  ? 'bg-amber-500/20 text-amber-200'
                  : event.status === 'TENTATIVE'
                    ? 'bg-sky-500/15 text-sky-200'
                    : 'bg-emerald-500/15 text-emerald-200',
            )}
          >
            {t(STATUS_KEY[event.status])}
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Fact label={t('detail.visitors')}>
            {event.expectedVisitors != null
              ? t('detail.visitorsValue', { count: nf.format(event.expectedVisitors) })
              : event.ai
                ? `${formatAiVisitors(event.ai, nf)} (${t('ai.short')})`
                : event.venueCapacity != null
                  ? t('detail.capacityValue', { count: nf.format(event.venueCapacity) })
                  : t('detail.unknown')}
          </Fact>
          <Fact label={t('detail.distance')}>
            {event.distanceKm != null ? t('detail.km', { km: nf.format(event.distanceKm) }) : t('detail.unknown')}
          </Fact>
          <Fact label={t('detail.days')}>{duration}</Fact>
          <Fact label={t('detail.region')}>{t(CITY_KEY[event.city])}</Fact>
          <Fact label={t('detail.firstSeen')}>{dateFmt.format(new Date(event.firstSeenAt))}</Fact>
          <Fact label={t('detail.lastSeen')}>{dateFmt.format(new Date(event.lastSeenAt))}</Fact>
        </dl>

        {event.size !== 'INFO' && <AiCard event={event} status={aiStatus} locale={locale} />}

        {series && series.length > 1 && (
          <div>
            <p className="text-[11px] uppercase tracking-wide text-sidebar-muted">
              {t('detail.series', { count: series.length })}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {series.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onSelectEvent?.(ev.id)}
                  className={clsx(
                    'rounded-full border px-2.5 py-1 text-xs capitalize tabular-nums transition-colors duration-tap',
                    ev.id === event.id
                      ? 'border-white/70 bg-white/15 text-white'
                      : 'border-sidebar-border text-slate-300 hover:bg-white/10',
                  )}
                >
                  {seriesFmt.format(new Date(ev.startsAt))}
                </button>
              ))}
            </div>
          </div>
        )}

        {occDays.length > 0 && (
          <div>
            <p className="text-[11px] uppercase tracking-wide text-sidebar-muted">{t('detail.occupancy')}</p>
            <ul className="mt-1.5 space-y-1">
              {occDays.map(({ d, occ }) => {
                const c = occupancyColor(occ.occupancyPercent);
                return (
                  <li key={occ.date}>
                    <button
                      type="button"
                      onClick={() => onSelectDay?.(occ.date)}
                      className="grid w-full grid-cols-[5.5rem_1fr_auto_auto] items-center gap-2.5 rounded-lg px-2 py-1 text-left text-xs hover:bg-white/[0.06]"
                    >
                      <span className="capitalize text-slate-300">{seriesFmt.format(d)}</span>
                      <span className="h-1.5 overflow-hidden rounded-full bg-white/10">
                        <span
                          className="block h-full rounded-full"
                          style={{ width: `${Math.min(100, occ.occupancyPercent)}%`, backgroundColor: c.bar }}
                        />
                      </span>
                      <span className="w-10 text-right font-semibold tabular-nums text-slate-100">{occ.occupancyPercent}%</span>
                      <span
                        className={clsx(
                          'w-14 text-right tabular-nums',
                          !occ.pickup24h ? 'text-sidebar-muted' : occ.pickup24h > 0 ? 'text-emerald-300' : 'text-rose-300',
                        )}
                        title={t('day.pickup24h')}
                      >
                        {occ.pickup24h ? (occ.pickup24h > 0 ? `+${occ.pickup24h}` : `−${Math.abs(occ.pickup24h)}`) : '±0'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-1 text-[11px] text-sidebar-muted">{t('detail.occupancyHint')}</p>
          </div>
        )}

        <div>
          <p className="text-[11px] uppercase tracking-wide text-sidebar-muted">{t('detail.sources')}</p>
          <ul className="mt-1.5 space-y-1">
            {event.sources.map((s) => (
              <li key={s.id} className="text-sm">
                {s.url ? (
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1.5 text-sky-300 hover:text-sky-200 hover:underline"
                  >
                    {s.name}
                    <IconExternal className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <span className="text-slate-200">{s.name}</span>
                )}
              </li>
            ))}
          </ul>
        </div>

        {event.description && (
          <div>
            <p className="text-[11px] uppercase tracking-wide text-sidebar-muted">{t('detail.description')}</p>
            <p className={clsx('mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-200', !expanded && 'line-clamp-5')}>
              {event.description}
            </p>
            {event.description.length > 280 && (
              <button
                type="button"
                className="mt-1 text-xs font-medium text-sky-300 hover:text-sky-200"
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded ? t('detail.less') : t('detail.more')}
              </button>
            )}
          </div>
        )}

      </div>

      {event.url && (
        <div className="border-t border-sidebar-border/60 p-4">
          <a
            href={event.url}
            target="_blank"
            rel="noreferrer noopener"
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-btn bg-action px-4 text-sm font-semibold text-white hover:brightness-110"
          >
            {t('detail.openSource')}
            <IconExternal className="h-4 w-4" />
          </a>
        </div>
      )}
    </div>
  );
}
