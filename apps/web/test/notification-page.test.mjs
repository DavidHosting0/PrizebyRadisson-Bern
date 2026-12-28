/**
 * Which notifications are not announced because the person already has the page open, and
 * that a page announces each notification only once.
 *
 *   npm test -w @housekeeping/web
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const bundle = await build({
  entryPoints: [`${root}/lib/notification-page.ts`],
  bundle: true,
  format: 'esm',
  write: false,
  alias: { '@': root },
});
const { isChatPath, isShownOnPage } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

test('the chat of every area counts as the chat', () => {
  for (const path of ['/r/chat', '/r/m/chat', '/s/chat', '/s/m/chat', '/h/chat', '/t/chat', '/k/chat']) {
    assert.ok(isChatPath(path), path);
  }
  for (const path of ['/r', '/h/requests', '/r/chatter', '/a']) assert.ok(!isChatPath(path), path);
});

test('no message for what the open page shows by itself', () => {
  const chat = { type: 'TEAM_CHAT_MENTION', linkPath: '/r/chat?show=m1' };
  assert.ok(isShownOnPage(chat, '/r/m/chat'));
  assert.ok(!isShownOnPage(chat, '/r'));
  const request = { type: 'SERVICE_REQUEST_CREATED', linkPath: '/s/requests?show=r1' };
  assert.ok(isShownOnPage(request, '/s/requests'));
  assert.ok(isShownOnPage(request, '/s/m/requests'));
  assert.ok(!isShownOnPage(request, '/s'));
  assert.ok(isShownOnPage({ ...request, linkPath: '/s/requests' }, '/s/requests'), 'saved before this version');
});

test('a private message is only not announced where the person sees it', () => {
  const message = { type: 'DIRECT_MESSAGE', linkPath: '/h/chat?with=lena', metadata: { authorId: 'lena' } };
  const chat = (side, personId = null) => ({ side, personId });
  assert.ok(isShownOnPage(message, '/h/chat', chat('private', 'lena')), 'the chat with her is open');
  assert.ok(isShownOnPage(message, '/h/chat', chat('private')), 'the list is open');
  assert.ok(!isShownOnPage(message, '/h/chat', chat('private', 'mark')), 'another chat is open');
  assert.ok(!isShownOnPage(message, '/h/chat', chat('team')), 'the team chat is open');
  assert.ok(!isShownOnPage(message, '/h', chat('team')));
  const mention = { type: 'TEAM_CHAT_MENTION', linkPath: '/h/chat?show=m1' };
  assert.ok(!isShownOnPage(mention, '/h/chat', chat('private', 'mark')), 'nobody sees the team chat there');
});

test('reminders, cancellations and finished requests are always announced', () => {
  for (const type of ['SERVICE_REQUEST_URGENT_OPEN', 'SERVICE_REQUEST_CANCELLED', 'SERVICE_REQUEST_RESOLVED']) {
    assert.ok(!isShownOnPage({ type, linkPath: '/h/requests' }, '/h/requests'), type);
  }
});

test('new damage and found items, except on their own page; announcements have their big window', () => {
  assert.ok(!isShownOnPage({ type: 'DAMAGE_REPORT_CREATED', linkPath: '/t/maintenance' }, '/t/chat'));
  assert.ok(isShownOnPage({ type: 'DAMAGE_REPORT_CREATED', linkPath: '/t/maintenance' }, '/t/maintenance'));
  assert.ok(isShownOnPage({ type: 'LOST_FOUND_CREATED', linkPath: '/r/lost' }, '/r/m/lost'));
  assert.ok(isShownOnPage({ type: 'TEAM_CHAT_ANNOUNCEMENT', linkPath: '/h/chat' }, '/h/requests'));
});

test('only NotificationsRuntime announces, however many bells a page has', () => {
  const users = ['app', 'components', 'lib'].flatMap((dir) =>
    readdirSync(`${root}/${dir}`, { recursive: true })
      .map((f) => `${dir}/${f}`)
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => /useNotificationsRealtime\(\)/.test(readFileSync(`${root}/${f}`, 'utf8'))),
  );
  assert.deepEqual(users.sort(), ['components/notifications/NotificationsRuntime.tsx', 'lib/hooks/useNotificationsRealtime.ts']);
});
