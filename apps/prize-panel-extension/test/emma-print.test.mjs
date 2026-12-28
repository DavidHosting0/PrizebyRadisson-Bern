/** Print button in EMMA: for which address it shows, and which printer a click uses. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const load = async (file) => {
  const out = await build({
    entryPoints: [fileURLToPath(new URL(`../src/lib/${file}`, import.meta.url))],
    bundle: true,
    format: 'esm',
    write: false,
    define: { 'import.meta.env': '{}' },
  });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].contents).toString('base64')}`);
};
const { reservationInAddress } = await load('emma-address.ts');
const { printErrorText, printerForClick } = await load('print-api.ts');

const EMMA = 'https://emma.rhg.radissonhotels.com/sap/bc/ui2/flp?sap-client=100#';

test('the button belongs to the one reservation the address names', () => {
  for (const hash of [
    "TMSRsrvs-checkin&/CheckInDetail(HotelId='CHBRNPR',ReservationId='0175000001')",
    'TMSRsrvs-display?HotelId=CHBRNPR&ReservationId=0175000001',
    'TMSRsrvs-display?ReservationId=175000001',
    'TMSRsrvs-checkin&/CheckInDetail(HotelId=%27CHBRNPR%27,ReservationId=%270175000001%27)',
    "TMSRsrvs-display&/R(ReservationId='0175000001')/Guests(ReservationId='0175000001',GuestId='01')",
  ]) {
    assert.equal(reservationInAddress(EMMA + hash), '175000001', hash);
  }
});

test('no button in lists, room status and other windows, or when it is not clear whose card it is', () => {
  for (const hash of [
    '',
    'Shell-home',
    'TMSRsrvs-checkin&/CheckInList',
    'TMSRoom-status?RoomId=0412',
    'TMSRsrvs-search?ArrivalDate=20261227&Company=175000001',
    // Another hotel: the server only knows Bern.
    "TMSRsrvs-checkin&/CheckInDetail(HotelId='DEHAMXX',ReservationId='0175000001')",
    // Two reservations at once.
    "TMSRsrvs-merge?ReservationId=0175000001&Target(ReservationId='0175000002')",
    // Not a number yet (new reservation), or not one of EMMA's.
    "TMSRsrvs-create?ReservationId=''",
    'TMSRsrvs-display?ReservationId=0000000000',
    'TMSRsrvs-display?ReservationId=12345678901234',
    '%E0%A4%A',
  ]) {
    assert.equal(reservationInAddress(EMMA + hash), null, hash);
  }
});

test('a click uses the printer of last time, or the only one; otherwise the person chooses', () => {
  const a = { id: 'a', name: 'Rezeption', available: true, problem: null };
  const b = { id: 'b', name: 'Back Office', available: true, problem: null };
  assert.equal(printerForClick([a, b], 'b'), b);
  assert.equal(printerForClick([a, b], null), null);
  assert.equal(printerForClick([a, b], 'removed'), null);
  assert.equal(printerForClick([a], 'removed'), a);
  assert.equal(printerForClick([], 'a'), null);
});

test("the server's own words are shown, but no technical noise", () => {
  const body = { statusCode: 409, message: 'Der Druck-PC ist offline. Es wurde nichts gedruckt.' };
  assert.equal(printErrorText(new Error(JSON.stringify(body))), body.message);
  assert.equal(printErrorText(new TypeError('Failed to fetch')), null);
  assert.equal(printErrorText(new Error('<html>502 Bad Gateway</html>')), null);
});
