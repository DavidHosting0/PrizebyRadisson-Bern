'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { EVENT_RADAR_SIZE_WEIGHT, type EventRadarEventDto } from '@housekeeping/shared';
import { CategoryIcon, SIZE_HEX, SIZE_STYLE, STATUS_KEY } from './event-radar-style';
import { addDays, dayDiff, isWeekend, MIN_COL_PX, startOfDay, type RangeMode } from './event-radar-dates';

const LANE_H = 38;
const BAR_H = 30;
const HATCH =
  'repeating-linear-gradient(135deg, rgba(148,163,184,0.10) 0 4px, transparent 4px 9px)';

type Placed = { ev: EventRadarEventDto; s: number; e: number; cs: number; ce: number; lane: number };

export function EventTimeline({
  events,
  start,
  days,
  mode,
  selectedId,
  onSelect,
  locale,
}: {
  events: EventRadarEventDto[];
  start: Date;
  days: number;
  mode: RangeMode;
  selectedId: string | null;
  onSelect: (id: string) => void;
  locale: string;
}) {
  const t = useTranslations('eventRadar');
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const colPx = Math.max(MIN_COL_PX[mode], width > 0 ? width / days : MIN_COL_PX[mode]);
  const totalPx = Math.floor(colPx * days);
  const todayIdx = dayDiff(start, startOfDay(new Date()));
  const dayDates = useMemo(() => Array.from({ length: days }, (_, i) => addDays(start, i)), [start, days]);

  const { placed, laneCount } = useMemo(() => {
    const items = events
      .map((ev) => {
        const s = dayDiff(start, new Date(ev.startsAt));
        const e = dayDiff(start, new Date(ev.endsAt));
        return { ev, s, e, cs: Math.max(0, s), ce: Math.min(days - 1, e) };
      })
      .filter((x) => x.ce >= x.cs);
    items.sort(
      (a, b) =>
        (a.ev.size === 'INFO' ? 0 : 1) - (b.ev.size === 'INFO' ? 0 : 1) ||
        b.ce - b.cs - (a.ce - a.cs) ||
        a.cs - b.cs,
    );
    const lanes: Array<Array<[number, number]>> = [];
    const out: Placed[] = items.map((it) => {
      let lane = lanes.findIndex((l) => l.every(([a, b]) => it.ce < a || it.cs > b));
      if (lane < 0) {
        lane = lanes.length;
        lanes.push([]);
      }
      lanes[lane].push([it.cs, it.ce]);
      return { ...it, lane };
    });
    return { placed: out, laneCount: Math.max(lanes.length, 4) };
  }, [events, start, days]);

  const pressure = useMemo(() => {
    const perDay = new Array<number>(days).fill(0);
    for (const p of placed) {
      const w = EVENT_RADAR_SIZE_WEIGHT[p.ev.size];
      if (!w) continue;
      for (let i = p.cs; i <= p.ce; i++) perDay[i] += w;
    }
    return perDay;
  }, [placed, days]);
  const maxPressure = Math.max(10, ...pressure);

  const weekdayFmt = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: 'short' }), [locale]);
  const monthFmt = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }), [locale]);
  const compact = colPx < 30;

  return (
    <div ref={wrapRef} className="sidebar-scroll min-w-0 overflow-x-auto">
      <div className="relative" style={{ width: totalPx }}>
        {mode !== 'week' && mode !== 'threeWeeks' && (
          <div className="relative h-7 border-b border-sidebar-border/50">
            {dayDates.map((d, i) =>
              d.getDate() === 1 || i === 0 ? (
                <span
                  key={i}
                  className="absolute top-1.5 whitespace-nowrap pl-2 text-xs font-semibold capitalize text-slate-200"
                  style={{ left: i * colPx }}
                >
                  {monthFmt.format(d)}
                </span>
              ) : null,
            )}
          </div>
        )}
        <div className="flex border-b border-sidebar-border/60">
          {dayDates.map((d, i) => {
            const isToday = i === todayIdx;
            return (
              <div
                key={i}
                className={clsx(
                  'flex shrink-0 flex-col items-center gap-0.5 py-2',
                  i > 0 && 'border-l border-sidebar-border/40',
                  isWeekend(d) && 'bg-white/[0.03]',
                )}
                style={{ width: colPx }}
              >
                {!compact && (
                  <span className={clsx('text-[11px] capitalize', isToday ? 'text-sky-300' : 'text-sidebar-muted')}>
                    {weekdayFmt.format(d).replace('.', '')}
                  </span>
                )}
                <span
                  className={clsx(
                    'min-w-[1.6rem] rounded-md px-1 text-center font-semibold tabular-nums',
                    compact ? 'text-[10px]' : 'text-sm',
                    isToday ? 'bg-sky-500 text-white' : isWeekend(d) ? 'text-slate-400' : 'text-slate-100',
                  )}
                >
                  {d.getDate()}
                </span>
              </div>
            );
          })}
        </div>

        <div className="relative" style={{ height: laneCount * LANE_H + 12 }}>
          {dayDates.map((d, i) => (
            <div
              key={i}
              className={clsx('absolute inset-y-0', i > 0 && 'border-l border-sidebar-border/30')}
              style={{ left: i * colPx, width: colPx, backgroundImage: isWeekend(d) ? HATCH : undefined }}
            />
          ))}
          {todayIdx >= 0 && todayIdx < days && (
            <div
              className="pointer-events-none absolute inset-y-0 z-10 border-l-2 border-dashed border-sky-400/90"
              style={{ left: todayIdx * colPx + colPx / 2 - 1 }}
            />
          )}
          {placed.map((p) => {
            const style = SIZE_STYLE[p.ev.size];
            const left = p.cs * colPx + 3;
            const w = (p.ce - p.cs + 1) * colPx - 6;
            const selected = p.ev.id === selectedId;
            return (
              <button
                key={p.ev.id}
                type="button"
                onClick={() => onSelect(p.ev.id)}
                title={[p.ev.title, p.ev.venue].filter(Boolean).join(' · ')}
                className={clsx(
                  'absolute z-[5] flex items-center gap-2 overflow-hidden rounded-lg text-left text-xs font-semibold shadow-[0_2px_8px_rgba(0,0,0,0.25)] transition duration-tap hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-white',
                  style.solid,
                  style.text,
                  w >= 30 ? 'px-1.5' : 'justify-center px-0',
                  selected && 'z-[6] ring-2 ring-white ring-offset-2 ring-offset-[#121a26]',
                  p.s < 0 && 'rounded-l-none',
                  p.e > days - 1 && 'rounded-r-none',
                  p.ev.status === 'CANCELLED' && 'line-through opacity-50',
                )}
                style={{ left, width: Math.max(w, 6), top: p.lane * LANE_H + 7, height: BAR_H }}
              >
                {w >= 28 && (
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/20">
                    <CategoryIcon category={p.ev.category} className="h-4 w-4" />
                  </span>
                )}
                {w >= 70 && <span className="truncate">{p.ev.title}</span>}
                {w >= 230 && (
                  <span className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    {t(STATUS_KEY[p.ev.status])}
                  </span>
                )}
              </button>
            );
          })}
          {placed.length === 0 && (
            <p className="sticky left-0 top-0 w-fit px-4 py-6 text-sm text-sidebar-muted">{t('timeline.empty')}</p>
          )}
        </div>

        <div className="border-t border-sidebar-border/60 bg-white/[0.02]">
          <p className="sticky left-0 w-fit px-3 pt-1.5 text-[11px] text-sidebar-muted">{t('timeline.pressure')}</p>
          <div className="flex h-9 items-end pb-1">
            {pressure.map((v, i) => {
              const color = v >= 10 ? SIZE_HEX.XL : v >= 5 ? SIZE_HEX.L : v > 0 ? SIZE_HEX.S : 'transparent';
              return (
                <div
                  key={i}
                  className="flex h-full shrink-0 items-end justify-center"
                  style={{ width: colPx }}
                  title={t('timeline.pressureTip', { value: v })}
                >
                  <div
                    className="w-3/5 max-w-[22px] rounded-t-sm"
                    style={{ height: v ? Math.round((v / maxPressure) * 26) + 3 : 0, backgroundColor: color }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
