import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFArray, PDFDocument, PDFName } from 'pdf-lib';
import {
  DEFAULT_REVIEW_QR_SETTINGS,
  REVIEW_QR_MATERIALS,
  REVIEW_QR_PLACEMENTS,
  REVIEW_QR_SLUG_MAX,
} from '@housekeeping/shared';
import {
  addCount,
  cleanHttpsUrl,
  EMPTY_COUNTS,
  EventLimiter,
  eventsPerWeek,
  isSlug,
  parseQrSettings,
  qrUrl,
  randomSlug,
} from './review-qr.logic';
import { A7, qrMatrix, renderReviewPrint, TENT } from './print/review-print';
import { VOUCHER } from './print/print-texts';

const mm = (points: number) => Math.round((points / 72) * 254) / 10;

test('scans and clicks per week, empty weeks included', () => {
  const weeks = eventsPerWeek(
    [
      { kind: 'SCAN', day: '2026-12-07' },
      { kind: 'SCAN', day: '2026-12-13' },
      { kind: 'BOOKING_CLICK', day: '2026-12-13' },
      { kind: 'SCAN', day: '2026-12-21' },
    ],
    '2026-12-09',
    '2026-12-23',
  );
  assert.deepEqual(weeks, [
    { start: '2026-12-07', scans: 2, bookingClicks: 1 },
    { start: '2026-12-14', scans: 0, bookingClicks: 0 },
    { start: '2026-12-21', scans: 1, bookingClicks: 0 },
  ]);
});

test('counting does not change the shared empty value', () => {
  assert.equal(addCount(addCount(EMPTY_COUNTS, 'SCAN'), 'SCAN').scans, 2);
  assert.equal(EMPTY_COUNTS.scans, 0);
});

test('generated addresses are short, valid and free of look-alikes', () => {
  for (let i = 0; i < 200; i++) {
    const slug = randomSlug();
    assert.ok(isSlug(slug), slug);
    assert.doesNotMatch(slug, /[01ilo]/);
  }
  assert.equal(isSlug('Zimmer'), false);
  assert.equal(isSlug('a/../b'), false);
});

test('broken or unsafe links in the settings fall back to the defaults', () => {
  assert.equal(cleanHttpsUrl('javascript:alert(1)'), null);
  assert.equal(cleanHttpsUrl('http://prizebern.com'), null);
  assert.equal(cleanHttpsUrl(' https://prizebern.com/ '), 'https://prizebern.com');
  assert.deepEqual(parseQrSettings(null), DEFAULT_REVIEW_QR_SETTINGS);
  assert.equal(parseQrSettings({ bookingReviewUrl: 'nonsense' }).bookingReviewUrl, DEFAULT_REVIEW_QR_SETTINGS.bookingReviewUrl);
  assert.equal(parseQrSettings({ googleReviewUrl: '' }).googleReviewUrl, '');
});

test('the limiter stops a flood but not a full hotel on one Wi-Fi address', () => {
  const limiter = new EventLimiter();
  for (let i = 0; i < 200; i++) assert.equal(limiter.allow('a', 0), true);
  assert.equal(limiter.allow('a', 0), false);
  assert.equal(limiter.allow('b', 0), true);
  assert.equal(limiter.allow('a', 10 * 60_000), true);
});

test('the longest printed address still gives a coarse code (29 × 29)', () => {
  const url = qrUrl(DEFAULT_REVIEW_QR_SETTINGS, 'w'.repeat(REVIEW_QR_SLUG_MAX));
  assert.equal(qrMatrix(url).length, 29);
});

test('the voucher never ties the drink to a review (Booking.com forbids it)', () => {
  assert.match(VOUCHER.terms.de, /hängt nicht von einer Bewertung ab/);
  assert.match(VOUCHER.terms.en, /does not depend on a review/);
});

test('every place and material gives print files in the right size', async () => {
  const size = {
    CARD_A7: { width: A7.width, height: A7.height, shopPages: 2 },
    VOUCHER: { width: A7.height, height: A7.width, shopPages: 2 },
    TENT: { width: TENT.width, height: TENT.face * 2 + TENT.base + TENT.tab, shopPages: 2 },
  };
  for (const placement of REVIEW_QR_PLACEMENTS) {
    for (const material of REVIEW_QR_MATERIALS) {
      const job = {
        name: 'Test',
        placement,
        material,
        url: 'https://prizebern.com/q/zimmer',
        voucherOffer: { de: '1 Getränk an der Bar', en: '1 drink at the bar' },
      };
      const shop = await PDFDocument.load(await renderReviewPrint(job, 'shop'));
      const expected = size[material];
      // A text that runs off a page would silently add pages.
      assert.equal(shop.getPageCount(), expected.shopPages, `${placement} ${material}`);
      const page = shop.getPage(0);
      assert.deepEqual([mm(page.getWidth()), mm(page.getHeight())], [expected.width + 6, expected.height + 6]);
      const trim = page.node.lookup(PDFName.of('TrimBox'), PDFArray).asRectangle();
      assert.deepEqual([mm(trim.width), mm(trim.height)], [expected.width, expected.height]);

      const office = await PDFDocument.load(await renderReviewPrint(job, 'office'));
      assert.equal(office.getPageCount(), material === 'TENT' ? 1 : 2);
      const sheet = office.getPage(0);
      assert.deepEqual([mm(sheet.getWidth()), mm(sheet.getHeight())].sort(), [210, 297]);
    }
  }
});
