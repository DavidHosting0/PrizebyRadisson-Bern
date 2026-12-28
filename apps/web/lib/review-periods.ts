/**
 * Names of days, weeks, months, quarters and years on the review pages, and the ranges behind
 * the buttons "30 days", "12 months" … All dates are plain YYYY-MM-DD keys (no time zone).
 */
import {
  dateTimeFormat,
  intlLocale,
  roundReviewScore,
  type ReviewGranularity,
  type ReviewTimelineBucket,
  type SupportedLocale,
} from '@housekeeping/shared';

export const RANGE_PRESETS = ['30d', '90d', '6m', '12m', 'year', 'all'] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];

/** Range picked when the granularity changes, so that the chart has a sensible number of points. */
export const DEFAULT_PRESET: Record<ReviewGranularity, RangePreset> = {
  day: '30d',
  week: '6m',
  month: '12m',
  quarter: 'all',
  year: 'all',
};

export type DateRange = { from?: string; to?: string };

function toDate(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

function toKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDaysToKey(key: string, days: number): string {
  return toKey(new Date(toDate(key).getTime() + days * 86_400_000));
}

/** Today at the hotel, whatever the clock of the device is set to. */
export function hotelToday(now = new Date()): string {
  return dateTimeFormat('en-CA', {
    timeZone: 'Europe/Zurich',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** "all" has no start: the server then begins with the oldest review. */
export function presetRange(preset: RangePreset, today: string): DateRange {
  const d = toDate(today);
  switch (preset) {
    case '30d':
      return { from: addDaysToKey(today, -29), to: today };
    case '90d':
      return { from: addDaysToKey(today, -89), to: today };
    case '6m': {
      // 31 August goes back to 1 March: February has no 31st, and must not spill over.
      const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 5, 0));
      lastDay.setUTCDate(Math.min(lastDay.getUTCDate(), d.getUTCDate()));
      return { from: addDaysToKey(toKey(lastDay), 1), to: today };
    }
    case '12m':
      // Eleven full months before the running one, so the first month is not cut off.
      return { from: toKey(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 11, 1))), to: today };
    case 'year':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case 'all':
      return { to: today };
  }
}

type NumberedPeriod = Pick<ReviewTimelineBucket, 'start' | 'end' | 'number' | 'year'>;
type PeriodNames = (key: 'week' | 'quarter', values: { number: number }) => string;

function format(locale: SupportedLocale, options: Intl.DateTimeFormatOptions) {
  return dateTimeFormat(intlLocale(locale), { timeZone: 'UTC', ...options });
}

export function dayLabel(key: string, locale: SupportedLocale): string {
  return format(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(toDate(key));
}

/** Day and month for a narrow axis: "22.12.". */
export function dayTick(key: string, locale: SupportedLocale): string {
  return format(locale, { day: 'numeric', month: 'numeric' }).format(toDate(key));
}

export function spanLabel(from: string, to: string, locale: SupportedLocale): string {
  return format(locale, { day: 'numeric', month: 'short', year: 'numeric' }).formatRange(toDate(from), toDate(to));
}

/** Full name for tables and tooltips: "KW 52 2026", "Dezember 2026", "Q4 2026". */
export function periodTitle(
  p: NumberedPeriod,
  granularity: ReviewGranularity,
  locale: SupportedLocale,
  names: PeriodNames,
): string {
  switch (granularity) {
    case 'day':
      return dayLabel(p.start, locale);
    case 'week':
      return `${names('week', { number: p.number })} ${p.year}`;
    case 'month':
      return format(locale, { month: 'long', year: 'numeric' }).format(toDate(p.start));
    case 'quarter':
      return `${names('quarter', { number: p.number })} ${p.year}`;
    case 'year':
      return String(p.year);
  }
}

/** Short name under the chart: "22.12.", "KW 52", "Dez. 26". */
export function periodTick(
  p: NumberedPeriod,
  granularity: ReviewGranularity,
  locale: SupportedLocale,
  names: PeriodNames,
): string {
  switch (granularity) {
    case 'day':
      return dayTick(p.start, locale);
    case 'week':
      return names('week', { number: p.number });
    case 'month':
      return format(locale, { month: 'short', year: '2-digit' }).format(toDate(p.start));
    case 'quarter':
      return `${names('quarter', { number: p.number })} ${String(p.year).slice(2)}`;
    case 'year':
      return String(p.year);
  }
}

/** Scores and rates always show one decimal, so that columns line up. */
export const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };

const scoreFormats = new Map<SupportedLocale, Intl.NumberFormat>();

export function formatScore(score: number | null, locale: SupportedLocale): string {
  if (score == null) return '–';
  let formatter = scoreFormats.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(intlLocale(locale), ONE_DECIMAL);
    scoreFormats.set(locale, formatter);
  }
  return formatter.format(roundReviewScore(score));
}

/** "+0.2", "−0.3", "±0"; null when there is nothing to compare with. */
export function formatDelta(delta: number | null, locale: SupportedLocale): string | null {
  if (delta == null) return null;
  if (delta === 0) return '±0';
  return `${delta > 0 ? '+' : '−'}${formatScore(Math.abs(delta), locale)}`;
}

/** Reviews per 100 departed bookings; null without stay data. */
export function per100(reviewCount: number, departures: number | null | undefined): number | null {
  return departures ? (reviewCount / departures) * 100 : null;
}

/** Tight range of the score axis so that small changes stay visible, always inside 1–10. */
export function scoreDomain(values: Array<number | null | undefined>): [number, number] {
  const nums = values.filter((v): v is number => v != null);
  if (!nums.length) return [6, 10];
  let lo = Math.floor((Math.min(...nums) - 0.2) * 2) / 2;
  let hi = Math.ceil((Math.max(...nums) + 0.2) * 2) / 2;
  if (hi - lo < 1.5) {
    lo -= 0.5;
    hi = Math.max(hi, lo + 1.5);
  }
  return [Math.max(1, lo), Math.min(10, hi)];
}
