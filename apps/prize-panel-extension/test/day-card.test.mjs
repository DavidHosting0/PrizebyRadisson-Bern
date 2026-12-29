/** The card behind the picture next to the greeting, and the look that everybody chooses for themselves. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

process.env.TZ = 'Europe/Zurich';

const load = async (file) => {
  const out = await build({
    entryPoints: [fileURLToPath(new URL(`../src/lib/${file}`, import.meta.url))],
    bundle: true,
    format: 'esm',
    write: false,
    define: { 'import.meta.env': '{}' },
  });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].contents).toString('base64')}`);
};
const { isoWeek, dayOfYear, sunTimes, isDark, nextEvent } = await load('day-info.ts');
const { funDay } = await load('fun-days.ts');
const { dayUi } = await load('day-ui.ts');
const { chooseTheme, loadTheme, loadThemeOf } = await load('theme.ts');

test('calendar week and day of the year', () => {
  assert.equal(isoWeek(new Date(2026, 11, 31)), 53);
  assert.equal(isoWeek(new Date(2027, 0, 3)), 53);
  assert.equal(isoWeek(new Date(2027, 0, 4)), 1);
  assert.equal(dayOfYear(new Date(2026, 0, 1)), 1);
  assert.equal(dayOfYear(new Date(2026, 11, 31)), 365);
  assert.equal(dayOfYear(new Date(2028, 11, 31)), 366);
});

test('the sun in Bern', () => {
  const near = (at, hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    assert.ok(Math.abs(at.getHours() * 60 + at.getMinutes() - h * 60 - m) <= 3, `${at.toTimeString().slice(0, 5)} instead of ${hhmm}`);
  };
  const summer = sunTimes(new Date(2026, 5, 21));
  near(summer.rise, '05:35');
  near(summer.set, '21:29');
  const winter = sunTimes(new Date(2026, 11, 21));
  near(winter.rise, '08:14');
  near(winter.set, '16:43');
  assert.equal(isDark(new Date(2026, 11, 21, 7, 30)), true);
  assert.equal(isDark(new Date(2026, 5, 21, 7, 30)), false);
});

test('the countdown goes to the next date, never to today', () => {
  assert.deepEqual(nextEvent(new Date(2026, 11, 29, 23, 59)), { event: 'newYearsEve', days: 2 });
  assert.deepEqual(nextEvent(new Date(2026, 11, 31, 8)), { event: 'valentine', days: 45 });
  assert.deepEqual(nextEvent(new Date(2026, 2, 28)), { event: 'summer', days: 85 });
  // Fourth Monday in November.
  assert.deepEqual(nextEvent(new Date(2026, 10, 22)), { event: 'onionMarket', days: 1 });
  assert.deepEqual(nextEvent(new Date(2027, 10, 1)), { event: 'onionMarket', days: 21 });
});

test('days of the year: German and English, a gap shows nothing', () => {
  assert.equal(funDay(new Date(2027, 4, 20), true), 'Tag der Jeans');
  assert.equal(funDay(new Date(2027, 4, 20), false), 'Jeans Day');
  assert.equal(funDay(new Date(2028, 1, 29), true), 'Schalttag');
  assert.equal(funDay(new Date(2027, 10, 9), true), undefined);
});

test('the sentences count correctly in every language', () => {
  assert.equal(dayUi('de').until(1, 'newYearsEve'), 'Noch 1 Tag bis Silvester');
  assert.equal(dayUi('pl').daylight(2), 'Jutro o 2 minuty dłużej jasno');
  assert.equal(dayUi('uk').until(5, 'christmas'), 'Ще 5 днів: Святвечір');
  assert.equal(dayUi('de').daylight(-1), 'Morgen 1 Minute kürzer hell');
  for (const locale of ['de', 'en', 'es', 'pl', 'pt', 'tr', 'uk']) {
    const t = dayUi(locale);
    const texts = [t.hour(3), t.week(1, 2, 365), t.aare('7.7'), t.bernese('x'), t.sun('08:00', '16:00'), t.daylight(3), t.until(3, 'summer')];
    for (const text of texts) assert.doesNotMatch(text, /[{}#]|undefined/, `${locale}: ${text}`);
  }
});

test('dark until somebody chooses light; everybody gets their own look back', async () => {
  const store = {};
  globalThis.chrome = {
    storage: {
      local: {
        get: async (key) => (key in store ? { [key]: store[key] } : {}),
        set: (values, done) => {
          Object.assign(store, values);
          done?.();
        },
      },
    },
    runtime: {},
  };
  assert.equal(await loadTheme(), 'dark');
  await chooseTheme('mia', 'light');
  assert.equal(await loadTheme(), 'light');
  await loadThemeOf('tim');
  assert.equal(await loadTheme(), 'dark');
  await loadThemeOf('mia');
  assert.equal(await loadTheme(), 'light');
});
