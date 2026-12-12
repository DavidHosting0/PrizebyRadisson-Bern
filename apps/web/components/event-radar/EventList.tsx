'use client';

import { useMemo } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import type { EventRadarEventDto } from '@housekeeping/shared';
import { CategoryIcon, CITY_KEY, SIZE_KEY, SIZE_STYLE, STATUS_KEY } from './event-radar-style';
import { dayDiff } from './event-radar-dates';

type Row = { ev: EventRadarEventDto; series: EventRadarEventDto[] | null };

export function EventList({
  events,
  series,
  selectedId,
  onSelect,
  locale,
}: {
  events: EventRadarEventDto[];
  /** Repeated performances (event id → all its dates); shown as one row. */
  series: Map<string, EventRadarEventDto[]>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  locale: string;
}) {
  const t = useTranslations('eventRadar');
  const monthFmt = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }), [locale]);
  const dayFmt = useMemo(() => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric' }), [locale]);
  const wdFmt = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: 'short' }), [locale]);
  const timeFmt = useMemo(() => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }), [locale]);

  const groups = useMemo(() => {
    const out: Array<{ key: string; label: string; items: Row[] }> = [];
    const done = new Set<string>();
    for (const ev of events) {
      const run = series.get(ev.id) ?? null;
      if (run) {
        // One row per series, in the month of its first date.
        if (done.has(run[0].id)) continue;
        done.add(run[0].id);
      }
      const first = run ? run[0] : ev;
      const d = new Date(first.startsAt);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      let g = out.find((x) => x.key === key);
      if (!g) {
        g = { key, label: monthFmt.format(d), items: [] };
        out.push(g);
      }
      g.items.push({ ev: first, series: run });
    }
    return out;
  }, [events, series, monthFmt]);

  if (events.length === 0) {
    return <p className="px-4 py-10 text-center text-sm text-sidebar-muted">{t('list.empty')}</p>;
  }

  return (
    <div>
      {groups.map((g) => (
        <section key={g.key}>
          <h3 className="sticky top-0 z-10 border-b border-sidebar-border/50 bg-[#172131] px-4 py-1.5 text-xs font-semibold capitalize text-sidebar-muted">
            {g.label}
          </h3>
          <ul>
            {g.items.map(({ ev, series: run }) => {
              const start = new Date(ev.startsAt);
              const end = new Date(run ? run[run.length - 1].endsAt : ev.endsAt);
              const multi = dayDiff(start, end) > 0;
              const isSelected = run ? run.some((x) => x.id === selectedId) : ev.id === selectedId;
              const style = SIZE_STYLE[ev.size];
              const meta = [ev.venue, ev.city !== 'CH' ? t(CITY_KEY[ev.city]) : null, t(`category.${ev.category}`), ev.sources[0]?.name]
                .filter(Boolean)
                .join(' · ');
              return (
                <li key={ev.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(ev.id)}
                    className={clsx(
                      'grid w-full grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-sidebar-border/40 px-4 py-2.5 text-left transition-colors duration-tap hover:bg-white/[0.04]',
                      isSelected && 'bg-white/[0.07]',
                    )}
                  >
                    <span className="text-xs tabular-nums">
                      <span className="block font-semibold text-slate-100">
                        {multi ? `${dayFmt.format(start)}–${dayFmt.format(end)}` : dayFmt.format(start)}
                      </span>
                      <span className="block capitalize text-sidebar-muted">
                        {run
                          ? t('list.dates', { count: run.length })
                          : multi || ev.allDay
                            ? `${wdFmt.format(start)}${multi ? ` – ${wdFmt.format(end)}` : ''}`
                            : `${wdFmt.format(start)} ${timeFmt.format(start)}`}
                      </span>
                    </span>
                    <span className="flex min-w-0 items-center gap-3">
                      <span className={clsx('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', style.solid, style.text)}>
                        <CategoryIcon category={ev.category} className="h-[18px] w-[18px]" />
                      </span>
                      <span className="min-w-0">
                        <span className={clsx('flex items-center gap-2 text-sm font-medium text-white', ev.status === 'CANCELLED' && 'line-through')}>
                          <span className="truncate">{ev.title}</span>
                          {run && (
                            <span className="shrink-0 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                              {t('list.series', { count: run.length })}
                            </span>
                          )}
                          {ev.status !== 'CONFIRMED' && (
                            <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                              {t(STATUS_KEY[ev.status])}
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-xs text-sidebar-muted">{meta}</span>
                      </span>
                    </span>
                    <span className={clsx('rounded-full px-2 py-0.5 text-[11px] font-semibold', style.badge)}>
                      {t(SIZE_KEY[ev.size])}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
