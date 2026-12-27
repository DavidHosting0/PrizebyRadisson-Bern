import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPeriodCards,
  buildTimeline,
  isDateKey,
  isoWeek,
  nextScoreGoal,
  periodStart,
  scoreDistribution,
  shiftPeriod,
  type TimelineReview,
} from './review-timeline.logic';

const review = (day: string, score: number, extra: Partial<TimelineReview> = {}): TimelineReview => ({
  reviewedAt: new Date(`${day}T00:00:00.000Z`),
  score,
  ...extra,
});

test('periods start on Monday, on the first of the month, quarter and year', () => {
  assert.equal(periodStart('2026-12-27', 'week'), '2026-12-21'); // Sunday
  assert.equal(periodStart('2026-12-21', 'week'), '2026-12-21'); // Monday
  assert.equal(periodStart('2026-12-27', 'month'), '2026-12-01');
  assert.equal(periodStart('2026-12-27', 'quarter'), '2026-10-01');
  assert.equal(periodStart('2026-12-27', 'year'), '2026-01-01');
  assert.equal(shiftPeriod('2026-12-01', 'month', 1), '2027-01-01');
  assert.equal(shiftPeriod('2026-01-01', 'quarter', -1), '2025-10-01');
});

test('ISO weeks at the turn of the year', () => {
  assert.deepEqual(isoWeek('2027-01-01'), { year: 2026, week: 53 });
  assert.deepEqual(isoWeek('2027-01-04'), { year: 2027, week: 1 });
  assert.deepEqual(isoWeek('2024-12-30'), { year: 2025, week: 1 });
});

test('a day without reviews has no average and does not change the comparison', () => {
  const t = buildTimeline({
    reviews: [review('2026-12-01', 8), review('2026-12-01', 10), review('2026-12-03', 7)],
    granularity: 'day',
    from: '2026-12-01',
    to: '2026-12-03',
    today: '2026-12-27',
  });
  assert.deepEqual(t.buckets.map((b) => b.averageScore), [9, null, 7]);
  assert.deepEqual(t.buckets.map((b) => b.delta), [null, null, -2]);
  // Mean of the three reviews, not the mean of the daily means (8).
  assert.ok(Math.abs(t.summary.averageScore! - 25 / 3) < 1e-9);
});

test('weeks and months are always shown completely, the current one is marked as running', () => {
  const t = buildTimeline({
    reviews: [review('2026-12-14', 6), review('2026-12-16', 10), review('2026-12-22', 9)],
    granularity: 'week',
    from: '2026-12-16',
    to: '2026-12-31',
    today: '2026-12-23',
  });
  assert.equal(t.from, '2026-12-14');
  assert.equal(t.to, '2026-12-23');
  assert.deepEqual(
    t.buckets.map((b) => [b.number, b.reviewCount, b.averageScore, b.running]),
    [
      [51, 2, 8, false],
      [52, 1, 9, true],
    ],
  );
});

test('comparison with the same week a year earlier and the previous span', () => {
  const t = buildTimeline({
    reviews: [review('2025-12-15', 6), review('2026-12-07', 7), review('2026-12-14', 9)],
    granularity: 'week',
    from: '2026-12-14',
    to: '2026-12-20',
    today: '2026-12-27',
  });
  assert.deepEqual(t.buckets[0]!.yearAgo, { reviewCount: 1, averageScore: 6 });
  assert.equal(t.summary.previous?.from, '2026-12-07');
  assert.equal(t.summary.previous?.averageScore, 7);
});

test('no comparison with a time our data does not cover', () => {
  const t = buildTimeline({
    reviews: [review('2026-12-14', 9)],
    granularity: 'week',
    from: '2026-12-14',
    to: '2026-12-20',
    today: '2026-12-27',
  });
  assert.equal(t.summary.previous, null);
});

test('departures are added per period and stay empty when unknown', () => {
  const base = { reviews: [review('2026-12-02', 9)], granularity: 'week' as const, from: '2026-11-30', to: '2026-12-13', today: '2026-12-27' };
  const t = buildTimeline({ ...base, departuresByDay: new Map([['2026-11-30', 20], ['2026-12-02', 30]]) });
  assert.deepEqual(t.buckets.map((b) => b.departures), [50, null]);
  assert.equal(buildTimeline(base).buckets[0]!.departures, null);
});

test('topics count once per review; countries are sorted by number of reviews', () => {
  const t = buildTimeline({
    reviews: [
      review('2026-12-01', 9, { guestCountry: 'Schweiz', positiveTopics: ['Lage', 'Lage'], negativeTopics: ['Lärm'] }),
      review('2026-12-01', 7, { guestCountry: 'Schweiz', positiveTopics: ['Personal'] }),
      review('2026-12-01', 8, { guestCountry: 'Italien', positiveTopics: ['Personal'] }),
    ],
    granularity: 'day',
    from: '2026-12-01',
    to: '2026-12-01',
    today: '2026-12-27',
  });
  assert.deepEqual(t.buckets[0]!.topPositive, { name: 'Personal', count: 2 });
  assert.deepEqual(t.buckets[0]!.topNegative, { name: 'Lärm', count: 1 });
  assert.deepEqual(t.breakdowns.country, [
    { key: 'Schweiz', reviewCount: 2, averageScore: 8 },
    { key: 'Italien', reviewCount: 1, averageScore: 8 },
  ]);
});

test('period cards compare up to the same weekday', () => {
  const cards = buildPeriodCards(
    [review('2026-12-14', 8), review('2026-12-20', 2), review('2026-12-22', 10)],
    '2026-12-22',
  );
  const week = cards.find((c) => c.granularity === 'week')!;
  assert.equal(week.averageScore, 10);
  // Sunday's 2 points are after Tuesday, so they are not part of the comparison.
  assert.equal(week.previous.averageScore, 8);
  assert.equal(week.previous.to, '2026-12-15');
});

test('score distribution and next goal', () => {
  assert.deepEqual(scoreDistribution([{ score: 1 }, { score: 10 }, { score: 10 }]), [1, 0, 0, 0, 0, 0, 0, 0, 0, 2]);
  const rows = Array.from({ length: 100 }, () => ({ score: 8 }));
  const goal = nextScoreGoal(rows)!;
  assert.equal(goal.target, 8.1);
  const after = (800 + goal.tensNeeded * 10) / (100 + goal.tensNeeded);
  const before = (800 + (goal.tensNeeded - 1) * 10) / (100 + goal.tensNeeded - 1);
  assert.equal(after.toFixed(1), '8.1');
  assert.equal(before.toFixed(1), '8.0');
  assert.equal(nextScoreGoal([]), null);
});

test('only real calendar dates are accepted', () => {
  assert.equal(isDateKey('2026-02-28'), true);
  assert.equal(isDateKey('2026-02-30'), false);
  assert.equal(isDateKey('2026-2-3'), false);
});
