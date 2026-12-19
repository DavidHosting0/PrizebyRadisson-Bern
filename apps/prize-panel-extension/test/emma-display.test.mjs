/** "Display in EMMA": what is shown and how big, kept in chrome.storage.local. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const out = await build({
  entryPoints: [fileURLToPath(new URL('../src/lib/emma-display.ts', import.meta.url))],
  bundle: true,
  format: 'esm',
  write: false,
  define: { 'import.meta.env': '{}' },
});
const code = Buffer.from(out.outputFiles[0].contents).toString('base64');
let copies = 0;
/** A fresh copy per call, because the module remembers the current settings. */
const load = () => import(`data:text/javascript;base64,${code}#${copies++}`);

/** Browser stand-in: storage with change events, and the <html> element. */
function browser(stored) {
  const store = { ...(stored === undefined ? {} : { emmaDisplay: stored }) };
  const listeners = [];
  const vars = new Map();
  globalThis.chrome = {
    storage: {
      local: {
        get: (keys, cb) => cb(Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]]))),
        set: (values, cb) => {
          Object.assign(store, values);
          for (const l of listeners) l(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { newValue: v }])), 'local');
          cb();
        },
      },
      onChanged: { addListener: (l) => listeners.push(l), removeListener: () => undefined },
    },
  };
  const dataset = {};
  globalThis.document = {
    documentElement: {
      dataset,
      style: { setProperty: (k, v) => vars.set(k, v), removeProperty: (k) => vars.delete(k) },
    },
  };
  return { vars, dataset };
}

test('without a saved setting everything is on at 100 %, and EMMA is left untouched', async () => {
  const m = await load();
  const { vars, dataset } = browser();
  await m.startEmmaDisplay();
  assert.equal(m.EMMA_PLACES.length, 5);
  for (const place of m.EMMA_PLACES) assert.equal(m.emmaShows(place), true, place);
  assert.equal(vars.size, 0);
  assert.deepEqual(dataset, {});
});

test('broken or partial values fall back to "on, 100 %" and stay within the limits', async () => {
  const { parseEmmaDisplay, DEFAULT_EMMA_DISPLAY, isDefaultEmmaDisplay } = await load();
  for (const raw of [null, undefined, 'x', 7, [], { btList: null }, { btList: { show: 'no', size: 'big' } }, { btList: { size: NaN } }]) {
    assert.deepEqual(parseEmmaDisplay(raw), DEFAULT_EMMA_DISPLAY);
  }
  const d = parseEmmaDisplay({ btList: { show: false, size: 999 }, roomList: { size: 1 }, btRooms: { size: 123 }, unknown: { show: false } });
  assert.deepEqual(d.btList, { show: false, size: 160 });
  assert.deepEqual(d.roomList, { show: true, size: 80 });
  assert.deepEqual(d.btRooms, { show: true, size: 120 });
  assert.equal('unknown' in d, false);
  assert.equal(isDefaultEmmaDisplay(d), false);
  assert.equal(isDefaultEmmaDisplay(DEFAULT_EMMA_DISPLAY), true);
});

test('a saved setting counts from the start, a change reaches an open EMMA page at once', async () => {
  const m = await load();
  const { vars, dataset } = browser({ roomList: { show: false, size: 100 }, btList: { show: true, size: 140 }, btRooms: { show: true, size: 80 } });
  await m.startEmmaDisplay();
  assert.equal(m.emmaShows('roomList'), false);
  assert.equal(m.emmaShows('btList'), true);
  assert.deepEqual([...vars], [['--pb-emma-btList', '1.4'], ['--pb-emma-btRooms', '0.8']]);
  assert.equal(dataset.pbEmmaLarge, 'btList'); // smaller ones need no extra room

  let calls = 0;
  m.onEmmaDisplayChange(() => {
    calls += 1;
    assert.equal(m.emmaShows('btList'), false); // already the new state
  });
  await m.saveEmmaDisplay({ ...m.DEFAULT_EMMA_DISPLAY, btList: { show: false, size: 100 } });
  assert.equal(calls, 1);
  assert.equal(m.emmaShows('roomList'), true);
  assert.equal(vars.size, 0);
  assert.equal('pbEmmaLarge' in dataset, false);
});
