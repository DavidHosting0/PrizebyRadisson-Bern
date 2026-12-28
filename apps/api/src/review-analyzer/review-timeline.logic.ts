/**
 * Review figures per day, week, month, quarter or year. Pure functions, no Nest and no
 * Prisma, so the numbers on the page can be tested on their own.
 *
 * Every average is the plain mean of the reviews of that period. Periods without a review
 * have no average (null) — never 0, which would drag every curve and comparison down.
 */
import type {
  ReviewBreakdownRow,
  ReviewFigures,
  ReviewGranularity,
  ReviewPeriodCard,
  ReviewScoreBands,
  ReviewScoreGoal,
  ReviewTimeline,
  ReviewTimelineBucket,
  ReviewTopicCount,
} from '@housekeeping/shared';
import { reviewScoreDelta, roundReviewScore } from '@housekeeping/shared';

export type TimelineReview = {
  reviewedAt: Date;
  score: number;
  language?: string | null;
  guestCountry?: string | null;
  travelType?: string | null;
  positiveTopics?: string[];
  negativeTopics?: string[];
};

const DAY_MS = 86_400_000;

export function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function keyToDate(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function addDays(key: string, days: number): string {
  return dateKey(new Date(keyToDate(key).getTime() + days * DAY_MS));
}

/** Calendar date that really exists, e.g. not 2026-02-31. */
export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = keyToDate(value);
  return !Number.isNaN(d.getTime()) && dateKey(d) === value;
}

/** First day of the period a day belongs to (weeks start on Monday). */
export function periodStart(key: string, granularity: ReviewGranularity): string {
  const [y, m] = [key.slice(0, 4), Number(key.slice(5, 7))];
  switch (granularity) {
    case 'day':
      return key;
    case 'week':
      return addDays(key, -((keyToDate(key).getUTCDay() + 6) % 7));
    case 'month':
      return `${key.slice(0, 7)}-01`;
    case 'quarter':
      return `${y}-${String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
    case 'year':
      return `${y}-01-01`;
  }
}

function addMonths(monthStart: string, months: number): string {
  const d = keyToDate(monthStart);
  return dateKey(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1)));
}

/** First day of the following (or, with a negative step, an earlier) period. */
export function shiftPeriod(start: string, granularity: ReviewGranularity, step: number): string {
  switch (granularity) {
    case 'day':
      return addDays(start, step);
    case 'week':
      return addDays(start, step * 7);
    case 'month':
      return addMonths(start, step);
    case 'quarter':
      return addMonths(start, step * 3);
    case 'year':
      return addMonths(start, step * 12);
  }
}

export function isoWeek(key: string): { year: number; week: number } {
  const thursday = keyToDate(addDays(periodStart(key, 'week'), 3));
  const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return {
    year: thursday.getUTCFullYear(),
    week: Math.floor((thursday.getTime() - yearStart) / DAY_MS / 7) + 1,
  };
}

function periodNumber(start: string, granularity: ReviewGranularity): { year: number; number: number } {
  if (granularity === 'week') {
    const { year, week } = isoWeek(start);
    return { year, number: week };
  }
  const year = Number(start.slice(0, 4));
  const month = Number(start.slice(5, 7));
  if (granularity === 'day') return { year, number: Number(start.slice(8, 10)) };
  if (granularity === 'month') return { year, number: month };
  if (granularity === 'quarter') return { year, number: Math.floor((month - 1) / 3) + 1 };
  return { year, number: year };
}

/** Same period one year earlier: same weekday for days, same ISO week number for weeks. */
function yearAgoStart(start: string, granularity: ReviewGranularity): string {
  // 364 days keep the weekday, so a Saturday is compared with a Saturday.
  if (granularity === 'day' || granularity === 'week') return addDays(start, -364);
  return addMonths(start, -12);
}

export function figuresOf(rows: ReadonlyArray<{ score: number }>): ReviewFigures {
  const bands: ReviewScoreBands = { top: 0, middle: 0, low: 0 };
  let sum = 0;
  for (const r of rows) {
    sum += r.score;
    if (r.score >= 9) bands.top++;
    else if (r.score >= 7) bands.middle++;
    else bands.low++;
  }
  return {
    reviewCount: rows.length,
    averageScore: rows.length ? sum / rows.length : null,
    bands,
  };
}

/** Number of reviews per score 1 … 10 (index 0 = score 1). */
export function scoreDistribution(rows: ReadonlyArray<{ score: number }>): number[] {
  const out = new Array<number>(10).fill(0);
  for (const r of rows) {
    const i = Math.min(10, Math.max(1, Math.round(r.score))) - 1;
    out[i]!++;
  }
  return out;
}

function topTopic(rows: TimelineReview[], pick: (r: TimelineReview) => string[] | undefined): ReviewTopicCount | null {
  const counts = new Map<string, number>();
  for (const r of rows) {
    // One review counts once per topic, however often it mentions it.
    for (const name of new Set(pick(r) ?? [])) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  let best: ReviewTopicCount | null = null;
  for (const [name, count] of counts) {
    if (!best || count > best.count || (count === best.count && name < best.name)) best = { name, count };
  }
  return best;
}

export function breakdown(
  rows: TimelineReview[],
  keyOf: (r: TimelineReview) => string | null | undefined,
  limit = 12,
): ReviewBreakdownRow[] {
  const groups = new Map<string, TimelineReview[]>();
  for (const r of rows) {
    const key = keyOf(r)?.trim();
    if (!key) continue;
    const list = groups.get(key);
    if (list) list.push(r);
    else groups.set(key, [r]);
  }
  return [...groups.entries()]
    .map(([key, list]) => ({ key, reviewCount: list.length, averageScore: figuresOf(list).averageScore! }))
    .sort((a, b) => b.reviewCount - a.reviewCount || a.key.localeCompare(b.key))
    .slice(0, limit);
}

function inRange(rows: TimelineReview[], from: string, to: string): TimelineReview[] {
  return rows.filter((r) => {
    const key = dateKey(r.reviewedAt);
    return key >= from && key <= to;
  });
}

export type TimelineInput = {
  /** All reviews from about one year before `from` up to `to` (for the comparisons). */
  reviews: TimelineReview[];
  granularity: ReviewGranularity;
  from: string;
  to: string;
  today: string;
  /** Departures per day, if known. */
  departuresByDay?: ReadonlyMap<string, number>;
};

export function buildTimeline(input: TimelineInput): ReviewTimeline {
  const { granularity, today } = input;
  // Only whole periods: a week that starts before `from` is shown completely.
  const from = periodStart(input.from, granularity);
  const to = input.to > today ? today : input.to;

  const byStart = new Map<string, TimelineReview[]>();
  for (const r of input.reviews) {
    const start = periodStart(dateKey(r.reviewedAt), granularity);
    const list = byStart.get(start);
    if (list) list.push(r);
    else byStart.set(start, [r]);
  }

  const departures = input.departuresByDay;
  const departuresIn = (start: string, end: string): number | null => {
    if (!departures?.size) return null;
    let sum = 0;
    let known = false;
    for (let day = start; day <= end && day <= today; day = addDays(day, 1)) {
      const n = departures.get(day);
      if (n == null) continue;
      sum += n;
      known = true;
    }
    return known ? sum : null;
  };

  const buckets: ReviewTimelineBucket[] = [];
  let lastAverage: number | null = null;
  for (let start = from; start <= to; start = shiftPeriod(start, granularity, 1)) {
    const end = addDays(shiftPeriod(start, granularity, 1), -1);
    const rows = byStart.get(start) ?? [];
    const figures = figuresOf(rows);
    const before = byStart.get(yearAgoStart(start, granularity));
    buckets.push({
      start,
      end,
      ...periodNumber(start, granularity),
      running: end >= today,
      ...figures,
      minScore: rows.length ? Math.min(...rows.map((r) => r.score)) : null,
      maxScore: rows.length ? Math.max(...rows.map((r) => r.score)) : null,
      delta: reviewScoreDelta(figures.averageScore, lastAverage),
      yearAgo: before ? { reviewCount: before.length, averageScore: figuresOf(before).averageScore } : null,
      topPositive: topTopic(rows, (r) => r.positiveTopics),
      topNegative: topTopic(rows, (r) => r.negativeTopics),
      departures: departuresIn(start, end),
    });
    if (figures.averageScore != null) lastAverage = figures.averageScore;
  }

  const end = buckets.length ? (buckets[buckets.length - 1]!.end < today ? buckets[buckets.length - 1]!.end : today) : to;
  const current = inRange(input.reviews, from, end);
  const lengthDays = Math.round((keyToDate(end).getTime() - keyToDate(from).getTime()) / DAY_MS) + 1;
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(from, -lengthDays);
  const previous = inRange(input.reviews, prevFrom, prevTo);
  const oldest = input.reviews.reduce<string | null>((min, r) => {
    const key = dateKey(r.reviewedAt);
    return min == null || key < min ? key : min;
  }, null);

  return {
    granularity,
    from,
    to: end,
    summary: {
      ...figuresOf(current),
      distribution: scoreDistribution(current),
      departures: departuresIn(from, end),
      /** Missing when our data does not reach back that far. */
      previous:
        oldest != null && oldest <= prevFrom && previous.length
          ? { from: prevFrom, to: prevTo, ...figuresOf(previous) }
          : null,
    },
    buckets,
    breakdowns: {
      /** 1 = Monday … 7 = Sunday. */
      weekday: breakdown(current, (r) => String(((r.reviewedAt.getUTCDay() + 6) % 7) + 1), 7).sort((a, b) =>
        a.key.localeCompare(b.key),
      ),
      country: breakdown(current, (r) => r.guestCountry),
      language: breakdown(current, (r) => r.language),
      travelType: breakdown(current, (r) => r.travelType),
    },
  };
}

/** This day / week / month / year next to the one before (up to the same point in time). */
export function buildPeriodCards(reviews: TimelineReview[], today: string): ReviewPeriodCard[] {
  return (['day', 'week', 'month', 'year'] as const).map((granularity) => {
    const start = periodStart(today, granularity);
    const prevStart = shiftPeriod(start, granularity, -1);
    const elapsed = Math.round((keyToDate(today).getTime() - keyToDate(start).getTime()) / DAY_MS);
    const prevEnd = addDays(start, -1);
    // Compare like with like: on a Wednesday, last week also only counts up to Wednesday.
    const prevSamePoint = addDays(prevStart, elapsed);
    const prevTo = prevSamePoint < prevEnd ? prevSamePoint : prevEnd;
    return {
      granularity,
      from: start,
      to: today,
      ...figuresOf(inRange(reviews, start, today)),
      previous: { from: prevStart, to: prevTo, ...figuresOf(inRange(reviews, prevStart, prevTo)) },
    };
  });
}

/**
 * The next tenth above the current average and how many 10-point reviews in a row it takes.
 * Null when the average is already 10 or there are no reviews.
 */
export function nextScoreGoal(rows: ReadonlyArray<{ score: number }>): ReviewScoreGoal | null {
  const { averageScore: avg, reviewCount: n } = figuresOf(rows);
  if (avg == null || n === 0) return null;
  // Shown averages are rounded to one decimal, so x.y5 already reads as the next tenth.
  const shown = roundReviewScore(avg);
  const target = roundReviewScore(shown + 0.1);
  if (target >= 10) return null;
  const threshold = target - 0.05;
  const sum = avg * n;
  return { target, tensNeeded: Math.max(1, Math.ceil((threshold * n - sum) / (10 - threshold) - 1e-9)) };
}
