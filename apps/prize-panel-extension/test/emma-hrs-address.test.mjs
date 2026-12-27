/** Billing address from HRS, read from the EMMA reservation. All data is invented. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const out = await build({
  entryPoints: [fileURLToPath(new URL('../src/lib/emma-odata.ts', import.meta.url))],
  bundle: true,
  format: 'esm',
  write: false,
  define: { 'import.meta.env': '{}' },
  alias: { '@housekeeping/shared': fileURLToPath(new URL('../../../packages/shared/src/index.ts', import.meta.url)) },
});
const { fetchEmmaHrsAddress } = await import(
  `data:text/javascript;base64,${Buffer.from(out.outputFiles[0].contents).toString('base64')}`
);

const ADDRESS = 'Beispiel AG, Musterweg 1, Bern, Swiss Confederation Switzerland, 3011';

/** EMMA stand-in: answers with `reply(url)`; collects the requested addresses. */
function emma(reply) {
  const urls = [];
  const location = { hostname: 'emma.rhg.radissonhotels.com', host: 'emma.rhg.radissonhotels.com', origin: 'https://emma.rhg.radissonhotels.com' };
  globalThis.location = location;
  globalThis.window = { location, setTimeout, clearTimeout };
  globalThis.fetch = async (url) => {
    urls.push(url);
    const { status = 200, row } = reply(url);
    return { ok: status === 200, status, json: async () => ({ d: row }) };
  };
  return urls;
}

test('reads only the fields it needs and returns the address line by line', async () => {
  const urls = emma(() => ({ row: { ReservationId: '0012345678', MainClientName: 'HRS PAY GMBH', TMS4CRemark: ADDRESS } }));
  assert.deepEqual((await fetchEmmaHrsAddress('12345678')).lines, ['Beispiel AG', 'Musterweg 1', '3011 Bern', 'Schweiz']);
  assert.equal(urls.length, 1);
  assert.match(decodeURIComponent(urls[0]), /ReservationId='0012345678'.*\$select=ReservationId,MainClientName,TMS4CRemark$/);
});

test('null = no address, undefined = EMMA did not answer', async () => {
  emma(() => ({ row: { ReservationId: '0012345678', MainClientName: 'BOOKING.COM', TMS4CRemark: 'Genius booking' } }));
  assert.equal(await fetchEmmaHrsAddress('12345678'), null);
  emma(() => ({ row: { ReservationId: '0099999999', MainClientName: 'HRS PAY GMBH', TMS4CRemark: ADDRESS } }));
  assert.equal(await fetchEmmaHrsAddress('12345678'), null, 'another reservation');
  emma(() => ({ status: 404 }));
  assert.equal(await fetchEmmaHrsAddress('12345678'), null);
  emma(() => ({ status: 503 }));
  assert.equal(await fetchEmmaHrsAddress('12345678'), undefined);
  // $select refused: the whole entity is read instead.
  const urls = emma((url) => (url.includes('select') ? { status: 400 } : { row: { ReservationId: '0012345678', MainClientName: 'HRS PAY', TMS4CRemark: ADDRESS } }));
  assert.equal((await fetchEmmaHrsAddress('12345678')).lines[2], '3011 Bern');
  assert.equal(urls.length, 2);
});
