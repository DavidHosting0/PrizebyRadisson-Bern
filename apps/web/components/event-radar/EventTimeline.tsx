'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { EVENT_RADAR_SIZE_WEIGHT, type EventRadarEventDto, type OccupancyDayDto } from '@housekeeping/shared';
import { CategoryIcon, CITY_KEY, occupancyColor, SIZE_HEX, SIZE_KEY, SIZE_STYLE, STATUS_KEY } from './event-radar-style';
import {
  addDays,
  dayDiff,
  isWeekend,
  MIN_COL_PX,
  panBufferDays,
  startOfDay,
  toDateKey,
  type RangeMode,
} from './event-radar-dates';
import { AI_IMPACT_STYLE, formatAiVisitors, formatEventRange } from './EventDetailPanel';

const LANE_H = 38;
const BAR_H = 30;
const HATCH =
  'repeating-linear-gradient(135deg, rgba(148,163,184,0.10) 0 4px, transparent 4px 9px)';
/** Rows of bars shown before the rest of a day folds into "+N". */
const MAX_LANES: Record<RangeMode, number> = { week: 10, threeWeeks: 8, month: 6, quarter: 5 };
/** Fixed day for lane maths, so a bar's row does not depend on which days are on screen. */
const ORIGIN = new Date(2000, 0, 1);
/** Mouse travel in px before a press counts as dragging the timeline instead of a click. */
const DRAG_SLOP = 5;
/** Delay before the toolbar learns where panning stopped. */
const PAN_REPORT_MS = 150;

type Placed = { ev: EventRadarEventDto; s: number; e: number; cs: number; ce: number; lane: number };
type Hover = { kind: 'event'; ev: EventRadarEventDto; rect: DOMRect } | { kind: 'day'; idx: number; rect: DOMRect };

function pickupLabel(n: number): string {
  return n > 0 ? `+${n}` : `−${Math.abs(n)}`;
}

function dateOfKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Day columns that can be moved with the mouse wheel and by dragging. The component renders a
 * buffer of days on both sides of what is visible and moves that window along as the view drifts,
 * so panning stays smooth; `onPan` reports the first visible day once panning pauses.
 */
export function EventTimeline({
  events,
  start,
  days,
  navSeq,
  onPan,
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
  /** First visible day. Read on mount and whenever `navSeq` changes; panning does not wait for it. */
  start: Date;
  /** Number of days that fill the visible width. */
  days: number;
  /** Bumped by the toolbar (arrows, today, range) to jump to `start`. */
  navSeq: number;
  onPan: (firstVisibleDay: Date) => void;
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
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  // Set between the end of a drag and the click the browser fires right after it.
  const justDragged = useRef(false);
  // After a click the layout shifts (detail panel opens); the browser then reports the element
  // that slid under the pointer as hovered. Ignore that for a moment.
  const quietUntil = useRef(0);
  const showHover = (h: Hover) => {
    if (drag.current?.moved || Date.now() < quietUntil.current) return;
    setHover(h);
  };

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const buffer = panBufferDays(mode, days);
  const renderDays = days + 2 * buffer;
  const [winStart, setWinStart] = useState(() => addDays(start, -buffer));
  const colPx = Math.max(MIN_COL_PX[mode], width > 0 ? width / days : MIN_COL_PX[mode]);
  const totalPx = Math.floor(colPx * renderDays);

  // Scroll state lives in refs so wheel, drag and animation frames never wait for React.
  const colRef = useRef(colPx);
  const winRef = useRef(winStart);
  const bufferRef = useRef(buffer);
  const daysRef = useRef(renderDays);
  /** First visible column (fractional) inside the rendered window. */
  const firstRef = useRef(buffer);
  /** Days the rendered window moves on the next commit; the scroll position moves back by as much. */
  const pendingShift = useRef(0);
  const anim = useRef({ target: 0, raf: 0 });
  const reportTimer = useRef(0);
  const lastReported = useRef(toDateKey(start));
  const onPanRef = useRef(onPan);
  const eventsRef = useRef(events);
  useEffect(() => {
    onPanRef.current = onPan;
    eventsRef.current = events;
  });

  const reportPan = useCallback(() => {
    window.clearTimeout(reportTimer.current);
    reportTimer.current = window.setTimeout(() => {
      const first = addDays(winRef.current, Math.round(firstRef.current));
      const key = toDateKey(first);
      if (key === lastReported.current) return;
      lastReported.current = key;
      onPanRef.current(first);
    }, PAN_REPORT_MS);
  }, []);

  /** Reads the scroll position; moves the rendered window once the view is half a buffer off centre. */
  const syncScroll = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const first = el.scrollLeft / colRef.current;
    firstRef.current = first;
    const b = bufferRef.current;
    if (!pendingShift.current && (first < b / 2 || first > b * 1.5)) {
      const shift = Math.round(first) - b;
      if (shift !== 0) {
        pendingShift.current = shift;
        setWinStart((ws) => addDays(ws, shift));
      }
    }
    reportPan();
  }, [reportPan]);

  const stopAnim = useCallback(() => {
    if (anim.current.raf) cancelAnimationFrame(anim.current.raf);
    anim.current.raf = 0;
  }, []);

  /** Glides towards anim.target (in columns); used for the wheel and for bringing a selection into view. */
  const animate = useCallback(() => {
    if (anim.current.raf) return;
    let last = Number.NaN;
    const step = () => {
      const el = wrapRef.current;
      if (!el) {
        anim.current.raf = 0;
        return;
      }
      const max = el.scrollWidth - el.clientWidth;
      const target = Math.min(max, Math.max(0, anim.current.target * colRef.current));
      const cur = el.scrollLeft;
      const diff = target - cur;
      // Done, or stuck at an edge (the browser ignored the last step).
      if (Math.abs(diff) <= 2 || cur === last) {
        el.scrollLeft = target;
        anim.current.raf = 0;
        syncScroll();
        return;
      }
      last = cur;
      el.scrollLeft = cur + Math.sign(diff) * Math.max(2, Math.abs(diff) * 0.25);
      syncScroll();
      anim.current.raf = requestAnimationFrame(step);
    };
    anim.current.raf = requestAnimationFrame(step);
  }, [syncScroll]);

  /** Shows `first` as the first visible day, rebuilding the window around it. */
  const jumpTo = useCallback(
    (first: Date, report: boolean) => {
      const b = bufferRef.current;
      stopAnim();
      window.clearTimeout(reportTimer.current);
      pendingShift.current = 0;
      firstRef.current = b;
      lastReported.current = toDateKey(first);
      setWinStart(addDays(first, -b));
      if (report) onPanRef.current(first);
    },
    [stopAnim],
  );

  // Apply the window and column width to the scroll position right after React lays them out.
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    winRef.current = winStart;
    bufferRef.current = buffer;
    daysRef.current = renderDays;
    colRef.current = colPx;
    if (pendingShift.current) {
      firstRef.current -= pendingShift.current;
      anim.current.target -= pendingShift.current;
      pendingShift.current = 0;
    }
    el.scrollLeft = firstRef.current * colPx;
  }, [winStart, colPx, buffer, renderDays]);

  // Toolbar navigation: jump to the start it chose (the first render already starts there).
  const seenNav = useRef(navSeq);
  useLayoutEffect(() => {
    if (seenNav.current === navSeq) return;
    seenNav.current = navSeq;
    bufferRef.current = buffer;
    jumpTo(start, false);
    // Only a new navSeq means "jump"; start alone also changes while panning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navSeq]);

  useEffect(
    () => () => {
      stopAnim();
      window.clearTimeout(reportTimer.current);
    },
    [stopAnim],
  );

  // Mouse wheel (and trackpad) scroll the timeline sideways. Needs a non-passive listener.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // pinch / browser zoom
      const raw = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!raw) return;
      e.preventDefault();
      const px = e.deltaMode === 1 ? raw * 32 : e.deltaMode === 2 ? raw * el.clientWidth : raw;
      const a = anim.current;
      a.target = (a.raf ? a.target : firstRef.current) + px / colRef.current;
      setHover(null);
      animate();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [animate]);

  // Press and drag with the left mouse button. Touch keeps the browser's own swipe scrolling.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const el = wrapRef.current;
    if (!el) return;
    stopAnim();
    drag.current = { x: e.clientX, moved: false };
    const move = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const dx = ev.clientX - d.x;
      if (!d.moved) {
        if (Math.abs(dx) < DRAG_SLOP) return;
        d.moved = true;
        setDragging(true);
        setHover(null);
      }
      d.x = ev.clientX;
      el.scrollLeft -= dx;
      syncScroll();
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (drag.current?.moved) {
        justDragged.current = true;
        window.setTimeout(() => {
          justDragged.current = false;
        }, 0);
        setDragging(false);
      }
      drag.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const todayIdx = dayDiff(winStart, startOfDay(new Date()));
  const dayDates = useMemo(
    () => Array.from({ length: renderDays }, (_, i) => addDays(winStart, i)),
    [winStart, renderDays],
  );
  const dayKeys = useMemo(() => dayDates.map(toDateKey), [dayDates]);
  const maxLanes = MAX_LANES[mode];

  /**
   * Row per event, worked out over all loaded events so bars keep their row while panning.
   * Holidays first, then bigger events, so a long small market never pushes a big event
   * into the "+N" row.
   */
  const laneOf = useMemo(() => {
    const items = events.map((ev) => ({
      ev,
      s: dayDiff(ORIGIN, new Date(ev.startsAt)),
      e: dayDiff(ORIGIN, new Date(ev.endsAt)),
    }));
    items.sort(
      (a, b) =>
        (a.ev.size === 'INFO' ? 0 : 1) - (b.ev.size === 'INFO' ? 0 : 1) ||
        EVENT_RADAR_SIZE_WEIGHT[b.ev.size] - EVENT_RADAR_SIZE_WEIGHT[a.ev.size] ||
        b.e - b.s - (a.e - a.s) ||
        a.s - b.s,
    );
    const lanes: Array<Array<[number, number]>> = [];
    const map = new Map<string, number>();
    for (const it of items) {
      let lane = lanes.findIndex((l) => l.every(([a, b]) => it.e < a || it.s > b));
      if (lane < 0) {
        lane = lanes.length;
        lanes.push([]);
      }
      lanes[lane].push([it.s, it.e]);
      map.set(it.ev.id, lane);
    }
    return map;
  }, [events]);

  const { placed, laneCount, hiddenPerDay } = useMemo(() => {
    const out: Placed[] = [];
    for (const ev of events) {
      const s = dayDiff(winStart, new Date(ev.startsAt));
      const e = dayDiff(winStart, new Date(ev.endsAt));
      const cs = Math.max(0, s);
      const ce = Math.min(renderDays - 1, e);
      if (ce < cs) continue;
      out.push({ ev, s, e, cs, ce, lane: laneOf.get(ev.id) ?? 0 });
    }
    const hidden = new Array<number>(renderDays).fill(0);
    let topLane = -1;
    for (const p of out) {
      if (p.lane < maxLanes) {
        topLane = Math.max(topLane, p.lane);
        continue;
      }
      for (let i = p.cs; i <= p.ce; i++) hidden[i] += 1;
    }
    const shown = topLane + 1 + (hidden.some(Boolean) ? 1 : 0);
    return { placed: out, laneCount: Math.max(shown, 4), hiddenPerDay: hidden };
  }, [events, laneOf, winStart, renderDays, maxLanes]);

  /** Per day: weighted pressure plus counts for the tooltip. */
  const perDay = useMemo(() => {
    const rows = Array.from({ length: renderDays }, () => ({ pressure: 0, count: 0, xl: 0, l: 0 }));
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
  }, [placed, renderDays]);
  const maxPressure = Math.max(10, ...perDay.map((d) => d.pressure));

  /** Month blocks for the header; the name sticks to the left edge while its month is on screen. */
  const monthBlocks = useMemo(() => {
    const blocks: Array<{ i: number; n: number; d: Date }> = [];
    dayDates.forEach((d, i) => {
      if (i === 0 || d.getDate() === 1) blocks.push({ i, n: 1, d });
      else blocks[blocks.length - 1].n += 1;
    });
    return blocks;
  }, [dayDates]);

  // Keep the selected event or day in view (the detail panel makes the timeline narrower).
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let span: [Date, Date] | null = null;
    if (selectedId) {
      const ev = eventsRef.current.find((x) => x.id === selectedId);
      if (ev) span = [startOfDay(new Date(ev.startsAt)), startOfDay(new Date(ev.endsAt))];
    } else if (selectedDay) {
      const d = dateOfKey(selectedDay);
      span = [d, d];
    }
    if (!span) return;
    const visible = el.clientWidth / colRef.current;
    const first = firstRef.current;
    const s = dayDiff(winRef.current, span[0]);
    const e = dayDiff(winRef.current, span[1]) + 1;
    const len = e - s;
    if (s >= first - 0.01 && e <= first + visible + 0.01) return;
    // Longer than the view and already partly on screen: leave it where it is.
    if (len >= visible && e > first && s < first + visible) return;
    const target = len >= visible ? s : (s + e) / 2 - visible / 2;
    if (target < 0 || target + visible > daysRef.current) {
      jumpTo(addDays(winRef.current, Math.round(target)), true);
      return;
    }
    anim.current.target = target;
    animate();
  }, [selectedId, selectedDay, colPx, width, animate, jumpTo]);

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
  const hasOccupancy = !!occupancy && dayKeys.some((k) => occupancy.has(k));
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
            {ev.expectedVisitors != null ? (
              <span className="text-[11px] text-slate-300">
                {t('detail.visitorsValue', { count: nf.format(ev.expectedVisitors) })} {t('hover.visitors')}
              </span>
            ) : ev.ai ? (
              <span className="text-[11px] text-slate-300">
                {formatAiVisitors(ev.ai, nf)} {t('hover.visitors')} ({t('ai.short')})
              </span>
            ) : null}
            {ev.ai && (ev.ai.hotelImpact === 'high' || ev.ai.hotelImpact === 'medium') && (
              <span className={clsx('rounded-full px-2 py-0.5 text-[11px] font-medium', AI_IMPACT_STYLE[ev.ai.hotelImpact])}>
                {t('ai.hotelShort', { impact: t(`ai.impact.${ev.ai.hotelImpact}`) })}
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
    <div
      ref={wrapRef}
      className={clsx(
        'min-w-0 select-none overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        dragging ? 'cursor-grabbing [&_*]:!cursor-grabbing' : 'cursor-grab',
      )}
      onScroll={syncScroll}
      onPointerDown={onPointerDown}
      onClickCapture={(e) => {
        if (!justDragged.current) return;
        e.preventDefault();
        e.stopPropagation();
      }}
      onMouseLeave={() => setHover(null)}
    >
      <div className="relative" style={{ width: totalPx }}>
        {mode !== 'week' && mode !== 'threeWeeks' && (
          <div className="relative h-7 border-b border-sidebar-border/50">
            {monthBlocks.map((m) => (
              <div
                key={m.i}
                className={clsx('absolute inset-y-0', m.i > 0 && 'border-l border-sidebar-border/40')}
                style={{ left: m.i * colPx, width: m.n * colPx }}
              >
                <span className="sticky left-0 block w-fit whitespace-nowrap px-2 pt-1.5 text-xs font-semibold capitalize text-slate-200">
                  {monthFmt.format(m.d)}
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="flex border-b border-sidebar-border/60">
          {dayDates.map((d, i) => {
            const isToday = i === todayIdx;
            return (
              <button
                key={dayKeys[i]}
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
              key={dayKeys[i]}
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
          {todayIdx >= 0 && todayIdx < renderDays && (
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
                  p.e > renderDays - 1 && 'rounded-r-none',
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
                key={`more-${dayKeys[i]}`}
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
                  key={dayKeys[i]}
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
