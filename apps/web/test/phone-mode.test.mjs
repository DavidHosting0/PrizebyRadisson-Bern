/**
 * lib/phone-mode.ts, lib/theme.ts and lib/nav-areas.ts: which page the phone view opens, light or dark
 * on the first paint, and the area a page belongs to.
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
const { THEME_SCRIPT } = await load('lib/theme.ts');
const { findNavArea } = await load('lib/nav-areas.ts');
const { RECEPTION_AREAS } = await load('lib/reception-areas.ts');
const { SUPERVISOR_AREAS } = await load('lib/supervisor-areas.ts');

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

test('light theme: the first paint follows the last choice on this device', () => {
  const paint = (stored) => {
    const document = { documentElement: { dataset: {} } };
    new Function('localStorage', 'document', THEME_SCRIPT)({ getItem: (k) => stored[k] ?? null }, document);
    return document.documentElement.dataset.theme;
  };
  assert.equal(paint({}), undefined);
  assert.equal(paint({ hk_theme_last: 'dark' }), undefined);
  assert.equal(paint({ hk_theme_last: 'light' }), 'light');
});

test('every page of the front office and the supervisor finds its area', () => {
  const area = (path) => findNavArea(path, path.startsWith('/r') ? RECEPTION_AREAS : SUPERVISOR_AREAS, path.slice(0, 2))?.id;
  assert.equal(area('/s'), 'start');
  assert.equal(area('/s/board'), 'board');
  assert.equal(area('/s/room-management/x'), area('/s/room-management'));
  assert.equal(area('/r/bernticket/import'), area('/r/bernticket'));
  assert.equal(area('/s/unknown'), undefined);
});

test('the texts of the phone view exist in every language', () => {
  for (const file of readdirSync(`${root}/messages`)) {
    const m = JSON.parse(readFileSync(`${root}/messages/${file}`, 'utf8'));
    for (const key of ['all', 'open', 'close', 'main', 'tasks']) assert.ok(m.nav.phone[key], `${file} nav.phone.${key}`);
    for (const key of ['themeLightShort', 'themeDarkShort', 'desktopShort']) assert.ok(m.common[key], `${file} common.${key}`);
  }
});
