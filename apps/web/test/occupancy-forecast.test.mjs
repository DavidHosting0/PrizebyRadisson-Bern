/**
 * lib/occupancy-forecast.ts: calendar, sums and labels of the Occupancy Forecast page.
 *
 *   npm test -w @housekeeping/web
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../lib/occupancy-forecast.ts', import.meta.url))],
  bundle: true,
  format: 'esm',
  write: false,
});
const {
  addDays,
  availabilityOf,
  clampKey,
  dayKeys,
  daysBetween,
  forecastBounds,
  houseParts,
  isDateKey,
  isWeekend,
  movementScale,
  summarize,
} = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

const day = (date, confirmed, arrivals, departures, blocked = 0) => ({
  date,
  totalRooms: 188,
  confirmed,
  arrivals,
  departures,
  blocked,
  stays: Math.max(0, confirmed - arrivals),
  available: 188 - blocked - confirmed,
  occupancyPercent: Math.round((confirmed / 188) * 100),
});

test('days: over the year, over the clock change, weekends', () => {
  assert.deepEqual(dayKeys('2026-12-30', 4), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.equal(addDays('2027-03-29', -2), '2027-03-27');
  assert.equal(daysBetween('2027-03-27', '2027-03-29'), 2);
  assert.equal(daysBetween('2027-01-01', '2026-12-27'), -5);
  assert.deepEqual(['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'].map(isWeekend), [false, true, true, false]);
});

test('only real days inside the forecast can be opened', () => {
  const bounds = forecastBounds('2026-12-27', 60);
  assert.deepEqual(bounds, { min: '2026-09-28', max: '2027-02-24' });
  assert.equal(clampKey('2027-06-01', bounds), bounds.max);
  assert.equal(clampKey('2020-01-01', bounds), bounds.min);
  assert.equal(clampKey('2027-01-05', bounds), '2027-01-05');
  assert.deepEqual(['2027-01-05', '', '2027-13-01', '5.1.2027'].map(isDateKey), [true, false, false, false]);
});

test('sums and peaks of the period', () => {
  const s = summarize([day('2026-12-27', 100, 40, 50, 4), day('2026-12-28', 120, 60, 40, 4), day('2026-12-29', 90, 60, 90, 4)]);
  assert.equal(s.arrivals, 160);
  assert.equal(s.departures, 180);
  assert.equal(s.occupancyPercent, 55);
  assert.deepEqual(s.fullest, { date: '2026-12-28', value: 64 });
  assert.deepEqual(s.mostArrivals, { date: '2026-12-28', value: 60 }, 'the first of equal days');
  assert.deepEqual(s.mostDepartures, { date: '2026-12-29', value: 90 });
  const empty = summarize([]);
  assert.deepEqual([empty.days, empty.occupancyPercent, empty.fullest], [0, 0, null]);
});

test('bars: one scale for arrivals, departures and stays; the house adds up', () => {
  const d = day('2026-12-27', 100, 40, 50, 4);
  assert.equal(movementScale([d]), 60);
  assert.equal(movementScale([]), 1);
  assert.deepEqual(
    houseParts(d).map((p) => [p.id, p.rooms]),
    [['stays', 60], ['arrivals', 40], ['free', 84], ['blocked', 4]],
  );
  assert.deepEqual(houseParts(day('2027-01-16', 190, 190, 0)).map((p) => p.id), ['arrivals'], 'overbooked');
});

test('full and almost full', () => {
  const at = (available) => availabilityOf({ available, totalRooms: 188 });
  assert.deepEqual([-2, 0, 1, 9, 10, 70].map(at), ['full', 'full', 'nearlyFull', 'nearlyFull', 'open', 'open']);
});
