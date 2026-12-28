/** Photos of the chat go from the panel to the photo page, not through the web page around them. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const out = await build({
  entryPoints: [fileURLToPath(new URL('../src/lib/photos.ts', import.meta.url))],
  bundle: true,
  format: 'esm',
  write: false,
  define: { 'import.meta.env': '{}' },
});
const { openPhotos, takePhotos } = await import(
  `data:text/javascript;base64,${Buffer.from(out.outputFiles[0].contents).toString('base64')}`
);

test('the web page hears that photos are ready, but gets no link', async () => {
  const store = {};
  const heard = [];
  globalThis.chrome = {
    storage: {
      session: {
        set: async (v) => void Object.assign(store, v),
        get: async (k) => (k in store ? { [k]: store[k] } : {}),
        remove: async (k) => void delete store[k],
      },
    },
  };
  globalThis.document = { activeElement: null };
  globalThis.window = { addEventListener() {}, parent: { postMessage: (m) => heard.push(m) } };

  const set = { urls: ['https://s3/a.jpg?sig=1', 'https://s3/b.jpg?sig=2'], videos: [false, false], index: 1, name: 'Anna' };
  await openPhotos(set);
  assert.deepEqual(heard, [{ type: 'prize-panel:photos-open' }]);

  assert.deepEqual(await takePhotos(), set);
  assert.equal(await takePhotos(), undefined, 'handed out once');
});
