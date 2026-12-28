/**
 * What the chat page shows stands in its address, so links, the bar at the bottom and "back"
 * all mean the same.
 *
 *   npm test -w @housekeeping/web
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const bundle = await build({
  entryPoints: [`${root}/lib/chat-view.ts`],
  bundle: true,
  format: 'esm',
  write: false,
  plugins: [
    {
      name: 'no-next',
      setup(b) {
        b.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'next', namespace: 'stub' }));
        b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const useSearchParams = () => null' }));
      },
    },
  ],
});
const { readChatView, chatSearch } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);
const read = (search) => readChatView(new URLSearchParams(search));

test('the plain page is the team chat', () => {
  assert.deepEqual(read(''), { side: 'team', personId: null });
  assert.deepEqual(read('show=m1'), { side: 'team', personId: null });
});

test('the address of a side or a person leads back to it', () => {
  assert.equal(chatSearch('team'), '');
  assert.deepEqual(read(chatSearch('private')), { side: 'private', personId: null });
  assert.deepEqual(read(chatSearch('private', 'a&b')), { side: 'private', personId: 'a&b' });
});
