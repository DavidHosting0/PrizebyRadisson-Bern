/**
 * One BernTicket per person: the dialog's number of persons includes children
 * and babies. All bookings and names are invented.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

async function loadOData() {
  const out = await build({
    entryPoints: [fileURLToPath(new URL('../src/lib/emma-odata.ts', import.meta.url))],
    bundle: true,
    format: 'esm',
    write: false,
    define: { 'import.meta.env': '{}' },
  });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].contents).toString('base64')}`);
}

test('children and babies count as persons', async () => {
  const { stayDefaultsFromReservation } = await loadOData();
  const pax = (row) =>
    stayDefaultsFromReservation({ ReservationId: '0175792544', MainGuestName: 'Muster, Anna', ...row }, '175792544').pax;
  // As EMMA sends it: TotalPax "0", the guest types with a leading blank.
  assert.equal(pax({ TotalPax: '0', NumPax1: ' 2', NumPax2: ' 1', NumPax3: ' 0', NumPax4: ' 0' }), 3);
  assert.equal(pax({ TotalPax: '0', NumPax1: ' 2', NumPax2: ' 1', NumPax3: ' 1', NumPax4: ' 0' }), 4);
  assert.equal(pax({ TotalPax: '0', NumPax1: ' 2', NumPax2: ' 0' }), 2);
  // A total that leaves out the child does not win.
  assert.equal(pax({ TotalPax: '2', NumPax1: ' 2', NumPax2: ' 1' }), 3);
  assert.equal(pax({ TotalPax: '3' }), 3);
  assert.equal(pax({ TotalPax: '0' }), null);
});
