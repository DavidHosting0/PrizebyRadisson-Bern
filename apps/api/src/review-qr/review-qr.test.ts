import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFArray, PDFDocument, PDFName } from 'pdf-lib';
import {
  DEFAULT_REVIEW_QR_SETTINGS,
  designsFor,
  REVIEW_CARD_DESIGNS,
  REVIEW_BOTTLE_DESIGNS,
  REVIEW_CUP_DESIGNS,
  REVIEW_QR_MATERIALS,
  REVIEW_QR_PLACEMENTS,
  REVIEW_QR_SLUG_MAX,
  REVIEW_SAYINGS,
  type ReviewDesign,
  type ReviewQrMaterial,
  type ReviewQrPlacement,
} from '@housekeeping/shared';
import {
  cleanHttpsUrl,
  isSlug,
  parseQrSettings,
  qrUrl,
  randomSlug,
  ScanLimiter,
  scansPerWeek,
} from './review-qr.logic';
import { BOTTLE } from './print/bottle';
import { CUP_SHEET } from './print/cup';
import { A7, qrMatrix } from './print/drawing';
import { A6, GUEST_FROM, GUEST_TEXT } from './print/guest-card';
import { LUGGAGE, luggageNumber } from './print/luggage';
import { renderGuestCard, renderReviewPrint } from './print/review-print';
import { TENT, TENT_FOLDS, TENT_HEIGHT, TENT_SLITS } from './print/tent-net';
import {
  BOTTLES,
  CHECKOUT_CARDS,
  CUPS,
  GUEST_CARD,
  LUGGAGE_TEXTS,
  ON_THE_WAY,
  SAYINGS,
  VOUCHER,
} from './print/print-texts';

const mm = (points: number) => Math.round((points / 72) * 254) / 10;

test('scans per week, empty weeks included', () => {
  assert.deepEqual(scansPerWeek(['2026-12-07', '2026-12-13', '2026-12-21'], '2026-12-09', '2026-12-23'), [
    { start: '2026-12-07', scans: 2 },
    { start: '2026-12-14', scans: 0 },
    { start: '2026-12-21', scans: 1 },
  ]);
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
});

test('the limiter stops a flood but not a full hotel on one Wi-Fi address', () => {
  const limiter = new ScanLimiter();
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

test('cards and sayings ask neutrally: no reward, no wish for a good review, no address of ours', () => {
  const texts = JSON.stringify([CHECKOUT_CARDS, SAYINGS, LUGGAGE_TEXTS, CUPS, BOTTLES, ON_THE_WAY]);
  assert.doesNotMatch(texts, /Getränk|drink|Rabatt|discount|Voucher|gute Bewertung|good review|Sterne|stars|prizebern/i);
});

test('each kind only offers the designs that are drawn for it', () => {
  assert.deepEqual(designsFor('CARD_A7', 'CHECKOUT'), ['CLASSIC', ...Object.keys(REVIEW_CARD_DESIGNS)]);
  assert.deepEqual(designsFor('CARD_A7', 'ROOM'), ['CLASSIC']);
  assert.deepEqual(designsFor('VOUCHER', 'CHECKIN'), ['CLASSIC']);
  assert.deepEqual(designsFor('CUP', 'CHECKOUT'), ['CLASSIC', ...Object.keys(REVIEW_CUP_DESIGNS)]);
  assert.deepEqual(designsFor('BOTTLE', 'CHECKOUT'), ['CLASSIC', ...Object.keys(REVIEW_BOTTLE_DESIGNS)]);
  for (const material of ['TENT', 'POSTER'] as const) {
    assert.deepEqual(designsFor(material, 'BAR'), ['CLASSIC', ...Object.keys(REVIEW_SAYINGS)]);
  }
});

test('luggage numbers have four digits, look random and come back only after 9000 tags', () => {
  const all = Array.from({ length: 9000 }, (_, i) => luggageNumber(i));
  assert.equal(new Set(all).size, 9000);
  assert.ok(all.every((n) => /^[1-9]\d{3}$/.test(n)));
  assert.equal(luggageNumber(9000), all[0]);
  // Printed tags depend on this order: a change could hand out a number again that is still in use.
  assert.deepEqual(all.slice(0, 4), ['5029', '7354', '9199', '8598']);
  const neighbours = all.filter((n, i) => i > 0 && Math.abs(Number(n) - Number(all[i - 1])) < 10);
  assert.ok(neighbours.length < 60, String(neighbours.length));
});

test('the flaps of the table tent slide into each other and close the base', () => {
  const [upper, lower] = TENT_SLITS as [(typeof TENT_SLITS)[number], (typeof TENT_SLITS)[number]];
  const [first, , last] = TENT_FOLDS as [number, number, number];
  // Once folded, both slits lie on the same line.
  assert.equal(first - upper.y + (lower.y - last), TENT.base);
  // One is cut from the left, the other from the right, and together they cross the whole flap.
  assert.ok(upper.from < upper.to && lower.from > lower.to);
  assert.ok(upper.to >= TENT.width / 2 && lower.to <= TENT.width / 2);
  assert.equal(TENT_FOLDS[1], TENT_HEIGHT / 2);
});

test('every place and material gives print files in the right size', async () => {
  const size = {
    CARD_A7: { width: A7.width, height: A7.height, shopPages: 2 },
    VOUCHER: { width: A7.height, height: A7.width, shopPages: 2 },
    TENT: { width: TENT.width, height: TENT_HEIGHT, shopPages: 2 },
    POSTER: { width: 297, height: 420, shopPages: 1 },
    // Front and back of five tags, then the die line.
    LUGGAGE: { width: LUGGAGE.width, height: LUGGAGE.height, shopPages: 11 },
    CUP: { ...CUP_SHEET, shopPages: 2 },
    BOTTLE: { width: BOTTLE.width, height: BOTTLE.height, shopPages: 2 },
  };
  // The plain design everywhere, every other design once per kind.
  const pieces: Array<{ placement: ReviewQrPlacement; material: ReviewQrMaterial; design: ReviewDesign }> = [];
  for (const material of REVIEW_QR_MATERIALS) {
    for (const placement of REVIEW_QR_PLACEMENTS) pieces.push({ placement, material, design: 'CLASSIC' });
    for (const design of designsFor(material, 'CHECKOUT').slice(1)) pieces.push({ placement: 'CHECKOUT', material, design });
  }
  for (const { placement, material, design } of pieces) {
    const job = {
      name: 'Test',
      placement,
      material,
      design,
      url: 'https://prizebern.com/q/zimmer',
      contactEmail: DEFAULT_REVIEW_QR_SETTINGS.contactEmail,
      voucherOffer: { de: '1 Getränk an der Bar', en: '1 drink at the bar' },
      luggage: { slipUrl: 'https://prizebern.com/q/abholen', numbers: ['1234', '5678', '9012', '3456', '7890'] },
    };
    const shop = await PDFDocument.load(await renderReviewPrint(job, 'shop'));
    const expected = size[material];
    // A text that runs off a page would silently add pages.
    assert.equal(shop.getPageCount(), expected.shopPages, `${placement} ${material} ${design}`);
    // Artwork and die line must have the same size, otherwise they do not match when cutting.
    for (const page of shop.getPages()) {
      assert.deepEqual([mm(page.getWidth()), mm(page.getHeight())], [expected.width + 6, expected.height + 6]);
      const trim = page.node.lookup(PDFName.of('TrimBox'), PDFArray).asRectangle();
      assert.deepEqual([mm(trim.width), mm(trim.height)], [expected.width, expected.height]);
    }

    const office = await PDFDocument.load(await renderReviewPrint(job, 'office'));
    // Four luggage tags fit on a sheet, so five need two sheets.
    const officePages = { CARD_A7: 2, VOUCHER: 2, TENT: 1, POSTER: 1, LUGGAGE: 2, CUP: 1, BOTTLE: 1 };
    assert.equal(office.getPageCount(), officePages[material]);
    const sheet = office.getPage(0);
    assert.deepEqual([mm(sheet.getWidth()), mm(sheet.getHeight())].sort(), material === 'POSTER' ? [297, 420] : [210, 297]);
  }
});

test('the guest card never asks for a review and has a field for every guest', async () => {
  assert.doesNotMatch(JSON.stringify(GUEST_CARD), /bewert|review|booking|prizebern/i);

  const shop = await PDFDocument.load(await renderGuestCard('shop'));
  assert.equal(shop.getPageCount(), 2);
  for (const page of shop.getPages()) assert.deepEqual([mm(page.getWidth()), mm(page.getHeight())], [A6.width + 6, A6.height + 6]);
  assert.equal(shop.getForm().getFields().length, 0);

  const office = await PDFDocument.load(await renderGuestCard('office'));
  assert.equal(office.getPageCount(), 2);
  const fields = office.getForm().getFields();
  assert.equal(fields.length, 4);
  assert.equal(new Set(fields.map((f) => f.getName())).size, 4);
  // The fields lie on the cards: placed in millimetres like the drawing, not in points.
  const widths = fields.map((f) => mm(f.acroField.getWidgets()[0]!.getRectangle().width));
  assert.deepEqual(widths, [GUEST_TEXT.width - 8, GUEST_FROM.width, GUEST_TEXT.width - 8, GUEST_FROM.width]);
});
