'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { EVENT_RADAR_SIZE_WEIGHT, type EventRadarEventDto, type OccupancyDayDto } from '@housekeeping/shared';
import { CategoryIcon, CITY_KEY, occupancyColor, SIZE_HEX, SIZE_KEY, SIZE_STYLE, STATUS_KEY } from './event-radar-style';
import { addDays, dayDiff, isWeekend, MIN_COL_PX, startOfDay, toDateKey, type RangeMode } from './event-radar-dates';
import { formatEventRange } from './EventDetailPanel';

const LANE_H = 38;
const BAR_H = 30;
const HATCH =
  'repeating-linear-gradient(135deg, rgba(148,163,184,0.10) 0 4px, transparent 4px 9px)';
/** Rows of bars shown before the rest of a day folds into "+N". */
const MAX_LANES: Record<RangeMode, number> = { week: 10, threeWeeks: 8, month: 6, quarter: 5 };

type Placed = { ev: EventRadarEventDto; s: number; e: number; cs: number; ce: number; lane: number };
type Hover = { kind: 'event'; ev: EventRadarEventDto; rect: DOMRect } | { kind: 'day'; idx: number; rect: DOMRect };

function pickupLabel(n: number): string {
  return n > 0 ? `+${n}` : `−${Math.abs(n)}`;
}

export function EventTimeline({
  events,
  start,
  days,
  mode,
  selectedId,
  onSelect,
  selectedDay,
  onSelectDay,
  occupancy,
  occupancyAt,
  locale,
}: {
  events: EventRadarEventDto[];
  start: Date;
  days: number;
  mode: RangeMode;
  selectedId: string | null;
  onSelect: (id: string) => void;
  selectedDay: string | null;
  onSelectDay: (dateKey: string) => void;
  /** Newest EMMA reading per night (date key), or null while loading / without data. */
  occupancy: Map<string, OccupancyDayDto> | null;
  occupancyAt: string | null;
  locale: string;
}) {
  const t = useTranslations('eventRadar');
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<Hover | null>(null);
  // After a click the layout shifts (detail panel opens); the browser then reports the element
  // that slid under the pointer as hovered. Ignore that for a moment.
  const quietUntil = useRef(0);
  const showHover = (h: Hover) => {
    if (Date.now() < quietUntil.current) return;
    setHover(h);
  };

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
  const dayKeys = useMemo(() => dayDates.map(toDateKey), [dayDates]);
  const maxLanes = MAX_LANES[mode];

  const { placed, laneCount, hiddenPerDay } = useMemo(() => {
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
        EVENT_RADAR_SIZE_WEIGHT[b.ev.size] - EVENT_RADAR_SIZE_WEIGHT[a.ev.size] ||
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
    const hidden = new Array<number>(days).fill(0);
    for (const p of out) {
      if (p.lane < maxLanes) continue;
      for (let i = p.cs; i <= p.ce; i++) hidden[i] += 1;
    }
    const shown = Math.min(lanes.length, maxLanes) + (hidden.some(Boolean) ? 1 : 0);
    return { placed: out, laneCount: Math.max(shown, 4), hiddenPerDay: hidden };
  }, [events, start, days, maxLanes]);

  /** Per day: weighted pressure plus counts for the tooltip. */
  const perDay = useMemo(() => {
    const rows = Array.from({ length: days }, () => ({ pressure: 0, count: 0, xl: 0, l: 0 }));
    for (const p of placed) {
      const w = EVENT_RADAR_SIZE_WEIGHT[p.ev.size];
      if (!w) continue;
      for (let i = p.cs; i <= p.ce; i++) {
        rows[i].pressure += w;
        rows[i].count += 1;
        if (p.ev.size === 'XL') rows[i].xl += 1;
        if (p.ev.size === 'L') rows[i].l += 1;
      }
    }
    return rows;
  }, [placed, days]);
  const maxPressure = Math.max(10, ...perDay.map((d) => d.pressure));

  // Keep the selected event or day in view (the detail panel makes the timeline narrower).
  const selectedSpan = useMemo(() => {
    if (selectedId) {
      const p = placed.find((x) => x.ev.id === selectedId);
      if (p) return [p.cs, p.ce] as const;
    }
    if (selectedDay) {
      const i = dayKeys.indexOf(selectedDay);
      if (i >= 0) return [i, i] as const;
    }
    return null;
  }, [selectedId, selectedDay, placed, dayKeys]);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !selectedSpan) return;
    const left = selectedSpan[0] * colPx;
    const right = (selectedSpan[1] + 1) * colPx;
    if (left >= el.scrollLeft && right <= el.scrollLeft + el.clientWidth) return;
    const target = Math.max(0, (left + right) / 2 - el.clientWidth / 2);
    el.scrollTo({ left: target, behavior: 'smooth' });
  }, [selectedSpan, colPx, width]);

  useEffect(() => {
    if (!hover) return;
    const close = () => setHover(null);
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, [hover]);

  const weekdayFmt = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: 'short' }), [locale]);
  const monthFmt = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }), [locale]);
  const longDayFmt = useMemo(
    () => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }),
    [locale],
  );
  const timeFmt = useMemo(() => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }), [locale]);
  const nf = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const compact = colPx < 30;
  const selectedDayIdx = selectedDay ? dayKeys.indexOf(selectedDay) : -1;
  const hasOccupancy = !!occupancy && occupancy.size > 0;
  const pickDay = (key: string) => {
    quietUntil.current = Date.now() + 700;
    setHover(null);
    onSelectDay(key);
  };

  const dayTip = (i: number) => {
    const d = perDay[i];
    const parts = [t('timeline.dayEvents', { count: d.count })];
    if (d.xl) parts.push(t('timeline.dayXl', { count: d.xl }));
    if (d.l) parts.push(t('timeline.dayL', { count: d.l }));
    return parts.join(' · ');
  };

  const hoverCard = (() => {
    if (!hover || typeof document === 'undefined') return null;
    const cardW = 300;
    const left = Math.min(Math.max(8, hover.rect.left), window.innerWidth - cardW - 8);
    const below = hover.rect.bottom + 8;
    const top = below + 190 > window.innerHeight ? Math.max(8, hover.rect.top - 8 - 170) : below;
    let body: React.ReactNode;
    if (hover.kind === 'event') {
      const ev = hover.ev;
      const style = SIZE_STYLE[ev.size];
      const place = [ev.venue, ev.city !== 'CH' ? t(CITY_KEY[ev.city]) : null].filter(Boolean).join(' · ');
      body = (
        <>
          <div className="flex items-start gap-2.5">
            <span className={clsx('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md', style.solid, style.text)}>
              <CategoryIcon category={ev.category} className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-snug text-white">{ev.title}</p>
              {place && <p className="truncate text-xs text-sidebar-muted">{place}</p>}
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-200">{formatEventRange(ev, locale)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className={clsx('rounded-full px-2 py-0.5 text-[11px] font-semibold', style.badge)}>{t(SIZE_KEY[ev.size])}</span>
            {ev.expectedVisitors != null && (
              <span className="text-[11px] text-slate-300">
                {t('detail.visitorsValue', { count: nf.format(ev.expectedVisitors) })} {t('hover.visitors')}
              </span>
            )}
            {ev.status !== 'CONFIRMED' && (
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-slate-200">{t(STATUS_KEY[ev.status])}</span>
            )}
          </div>
        </>
      );
    } else {
      const occ = occupancy?.get(dayKeys[hover.idx]);
      body = (
        <>
          <p className="text-sm font-semibold capitalize text-white">{longDayFmt.format(dayDates[hover.idx])}</p>
          <p className="mt-1 text-xs text-slate-200">{dayTip(hover.idx)}</p>
          {occ ? (
            <p className="mt-1 text-xs text-slate-200">
              {t('occupancy.tip', { confirmed: occ.confirmed, total: occ.totalRooms, percent: occ.occupancyPercent })}
              {occ.pickup24h ? ` · ${t('occupancy.pickup24hShort', { value: pickupLabel(occ.pickup24h) })}` : ''}
            </p>
          ) : null}
          <p className="mt-1.5 text-[11px] text-sidebar-muted">{t('hover.openDay')}</p>
        </>
      );
    }
    return createPortal(
      <div
        className="pointer-events-none fixed z-[80] w-[300px] rounded-card border border-sidebar-border bg-[#1E2A3B] p-3 shadow-lift"
        style={{ left, top }}
        role="tooltip"
      >
        {body}
      </div>,
      document.body,
    );
  })();

  return (
    <div ref={wrapRef} className="sidebar-scroll min-w-0 overflow-x-auto" onMouseLeave={() => setHover(null)}>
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
              <button
                key={i}
                type="button"
                onClick={() => pickDay(dayKeys[i])}
                aria-label={longDayFmt.format(d)}
                className={clsx(
                  'flex shrink-0 flex-col items-center gap-0.5 py-2 transition-colors duration-tap hover:bg-white/[0.06]',
                  i > 0 && 'border-l border-sidebar-border/40',
                  isWeekend(d) && 'bg-white/[0.03]',
                  i === selectedDayIdx && 'bg-sky-400/15',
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
              </button>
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
          {selectedDayIdx >= 0 && (
            <div
              className="pointer-events-none absolute inset-y-0 border-x border-sky-400/50 bg-sky-400/10"
              style={{ left: selectedDayIdx * colPx, width: colPx }}
            />
          )}
          {todayIdx >= 0 && todayIdx < days && (
            <div
              className="pointer-events-none absolute inset-y-0 z-10 border-l-2 border-dashed border-sky-400/90"
              style={{ left: todayIdx * colPx + colPx / 2 - 1 }}
            />
          )}
          {placed.map((p) => {
            if (p.lane >= maxLanes) return null;
            const style = SIZE_STYLE[p.ev.size];
            const left = p.cs * colPx + 3;
            const w = (p.ce - p.cs + 1) * colPx - 6;
            const selected = p.ev.id === selectedId;
            return (
              <button
                key={p.ev.id}
                type="button"
                data-event-id={p.ev.id}
                onClick={() => {
                  quietUntil.current = Date.now() + 700;
                  setHover(null);
                  onSelect(p.ev.id);
                }}
                onMouseEnter={(e) => showHover({ kind: 'event', ev: p.ev, rect: e.currentTarget.getBoundingClientRect() })}
                onMouseLeave={() => setHover(null)}
                onFocus={(e) => showHover({ kind: 'event', ev: p.ev, rect: e.currentTarget.getBoundingClientRect() })}
                onBlur={() => setHover(null)}
                aria-label={[p.ev.title, p.ev.venue].filter(Boolean).join(' · ')}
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
          {hiddenPerDay.map((n, i) =>
            n > 0 ? (
              <button
                key={`more-${i}`}
                type="button"
                onClick={() => pickDay(dayKeys[i])}
                title={t('timeline.moreTip', { count: n })}
                className="absolute z-[5] flex items-center justify-center rounded-lg border border-dashed border-slate-400/50 bg-white/[0.06] text-[11px] font-semibold text-slate-200 hover:bg-white/[0.12]"
                style={{ left: i * colPx + 3, width: colPx - 6, top: maxLanes * LANE_H + 7, height: BAR_H }}
              >
                +{n}
              </button>
            ) : null,
          )}
          {placed.length === 0 && (
            <p className="sticky left-0 top-0 w-fit px-4 py-6 text-sm text-sidebar-muted">{t('timeline.empty')}</p>
          )}
        </div>

        <div className="border-t border-sidebar-border/60 bg-white/[0.02]">
          <p className="sticky left-0 w-fit px-3 pt-1.5 text-[11px] text-sidebar-muted">{t('timeline.pressure')}</p>
          <div className="flex h-9 items-end pb-1">
            {perDay.map((d, i) => {
              const v = d.pressure;
              const color = v >= 10 ? SIZE_HEX.XL : v >= 5 ? SIZE_HEX.L : v > 0 ? SIZE_HEX.S : 'transparent';
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => pickDay(dayKeys[i])}
                  onMouseEnter={(e) => showHover({ kind: 'day', idx: i, rect: e.currentTarget.getBoundingClientRect() })}
                  onMouseLeave={() => setHover(null)}
                  aria-label={`${longDayFmt.format(dayDates[i])}: ${dayTip(i)}`}
                  className={clsx(
                    'flex h-full shrink-0 items-end justify-center hover:bg-white/[0.05]',
                    i === selectedDayIdx && 'bg-sky-400/10',
                  )}
                  style={{ width: colPx }}
                >
                  <span
                    className="block w-3/5 max-w-[22px] rounded-t-sm"
                    style={{ height: v ? Math.round((v / maxPressure) * 26) + 3 : 0, backgroundColor: color }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-sidebar-border/60 bg-white/[0.02]">
          <p className="sticky left-0 w-fit whitespace-nowrap px-3 pt-1.5 text-[11px] text-sidebar-muted">
            {t('occupancy.row')}
            {occupancyAt ? ` · ${t('occupancy.asOf', { time: timeFmt.format(new Date(occupancyAt)) })}` : ''}
          </p>
          {hasOccupancy ? (
            <div className="flex h-[58px] items-end pb-1">
              {dayKeys.map((key, i) => {
                const occ = occupancy!.get(key);
                if (!occ) return <div key={key} className="h-full shrink-0" style={{ width: colPx }} />;
                const c = occupancyColor(occ.occupancyPercent);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => pickDay(key)}
                    onMouseEnter={(e) => showHover({ kind: 'day', idx: i, rect: e.currentTarget.getBoundingClientRect() })}
                    onMouseLeave={() => setHover(null)}
                    aria-label={`${longDayFmt.format(dayDates[i])}: ${t('occupancy.tip', {
                      confirmed: occ.confirmed,
                      total: occ.totalRooms,
                      percent: occ.occupancyPercent,
                    })}`}
                    className={clsx(
                      'flex h-full shrink-0 flex-col items-center justify-end gap-0.5 hover:bg-white/[0.05]',
                      i === selectedDayIdx && 'bg-sky-400/10',
                    )}
                    style={{ width: colPx }}
                  >
                    {colPx >= 34 && (
                      <span className={clsx('text-[10px] font-semibold tabular-nums leading-none', c.text)}>
                        {occ.occupancyPercent}%
                      </span>
                    )}
                    <span
                      className="block w-3/5 max-w-[22px] rounded-t-sm"
                      style={{ height: Math.max(2, Math.round((Math.min(100, occ.occupancyPercent) / 100) * 30)), backgroundColor: c.bar }}
                    />
                    {colPx >= 40 && (
                      <span
                        className={clsx(
                          'h-3 text-[10px] font-semibold tabular-nums leading-3',
                          !occ.pickup24h ? 'text-transparent' : occ.pickup24h > 0 ? 'text-emerald-300' : 'text-rose-300',
                        )}
                      >
                        {occ.pickup24h ? pickupLabel(occ.pickup24h) : '·'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="sticky left-0 w-fit px-3 pb-2.5 pt-1 text-xs text-sidebar-muted">
              {occupancy ? t('occupancy.noneInRange') : t('loading')}
            </p>
          )}
        </div>
      </div>
      {hoverCard}
    </div>
  );
}
