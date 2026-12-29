import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WeatherPointDto } from '@housekeeping/shared';
import { parseAare, parseForecast, pickWeather, weatherKind } from './day-info.logic';
import { KeptAnswer } from './kept-answer';

test('every symbol of MET Norway becomes one of our six', () => {
  const kinds: [string, string][] = [
    ['clearsky_night', 'clear'],
    ['fair_day', 'clear'],
    ['partlycloudy_day', 'cloudy'],
    ['cloudy', 'cloudy'],
    ['fog', 'fog'],
    ['lightrainshowers_day', 'rain'],
    ['heavyrain', 'rain'],
    ['sleet', 'snow'],
    ['heavysnow', 'snow'],
    ['rainshowersandthunder_day', 'storm'],
    ['lightssnowshowersandthunder_night', 'storm'],
  ];
  for (const [symbol, kind] of kinds) assert.equal(weatherKind(symbol), kind, symbol);
});

test('a forecast is read, entries without a symbol are left out', () => {
  const entry = (time: string, temp: number, next: object) => ({ time, data: { instant: { details: { air_temperature: temp } }, ...next } });
  const summary = (symbol_code: string) => ({ summary: { symbol_code } });
  const timeseries = [
    entry('2026-12-29T09:00:00Z', -1.6, { next_1_hours: summary('fog'), next_6_hours: summary('cloudy') }),
    entry('2026-12-31T12:00:00Z', 2.4, { next_6_hours: summary('lightsnow') }),
    entry('2027-01-08T00:00:00Z', 1, {}),
  ];
  assert.deepEqual(parseForecast({ properties: { timeseries } }), [
    { at: '2026-12-29T09:00:00Z', kind: 'fog', temp: -2 },
    { at: '2026-12-31T12:00:00Z', kind: 'snow', temp: 2 },
  ]);
  assert.throws(() => parseForecast({}));
});

const hourly = (from: string, hours: number): WeatherPointDto[] =>
  Array.from({ length: hours }, (_, i) => ({
    at: new Date(Date.parse(from) + i * 3_600_000).toISOString(),
    kind: 'cloudy' as const,
    temp: i,
  }));
const times = (points: WeatherPointDto[] | null) => points?.map((p) => p.at.slice(5, 13));

test('now, in three and six hours, and tomorrow at 13:00 in Bern', () => {
  const series = hourly('2026-12-29T08:00:00Z', 48);
  assert.deepEqual(times(pickWeather(series, new Date('2026-12-29T09:59:00Z'))), ['12-29T09', '12-29T12', '12-29T15', '12-30T12']);
  // Half past midnight in Bern: tomorrow is the day that has not begun yet.
  assert.deepEqual(times(pickWeather(series, new Date('2026-12-29T23:30:00Z'))), ['12-29T23', '12-30T02', '12-30T05']);
  assert.deepEqual(times(pickWeather(hourly('2026-07-01T06:00:00Z', 48), new Date('2026-07-01T06:10:00Z'))), ['07-01T06', '07-01T09', '07-01T12', '07-02T11']);
  assert.equal(pickWeather(series, new Date('2027-01-02T09:00:00Z')), null);
});

test('the Aare: one decimal, nothing old', () => {
  const answer = (temp: string) => ({ results: { bindings: [{ temp: { value: temp }, at: { value: '2026-12-29T00:50:00+01:00' } }] } });
  assert.equal(parseAare(answer('7.720'), new Date('2026-12-29T00:10:00Z')), 7.7);
  assert.throws(() => parseAare(answer('7.720'), new Date('2026-12-29T07:00:00Z')));
  assert.throws(() => parseAare({ results: { bindings: [] } }, new Date()));
});

test('a source is asked once for everybody, and its last answer stays for a while when it fails', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  let calls = 0;
  let down = false;
  const errors: string[] = [];
  const answer = new KeptAnswer(
    async () => {
      calls++;
      if (down) throw new Error('down');
      return { value: calls, validUntil: Date.now() + 100 };
    },
    (message) => errors.push(message),
    10,
    500,
  );
  assert.deepEqual(await Promise.all([answer.get(), answer.get()]), [1, 1]);
  assert.equal(calls, 1);
  t.mock.timers.tick(99);
  assert.equal(await answer.get(), 1);
  t.mock.timers.tick(1);
  assert.equal(await answer.get(), 2);
  down = true;
  t.mock.timers.tick(100);
  assert.equal(await answer.get(), 2);
  assert.equal(await answer.get(), 2);
  assert.equal(calls, 3);
  assert.deepEqual(errors, ['down']);
  t.mock.timers.tick(400);
  assert.equal(await answer.get(), null);
});
