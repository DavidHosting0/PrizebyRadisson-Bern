/**
 * Names and ranges on the review pages, the comparison of the QR codes and the guest page
 * behind them.
 *
 *   npm test -w @housekeeping/web
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

async function load(path) {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL(path, import.meta.url))],
    bundle: true,
    format: 'esm',
    write: false,
  });
  return import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
}

const periods = await load('../lib/review-periods.ts');
const { compareQrCodes } = await load('../components/review-analyzer/qr/qr-compare.ts');
const guest = await load('../lib/guest-review-page.ts');

const names = (key, { number }) => (key === 'week' ? `KW ${number}` : `Q${number}`);

test('ranges end today and start on whole months where it matters', () => {
  assert.deepEqual(periods.presetRange('30d', '2026-03-10'), { from: '2026-02-09', to: '2026-03-10' });
  assert.deepEqual(periods.presetRange('12m', '2026-03-10'), { from: '2025-04-01', to: '2026-03-10' });
  assert.deepEqual(periods.presetRange('6m', '2026-08-31'), { from: '2026-03-01', to: '2026-08-31' });
  assert.deepEqual(periods.presetRange('year', '2026-03-10'), { from: '2026-01-01', to: '2026-03-10' });
  assert.deepEqual(periods.presetRange('all', '2026-03-10'), { to: '2026-03-10' });
});

test('today is the day in Bern, not the day in UTC', () => {
  assert.equal(periods.hotelToday(new Date('2026-07-01T22:30:00Z')), '2026-07-02');
  assert.equal(periods.hotelToday(new Date('2026-12-31T22:30:00Z')), '2026-12-31');
});

test('periods are named the way people say them', () => {
  const week = { start: '2025-12-29', end: '2026-01-04', number: 1, year: 2026 };
  assert.equal(periods.periodTitle(week, 'week', 'de', names), 'KW 1 2026');
  const quarter = { start: '2026-10-01', end: '2026-12-31', number: 4, year: 2026 };
  assert.equal(periods.periodTitle(quarter, 'quarter', 'de', names), 'Q4 2026');
  assert.equal(periods.periodTick(quarter, 'quarter', 'de', names), 'Q4 26');
  const month = { start: '2026-12-01', end: '2026-12-31', number: 12, year: 2026 };
  assert.equal(periods.periodTitle(month, 'month', 'de', names), 'Dezember 2026');
});

test('scores, changes and rates', () => {
  assert.equal(periods.formatScore(8.45, 'de'), '8.5');
  assert.equal(periods.formatScore(null, 'de'), '–');
  assert.equal(periods.formatDelta(0.2, 'de'), '+0.2');
  assert.equal(periods.formatDelta(-0.3, 'de'), '−0.3');
  assert.equal(periods.formatDelta(0, 'de'), '±0');
  assert.equal(periods.formatDelta(null, 'de'), null);
  assert.equal(periods.per100(3, 150), 2);
  assert.equal(periods.per100(3, 0), null);
  assert.equal(periods.per100(3, null), null);
});

test('the score axis shows small changes but never leaves 1–10', () => {
  const [lo, hi] = periods.scoreDomain([8.1, 8.3, null]);
  assert.ok(lo <= 8 && hi >= 8.5 && hi - lo <= 2.5);
  assert.deepEqual(periods.scoreDomain([null]), [6, 10]);
  assert.equal(periods.scoreDomain([10, 9.9])[1], 10);
  assert.equal(periods.scoreDomain([1])[0], 1);
});

const code = (id, placement, material, quantity, scans, bookingClicks) => ({
  id,
  placement,
  material,
  quantity,
  counts: { scans, bookingClicks, googleClicks: 0, contactClicks: 0 },
});
const CODES = [
  code('a', 'CHECKIN', 'TENT', 1, 10, 5),
  code('b', 'ROOM', 'TENT', 100, 50, 10),
  code('c', 'CHECKIN', 'VOUCHER', null, 45, 9),
  code('d', 'BAR', 'TENT', 2, 0, 0),
];

test('codes are compared one by one, by place and by kind', () => {
  assert.deepEqual(compareQrCodes(CODES, 'code').map((r) => r.key), ['b', 'c', 'a', 'd']);
  const place = compareQrCodes(CODES, 'placement');
  assert.deepEqual(place.map((r) => [r.key, r.scans]), [['CHECKIN', 55], ['ROOM', 50], ['BAR', 0]]);
  // One number of pieces is missing at reception: no value instead of a wrong one.
  assert.equal(place[0].perPiece, null);
  assert.equal(place[1].perPiece, 0.5);
  assert.equal(place[2].clickRate, null);
  assert.equal(compareQrCodes(CODES, 'material')[0].bookingClicks, 15);
});

test('the guest page speaks the language of the phone', () => {
  assert.equal(guest.pickGuestLanguage(null, 'fr-CH,fr;q=0.9,de;q=0.8'), 'fr');
  assert.equal(guest.pickGuestLanguage(null, 'ja,it;q=0.5'), 'it');
  assert.equal(guest.pickGuestLanguage('de', 'fr'), 'de');
  assert.equal(guest.pickGuestLanguage('xx', null), 'en');
});

test('the guest page never puts a foreign code into the page', () => {
  const html = guest.renderGuestReviewPage({
    slug: '"><script>alert(1)</script>',
    language: 'de',
    apiBase: 'https://example.com/api/v1',
  });
  assert.ok(!html.includes('alert(1)'));
  assert.ok(html.includes('"slug":""'));
  assert.ok(guest.renderGuestReviewPage({ slug: 'CIAO', language: 'de', apiBase: '' }).includes('"slug":"ciao"'));
});

test('no language promises something for a review', () => {
  const forbidden = /gratis|gutschein|rabatt|geschenk|voucher|drink|discount|gift|cadeau|réduction|omaggio|sconto|buono/i;
  for (const texts of Object.values(guest.GUEST_TEXTS)) {
    for (const text of Object.values(texts)) assert.doesNotMatch(text, forbidden);
  }
});
