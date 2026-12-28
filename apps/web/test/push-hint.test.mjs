/**
 * The hint about notifications: closed for a week, each reason for itself.
 *
 *   npm test -w @housekeeping/web
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../lib/push-hint.ts', import.meta.url))],
  bundle: true,
  format: 'esm',
  write: false,
});
const { closeHint, isHintClosed } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

const DAY = 86_400_000;

test('a closed hint comes back after a week, other hints are not affected', () => {
  const saved = new Map();
  globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) };
  const now = Date.parse('2026-12-28T10:00:00Z');
  assert.ok(!isHintClosed('blocked', now));
  closeHint('blocked', now);
  assert.ok(isHintClosed('blocked', now + 6 * DAY));
  assert.ok(!isHintClosed('enable', now));
  assert.ok(!isHintClosed('blocked', now + 7 * DAY));
});

test('without storage the hint is simply shown', () => {
  globalThis.localStorage = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  closeHint('install');
  assert.ok(!isHintClosed('install'));
});
