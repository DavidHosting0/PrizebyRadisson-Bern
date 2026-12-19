/**
 * lib/socket.ts (with the real lib/api.ts) against a real socket.io server that
 * refuses like the API does. Only localStorage and the refresh request are faked.
 *
 *   npm test -w @housekeeping/web
 */
import { after, afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Server } from 'socket.io';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

const store = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => void store.set(k, v),
  removeItem: (k) => void store.delete(k),
};

/** Tokens the server accepts right now. */
const valid = new Set();
let refreshes = 0;
let refreshWorks = true;
let refuseWith = null;

const http = createServer((req, res) => {
  // POST /api/v1/auth/refresh
  refreshes++;
  if (!refreshWorks) return void res.writeHead(401).end('{}');
  const token = `fresh-${refreshes}`;
  valid.add(token);
  res.writeHead(201, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ accessToken: token, refreshToken: `r-${refreshes}` }));
});
const operations = new Server(http).of('/operations');
const handshakes = [];
operations.use((c, next) => {
  handshakes.push(c.handshake.auth.token);
  if (refuseWith) return next(new Error(refuseWith));
  next(valid.has(c.handshake.auth.token) ? undefined : new Error('unauthorized'));
});
http.listen(0, '127.0.0.1');
await once(http, 'listening');
const apiUrl = `http://127.0.0.1:${http.address().port}/api/v1`;

/** A fresh copy of the module per test, like a newly opened tab. */
const bundle = await build({
  entryPoints: [here('../lib/socket.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  external: ['socket.io-client'],
  define: { 'process.env.NEXT_PUBLIC_API_URL': JSON.stringify(apiUrl) },
  write: false,
});
function openTab() {
  const module = { exports: {} };
  new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(
    module,
    module.exports,
    createRequire(import.meta.url),
  );
  return module.exports;
}

let tab;
const token = () => localStorage.getItem('accessToken');
const connected = (s) => (s.connected ? Promise.resolve() : once(s, 'connect'));
/** Waits for the next event with this name and returns its payload. */
const next = async (s, event) => (await once(s, event))[0];

beforeEach(() => {
  store.clear();
  valid.clear();
  valid.add('good');
  handshakes.length = 0;
  refreshes = 0;
  refreshWorks = true;
  refuseWith = null;
  tab = openTab();
  store.set('accessToken', 'good');
  store.set('refreshToken', 'r-0');
});
afterEach(() => tab.disconnectSocket());
after(() => {
  operations.server.close();
});

test('signed in: connects once and shares the connection', async () => {
  const s = tab.getSocket(token());
  assert.equal(tab.getSocket(token()), s);
  await connected(s);
  const got = next(s, 'room.status_updated');
  operations.emit('room.status_updated', { id: 'r1' });
  assert.deepEqual(await got, { id: 'r1' });
  assert.deepEqual(handshakes, ['good']);
});

test('not signed in: no connection at all', () => {
  store.clear();
  assert.equal(tab.getSocket(token()), null);
  assert.equal(handshakes.length, 0);
});

test('expired token: gets a new one and connects by itself', async () => {
  store.set('accessToken', 'expired');
  await connected(tab.getSocket(token()));
  assert.deepEqual(handshakes, ['expired', 'fresh-1']);
  assert.equal(refreshes, 1);
});

test('token refreshed elsewhere meanwhile: uses it without another refresh', async () => {
  store.set('accessToken', 'expired');
  const s = tab.getSocket(token());
  await once(s, 'connect_error');
  store.set('accessToken', 'good');
  await connected(s);
  assert.equal(refreshes, 0);
});

test('listeners keep working after a token refresh and a dropped connection', async () => {
  const s = tab.getSocket(token());
  await connected(s);
  const got = [];
  s.on('room.status_updated', (p) => got.push(p.id));
  // 15 minutes later: another page asks for the connection with the new token, the old one is expired.
  valid.delete('good');
  valid.add('newer');
  store.set('accessToken', 'newer');
  assert.equal(tab.getSocket(token()), s);
  const again = once(s, 'connect');
  for (const c of operations.sockets.values()) c.conn.close();
  await again;
  const arrived = once(s, 'room.status_updated');
  operations.emit('room.status_updated', { id: 'r2' });
  await arrived;
  assert.deepEqual(got, ['r2']);
  assert.deepEqual(handshakes, ['good', 'newer']);
});

test('server has a problem: keeps the login and tries again', async () => {
  refuseWith = 'unavailable';
  const s = tab.getSocket(token());
  await once(s, 'connect_error');
  refuseWith = null;
  await connected(s);
  assert.equal(refreshes, 0);
  assert.equal(token(), 'good');
});

test('session ended by the server: offline, and attempts get rarer instead of looping', async () => {
  const s = tab.getSocket(token());
  await connected(s);
  valid.clear();
  refreshWorks = false;
  const cut = once(s, 'disconnect');
  operations.disconnectSockets(true);
  await cut;
  await new Promise((r) => setTimeout(r, 4_000)); // attempts after 1 s and 3 s, the next one after 7 s
  assert.equal(s.connected, false);
  assert.ok(handshakes.length <= 4, `${handshakes.length} attempts`);
});

test('logout: disconnected, no more attempts; the next login connects as the new person', async () => {
  const s = tab.getSocket(token());
  await connected(s);
  store.clear();
  tab.disconnectSocket();
  assert.equal(s.connected, false);
  await new Promise((r) => setTimeout(r, 1_500));
  assert.deepEqual(handshakes, ['good']);
  valid.add('other-person');
  store.set('accessToken', 'other-person');
  await connected(tab.getSocket(token()));
  assert.deepEqual(handshakes, ['good', 'other-person']);
});
