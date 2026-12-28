/**
 * What the bell and the messages on the screen say.
 *
 *   npm test -w @housekeeping/web
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { createTranslator } from 'next-intl';

const root = fileURLToPath(new URL('..', import.meta.url));
const bundle = await build({
  entryPoints: [`${root}/lib/notification-text.ts`],
  bundle: true,
  format: 'esm',
  write: false,
  alias: { '@': root },
});
const { resolveNotificationText } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

/** The texts in `locale`, reached the same way as in lib/hooks/useNotificationText.ts. */
function texts(locale) {
  const messages = JSON.parse(readFileSync(`${root}/messages/${locale}.json`, 'utf8'));
  const t = createTranslator({ locale, messages });
  const full = (key) => (key.includes('.') ? key : `notifications.${key}`);
  return Object.assign((key, params) => t(full(key), params), { has: (key) => t.has(full(key)) });
}

const saved = {
  title: 'Dringende Anfrage · Zimmer 112',
  body: 'Extra Handtücher\nZwei {grosse} <b>bitte</b>',
  metadata: {
    messageKey: 'requestNewUrgent',
    messageParams: { roomNumber: '112' },
    bodyKey: 'requestTextNote',
    bodyParams: { typeLabel: 'Extra Handtücher', typeKey: 'towels', note: 'Zwei {grosse} <b>bitte</b>' },
  },
};

test('a notification follows the language of the page, the words of a person stay as they are', () => {
  assert.deepEqual(resolveNotificationText(saved, texts('de')), { title: saved.title, body: saved.body });
  assert.deepEqual(resolveNotificationText(saved, texts('en')), {
    title: 'Urgent request · Room 112',
    body: 'Extra Towels\nZwei {grosse} <b>bitte</b>',
  });
});

test('a damage names its kind in the language of the page', () => {
  const damage = {
    title: '',
    body: '',
    metadata: {
      messageKey: 'damageNew',
      messageParams: { roomNumber: '204' },
      bodyKey: 'damageText',
      bodyParams: { damageType: 'Bad', damageTypeKey: 'BATHROOM', text: 'Dusche tropft' },
    },
  };
  assert.deepEqual(resolveNotificationText(damage, texts('pl')), {
    title: 'Nowe uszkodzenie · Pokój 204',
    body: 'Łazienka: Dusche tropft',
  });
});

test('entries saved by another version show the text they were saved with, never a key', () => {
  const old = { title: 'Neue Anfrage — Zimmer 112: Extra Handtücher', body: 'Dringend' };
  const metadata = { messageKey: 'serviceRequestCreated', messageParams: { roomNumber: '112' }, bodyKey: 'priorityUrgent' };
  assert.deepEqual(resolveNotificationText({ ...old, metadata }, texts('en')), old);
  assert.deepEqual(resolveNotificationText({ ...old, metadata: null }, texts('en')), old);
  const newBody = { messageKey: 'requestNew', messageParams: { roomNumber: '112' }, bodyKey: 'ofALaterVersion' };
  assert.deepEqual(resolveNotificationText({ ...old, metadata: newBody }, texts('en')), old);
});
