/** Calendar helpers for the Event-Radar. Days are local calendar days (the hotel runs on Zurich time). */

export type RangeMode = 'week' | 'threeWeeks' | 'month' | 'quarter';

export const RANGE_MODES: RangeMode[] = ['week', 'threeWeeks', 'month', 'quarter'];

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Whole calendar days from a to b (DST-safe). */
export function dayDiff(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / 86_400_000);
}

export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function startOfWeek(d: Date): Date {
  const day = (d.getDay() + 6) % 7; // Monday = 0
  return addDays(startOfDay(d), -day);
}

/** First day and number of days shown for a mode around an anchor date. */
export function rangeFor(mode: RangeMode, anchor: Date): { start: Date; days: number } {
  switch (mode) {
    case 'week':
      return { start: startOfWeek(anchor), days: 7 };
    case 'threeWeeks':
      return { start: startOfWeek(anchor), days: 21 };
    case 'month': {
      const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
      return { start, days: dayDiff(start, new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1)) };
    }
    case 'quarter': {
      const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
      return { start, days: dayDiff(start, new Date(anchor.getFullYear(), anchor.getMonth() + 3, 1)) };
    }
  }
}

/** Anchor moved one page forward (+1) or back (-1). */
export function shiftAnchor(mode: RangeMode, anchor: Date, dir: 1 | -1): Date {
  switch (mode) {
    case 'week':
      return addDays(anchor, 7 * dir);
    case 'threeWeeks':
      return addDays(anchor, 21 * dir);
    case 'month':
      return new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1);
    case 'quarter':
      return new Date(anchor.getFullYear(), anchor.getMonth() + 3 * dir, 1);
  }
}

/** True when d is where a page of this mode starts (the arrows land there; panning can leave it). */
export function isPageStart(mode: RangeMode, d: Date): boolean {
  return dayDiff(rangeFor(mode, d).start, d) === 0;
}

/**
 * Days the timeline keeps ready on each side of what is visible, so dragging and the mouse wheel
 * move smoothly. Kept smaller for the quarter so the data window stays within the API limit.
 */
export function panBufferDays(mode: RangeMode, days: number): number {
  return mode === 'quarter' ? 46 : Math.max(days, 14);
}

/**
 * Dates to load for a view: the visible days plus twice the pan buffer on each side, widened to
 * whole months so the request only changes when panning crosses a month.
 */
export function dataWindow(mode: RangeMode, start: Date, days: number): { from: Date; to: Date } {
  const buffer = panBufferDays(mode, days);
  const a = addDays(start, -2 * buffer);
  const b = addDays(start, days + 2 * buffer);
  return {
    from: new Date(a.getFullYear(), a.getMonth(), 1),
    to: new Date(b.getFullYear(), b.getMonth() + 1, 0),
  };
}

/** Minimum width of one day column in px, so bars stay readable. */
export const MIN_COL_PX: Record<RangeMode, number> = {
  week: 110,
  threeWeeks: 48,
  month: 38,
  quarter: 16,
};

export function isWeekend(d: Date): boolean {
  return d.getDay() === 0 || d.getDay() === 6;
}
