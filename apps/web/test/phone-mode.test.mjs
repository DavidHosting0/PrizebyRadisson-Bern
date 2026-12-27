/**
 * lib/phone-mode.ts and lib/theme.ts: which page the phone view opens, and where it has a light theme.
 *
 *   npm test -w @housekeeping/web
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));

async function load(file) {
  const bundle = await build({
    entryPoints: [`${root}/${file}`],
    bundle: true,
    format: 'esm',
    write: false,
    alias: { '@': root },
  });
  return import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
}

const { getPhoneHome, getStartPath, toDesktopPath, toPhonePath } = await load('lib/phone-mode.ts');
const { hasLightTheme, THEME_SCRIPT } = await load('lib/theme.ts');

/** All pages of an area as paths; `[id]` becomes `x`. */
function pagesOf(area) {
  return readdirSync(`${root}/app/${area}`, { recursive: true })
    .map(String)
    .filter((f) => /(^|\/)page\.tsx$/.test(f))
    .map((f) => `/${area}/${f}`.replace(/\/page\.tsx$/, '').replace(/\[[^\]]+\]/g, 'x'));
}
const PAGES = [...pagesOf('r'), ...pagesOf('s')];
const isPhonePage = (path) => /^\/[rs]\/m(\/|$)/.test(path);

test('every page opens in both views without going back and forth', () => {
  assert.ok(PAGES.length > 50);
  for (const page of PAGES) {
    const phone = toPhonePath(page);
    assert.ok(PAGES.includes(phone), `${page} → ${phone}`);
    assert.equal(toPhonePath(phone), phone);
    const desktop = toDesktopPath(page);
    assert.ok(PAGES.includes(desktop) && !isPhonePage(desktop), `${page} → ${desktop}`);
    assert.equal(toDesktopPath(desktop), desktop);
  }
});

test('only pages with a phone version change', () => {
  const changed = PAGES.filter((p) => toPhonePath(p) !== p).map((p) => `${p} ${toPhonePath(p)}`);
  assert.deepEqual(changed.sort(), [
    '/r/chat /r/m/chat',
    '/r/lost /r/m/lost',
    '/r/requests /r/m/requests',
    '/r/rooms /r/m/rooms',
    '/s/chat /s/m/chat',
    '/s/open-tasks /s/m/tasks',
    '/s/requests /s/m/requests',
  ]);
  assert.equal(toDesktopPath('/s/m/rack'), '/s/floor-plan');
  assert.equal(toDesktopPath('/s/m/room/x'), '/s');
  assert.equal(toDesktopPath('/r/monitor-map'), '/r/monitor-map');
});

test('the app opens on the first tab in the phone view', () => {
  const user = (role, permissions) => ({ role, permissions });
  const store = new Map();
  globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null } };
  const reception = user('RECEPTION', ['SERVICE_REQUEST_READ', 'ROOMS_READ']);
  const supervisor = user('SUPERVISOR', ['SERVICE_REQUEST_READ']);
  assert.equal(getStartPath(reception), '/r');
  assert.equal(getStartPath(supervisor), '/s');
  store.set('hk_reception_mobile_ui', '1');
  store.set('hk_supervisor_mobile_ui', '1');
  assert.equal(getStartPath(reception), '/r/m/requests');
  assert.equal(getStartPath(supervisor), '/s/m');
  assert.equal(getStartPath(null), '/login');
  assert.equal(getPhoneHome(user('RECEPTION', ['ROOMS_READ']), 'reception'), '/r/m/rooms');
  delete globalThis.window;
});

test('light theme: front office always, supervisor only in the phone view', () => {
  assert.equal(hasLightTheme('/r/arrivals', false), true);
  assert.equal(hasLightTheme('/s/board', false), false);
  assert.equal(hasLightTheme('/s/board', true), true);
  assert.equal(hasLightTheme('/h', true), false);

  // The script for the first paint has to decide the same way.
  const paint = (pathname, stored) => {
    const document = { documentElement: { dataset: {} } };
    new Function('location', 'localStorage', 'document', THEME_SCRIPT)(
      { pathname },
      { getItem: (k) => stored[k] ?? null },
      document,
    );
    return document.documentElement.dataset.theme;
  };
  const light = { hk_theme_last: 'light' };
  assert.equal(paint('/r', light), 'light');
  assert.equal(paint('/r', {}), undefined);
  assert.equal(paint('/s/m', light), undefined);
  assert.equal(paint('/s/m', { ...light, hk_supervisor_mobile_ui: '1' }), 'light');
  assert.equal(paint('/h', { ...light, hk_supervisor_mobile_ui: '1' }), undefined);
});

test('the texts of the phone view exist in every language', () => {
  for (const file of readdirSync(`${root}/messages`)) {
    const m = JSON.parse(readFileSync(`${root}/messages/${file}`, 'utf8'));
    for (const key of ['all', 'open', 'close', 'main', 'tasks']) assert.ok(m.nav.phone[key], `${file} nav.phone.${key}`);
    for (const key of ['themeLightShort', 'themeDarkShort', 'desktopShort']) assert.ok(m.common[key], `${file} common.${key}`);
  }
});
