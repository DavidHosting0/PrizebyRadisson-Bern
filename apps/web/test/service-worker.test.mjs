/**
 * What a phone does with a push: public/sw.js with a faked phone around it. How the pictures
 * look has to be checked in a browser.
 *
 *   npm test -w @housekeeping/web
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

/** `rich` as on Android, otherwise as on the iPhone. `answer` is the status of the API, null without a network. */
function phone({ rich = true, answer = 200 } = {}) {
  const listeners = {};
  const shown = [];
  const calls = [];
  const opened = [];
  const badges = [];
  const registration = {
    getNotifications: async ({ tag } = {}) => shown.filter((n) => !tag || n.tag === tag),
    showNotification: async (title, options) => {
      if (options.silent && options.vibrate) throw new TypeError('silent notifications must not vibrate');
      const old = rich ? shown.findIndex((n) => n.tag === options.tag) : -1;
      if (old >= 0) shown.splice(old, 1);
      const n = { ...options, title, close: () => shown.splice(shown.indexOf(n), 1) };
      shown.push(n);
    },
  };
  const location = new URL('https://hotel.test/sw.js?api=https%3A%2F%2Fhotel.test%2Fapi%2Fv1');
  vm.runInNewContext(code, {
    URL,
    AbortSignal,
    setTimeout,
    location,
    Notification: rich ? class { get actions() {} } : class {},
    navigator: { setAppBadge: async (n) => void badges.push(n) },
    fetch: async (url, init) => {
      calls.push({ url: String(url), method: init.method, auth: init.headers.Authorization, body: init.body && JSON.parse(init.body) });
      if (answer === null) throw new TypeError('Failed to fetch');
      return { ok: answer < 400, status: answer };
    },
    self: {
      location,
      registration,
      addEventListener: (type, listener) => (listeners[type] = listener),
      clients: { matchAll: async () => [], openWindow: async (url) => void opened.push(url) },
    },
  });
  const fire = async (type, event) => {
    const work = [];
    listeners[type]({ ...event, waitUntil: (p) => work.push(p) });
    await Promise.all(work);
  };
  return {
    shown,
    calls,
    opened,
    badges,
    push: (data) => fire('push', { data: data && { json: () => data } }),
    tap: (n, action = '', reply = null) => fire('notificationclick', { notification: n, action, reply }),
    texts: () => shown.map((n) => [n.title, n.body]),
  };
}

const reply = {
  action: 'reply',
  title: 'Antworten',
  placeholder: 'Nachricht',
  path: '/team-chat/messages',
  body: { replyToId: 'm1' },
  failed: 'Nicht gesendet',
};
const claim = {
  action: 'claim',
  title: 'Übernehmen',
  path: '/service-requests/r1/claim',
  done: 'Übernommen · Zimmer 112',
  gone: 'Diese Anfrage ist nicht mehr offen.',
  failed: 'Hat nicht geklappt.',
};
const chat = (author, body) => ({
  id: `n-${author}`,
  title: `${author} · Team-Chat`,
  body,
  linkPath: '/h/chat?show=m1',
  tag: 'hk-chat',
  icon: '/icons/notifications/chat.png',
  unread: 2,
  token: 'T',
  group: { title: 'Team-Chat · {count} neue Nachrichten', author },
  buttons: [reply],
});
const request = {
  id: 'n1',
  title: 'Dringend · Zimmer 112',
  body: 'Extra Handtücher\nZwei grosse',
  linkPath: '/h/requests?show=r1',
  tag: 'hk-request-r1',
  icon: '/icons/notifications/urgent.png',
  unread: 1,
  token: 'T',
  buttons: [claim],
};

test('several chat messages become one, the newest at the top, also when they come at the same moment', async () => {
  const p = phone();
  await p.push(chat('Tom', 'Hallo'));
  assert.deepEqual(p.texts(), [['Tom · Team-Chat', 'Hallo']]);
  assert.equal(p.shown[0].actions[0].type, 'text');
  await Promise.all([p.push(chat('Sam', 'Danke')), p.push(chat('Jane', 'Bin da'))]);
  assert.deepEqual(p.texts(), [['Team-Chat · 3 neue Nachrichten', 'Jane: Bin da\nSam: Danke\nTom: Hallo']]);
  assert.equal(p.shown[0].actions, undefined);
  for (let i = 0; i < 9; i++) await p.push(chat('Tom', String(i)));
  assert.equal(p.shown[0].title, 'Team-Chat · 12 neue Nachrichten');
  assert.equal(p.shown[0].body.split('\n').length, 5);
  p.shown[0].close();
  await p.push(chat('Sam', 'Neu'));
  assert.deepEqual(p.texts(), [['Sam · Team-Chat', 'Neu']], 'starts again once somebody has seen them');
});

test('several messages of one person in a row name the person only once', async () => {
  const p = phone();
  await p.push(chat('Tom', 'Hallo'));
  await p.push(chat('Tom', '📷 Foto'));
  assert.deepEqual(p.texts(), [['Tom · Team-Chat', '📷 Foto\nHallo']]);
  assert.equal(p.shown[0].actions.length, 1, 'the answer goes to the newest');
  await p.push(chat('Sam', 'Ja'));
  assert.deepEqual(p.texts(), [['Team-Chat · 3 neue Nachrichten', 'Sam: Ja\nTom: 📷 Foto\nTom: Hallo']]);
});

test('the iPhone gets every message on its own, and the number on the icon', async () => {
  const p = phone({ rich: false });
  await p.push({ ...chat('Tom', '📷 Hallo'), person: { picture: '/push/picture?key=a' }, photo: '/push/picture?key=b' });
  await p.push(chat('Sam', 'Danke'));
  assert.deepEqual(p.texts(), [['Tom · Team-Chat', '📷 Hallo'], ['Sam · Team-Chat', 'Danke']]);
  assert.deepEqual(p.calls, [], 'no pictures are loaded that it cannot show');
  assert.deepEqual(p.badges, [2, 2]);
});

test('"Übernehmen" sends the request without opening the app and says what became of it', async () => {
  for (const [answer, title, body] of [
    [201, 'Übernommen · Zimmer 112', request.body],
    [409, request.title, claim.gone],
    [500, request.title, claim.failed],
    [null, request.title, claim.failed],
  ]) {
    const p = phone({ answer });
    await p.push(request);
    await p.tap(p.shown[0], 'claim');
    assert.deepEqual(p.calls, [
      { url: 'https://hotel.test/api/v1/service-requests/r1/claim', method: 'POST', auth: 'Push T', body: {} },
    ]);
    assert.deepEqual(p.texts(), [[title, body]]);
    assert.ok(p.shown[0].silent);
    assert.deepEqual(p.opened, []);
    await p.tap(p.shown[0]);
    assert.deepEqual(p.opened, ['https://hotel.test/h/requests?show=r1']);
  }
});

test('an answer goes to the chat; if it does not arrive, its words are not lost', async () => {
  const sent = phone();
  await sent.push(chat('Tom', 'Hallo'));
  await sent.tap(sent.shown[0], 'reply', 'Komme gleich');
  assert.deepEqual(sent.calls[0].body, { replyToId: 'm1', body: 'Komme gleich' });
  assert.deepEqual(sent.shown, []);

  const lost = phone({ answer: null });
  await lost.push(chat('Tom', 'Hallo'));
  await lost.tap(lost.shown[0], 'reply', 'Komme gleich');
  assert.deepEqual(lost.texts(), [['Nicht gesendet', 'Komme gleich']]);

  const noField = phone();
  await noField.push(chat('Tom', 'Hallo'));
  await noField.tap(noField.shown[0], 'reply');
  assert.deepEqual([noField.calls, noField.opened], [[], ['https://hotel.test/h/chat?show=m1']]);
});

test('a push of the version before, or a broken one, still shows something', async () => {
  for (const rich of [true, false]) {
    const p = phone({ rich });
    await p.push({ title: 'Neue Anfrage', body: 'Kissen', linkPath: '/h/requests', tag: 'a', icon: '/icons/notifications/request.png' });
    await p.push(null);
    assert.deepEqual(p.texts(), [['Neue Anfrage', 'Kissen'], ['PrizeBern', '']]);
    assert.deepEqual(p.badges, []);
  }
});
