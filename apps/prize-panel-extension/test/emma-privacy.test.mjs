/**
 * Activation codes only appear on EMMA, and only for the guest they belong to.
 * All bookings and names are invented.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

async function load(file) {
  const out = await build({
    entryPoints: [fileURLToPath(new URL(`../src/lib/${file}`, import.meta.url))],
    bundle: true,
    format: 'esm',
    write: false,
    define: { 'import.meta.env': '{}' },
  });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].contents).toString('base64')}`);
}

test('only Radisson’s EMMA addresses count as EMMA', async () => {
  const { isEmmaPage } = await load('emma-page.ts');
  for (const host of ['emma.rhg.radissonhotels.com', 'EMMA.RHG.RadissonHotels.com', 'emma2.rhg.radissonhotels.com']) {
    assert.equal(isEmmaPage(host), true, host);
  }
  for (const host of [
    'www.radissonhotels.com',
    'radissonhotels.com',
    'emma-radisson.example',
    'radissonhotels.com.evil.example',
    'evilradissonhotels.com',
    'www.booking.com',
    '',
  ]) {
    assert.equal(isEmmaPage(host), false, host);
  }
});

const ticket = (t) => ({ bookingNumber: null, otaNumber: null, status: 'CREATED', platformState: 'CREATED', ...t });

test('a booking only gets its own ticket', async () => {
  const { pickTicketForBooking } = await load('bernticket-api.ts');
  const list = [
    ticket({ id: 'longer', bookingNumber: '9912345678' }),
    ticket({ id: 'longer-at-the-end', bookingNumber: '1234567890' }),
    ticket({ id: 'name-only', guestName: 'Gast 12345678' }),
  ];
  // Before: "longer" was taken for 12345678, and any hit at all when nothing matched.
  assert.equal(pickTicketForBooking(list, '12345678'), null);
  assert.equal(pickTicketForBooking([...list, ticket({ id: 'own', bookingNumber: '12345678' })], '12345678').id, 'own');
  assert.equal(pickTicketForBooking(list, ''), null);
  assert.equal(pickTicketForBooking(list, '000'), null);
});

test('leading zeros, several numbers in the field and the OTA number are recognised', async () => {
  const { pickTicketForBooking } = await load('bernticket-api.ts');
  const pick = (t, n) => pickTicketForBooking([ticket({ id: 'x', ...t })], n)?.id ?? null;
  assert.equal(pick({ bookingNumber: '0012345678' }, '12345678'), 'x');
  assert.equal(pick({ bookingNumber: '12345678' }, '0012345678'), 'x');
  assert.equal(pick({ bookingNumber: ' 12345678 ' }, '12345678'), 'x');
  assert.equal(pick({ bookingNumber: '12345678 / 12345679' }, '12345679'), 'x');
  assert.equal(pick({ bookingNumber: '#12345678' }, '12345678'), 'x');
  assert.equal(pick({ otaNumber: '4455667788' }, '4455667788'), 'x');
});

test('a working ticket comes before a cancelled one, the newest first', async () => {
  const { pickTicketForBooking } = await load('bernticket-api.ts');
  const n = { bookingNumber: '12345678' };
  const cancelled = ticket({ ...n, id: 'cancelled', platformState: 'CANCELLED' });
  const newer = ticket({ ...n, id: 'newer' });
  const older = ticket({ ...n, id: 'older' });
  assert.equal(pickTicketForBooking([cancelled, newer, older], '12345678').id, 'newer');
  assert.equal(pickTicketForBooking([cancelled], '12345678').id, 'cancelled');
});
