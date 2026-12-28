import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import type { ReviewPrintFormat, ReviewSaying } from '@housekeeping/shared';
import { BOTTLE, bottleDieLine, bottleLabel } from './bottle';
import { checkoutCard } from './checkout-cards';
import { CUP_SHEET, cupDieLine, cupOutline, cupWrap } from './cup';
import {
  A7,
  askFor,
  background,
  CMYK,
  drawLogo,
  drawMark,
  drawQr,
  logoHeight,
  RGB,
  text,
  textHeight,
  type Colour,
  type Doc,
  type Palette,
  type PrintJob,
  type Side,
} from './drawing';
import { GUEST_FROM, GUEST_TEXT, guestCardBack, guestCardFront } from './guest-card';
import { LUGGAGE, luggageBack, luggageDieLine, luggageFront } from './luggage';
import { A3, poster } from './poster';
import { sayingFace, SCENES } from './sayings';
import { TENT, TENT_FLAP, TENT_FOLDS, TENT_HEIGHT, TENT_OUTLINE, TENT_SLITS } from './tent-net';
import {
  BACK_TITLE,
  GUEST_CARD,
  HEADLINES,
  HOUSEKEEPING_NAME,
  LUGGAGE_TEXTS,
  TENT_HELP,
  TENT_STEPS,
  VOUCHER,
  type PrintText,
} from './print-texts';

/**
 * Print files for the review cards, table tents, posters and vouchers.
 *
 * All drawing happens in millimetres (the page is scaled once), font sizes included.
 * `shop`   = CMYK, one piece per page at final size plus 3 mm bleed, trim box set. Table tents get
 *            a second page with the die line in spot colours, luggage tags a last one.
 * `office` = RGB for the hotel's own printer: A4 sheets with several pieces to cut out, posters as one A3 page.
 */

const MM = 72 / 25.4;
const FONT_DIR = join(__dirname, '..', '..', '..', 'assets', 'fonts');

const SHOP_BLEED = 3;
const OFFICE_BLEED = 2;
const A4 = { width: 210, height: 297 };
/** Always print full sheets: the numbers come in groups of this size. */
export const LUGGAGE_PER_SHEET = 4;

// ─── A7 card ──────────────────────────────────────────────────────────────────

function cardFront(job: PrintJob): Side {
  const { width, height } = A7;
  return {
    width,
    height,
    draw(doc, c, bleed) {
      background(doc, c.pink, width, height, bleed);
      drawMark(doc, c.pinkSoft, 24, 36, 146);
      const head = HEADLINES[job.placement];
      const y = text(doc, head.de, 7, 7.5, { size: 12, colour: c.white, bold: true, width: 64, leading: 1.02 });
      text(doc, head.en, 7, y + 2.6, { size: 5, colour: c.white, width: 62 });
      drawLogo(doc, c.white, 7, height - 7 - logoHeight(27), 27);
    },
  };
}

function cardBack(job: PrintJob): Side {
  const { width, height } = A7;
  return {
    width,
    height,
    draw(doc, c, bleed) {
      background(doc, c.blush, width, height, bleed);
      const inner = width - 14;
      let y: number;
      let qr = 42;
      if (job.placement === 'HOUSEKEEPING') {
        text(doc, `${HOUSEKEEPING_NAME.de} · ${HOUSEKEEPING_NAME.en}`, 7, 7, { size: 2.6, colour: c.muted, width: inner });
        doc.moveTo(7, 20).lineTo(width - 7, 20).lineWidth(0.25).stroke(c.ink);
        y = 25;
        qr = 36;
      } else {
        y = text(doc, BACK_TITLE.de, 7, 7, { size: 5.4, colour: c.ink, bold: true, width: inner });
        y = text(doc, BACK_TITLE.en, 7, y + 0.2, { size: 3.4, colour: c.muted, width: inner }) + 4;
      }
      drawQr(doc, c, job.url, 7, y, qr);
      y += qr + 4;
      const ask = askFor(job.placement);
      y = text(doc, ask.de, 7, y, { size: 3.1, colour: c.ink, bold: true, width: inner });
      text(doc, ask.en, 7, y + 1, { size: 2.8, colour: c.muted, width: inner });
      drawLogo(doc, c.ink, 7, height - 6 - logoHeight(17), 17);
    },
  };
}

// ─── Voucher (A7 landscape) ───────────────────────────────────────────────────

function voucherFront(job: PrintJob): Side {
  const width = A7.height;
  const height = A7.width;
  return {
    width,
    height,
    draw(doc, c, bleed) {
      background(doc, c.pink, width, height, bleed);
      drawMark(doc, c.pinkSoft, 53, -12, 104);
      let y = text(doc, VOUCHER.title.de, 7, 6.5, { size: 11.5, colour: c.white, bold: true, width: 80, leading: 1.02 });
      y = text(doc, VOUCHER.title.en, 7, y + 1.6, { size: 4.6, colour: c.white, width: 80 });
      const { de, en } = job.voucherOffer;
      text(doc, [de, en].filter(Boolean).join('  ·  '), 7, y + 2.6, { size: 3.3, colour: c.white, bold: true, width: 88 });

      // White strip to write on; coated pink would not take a pen.
      const strip = 14;
      const top = height - 7 - strip;
      doc.roundedRect(7, top, width - 14, strip, 2.2).fill(c.white);
      const field = (label: PrintText, x: number, w: number) => {
        text(doc, `${label.de} · ${label.en}`, x, top + 2, { size: 2.4, colour: c.muted, width: w });
        doc.moveTo(x, top + strip - 2.6).lineTo(x + w, top + strip - 2.6).lineWidth(0.2).stroke(c.line);
      };
      field(VOUCHER.room, 10.5, 24);
      field(VOUCHER.validUntil, 39.5, 34);
      drawLogo(doc, c.ink, 78, top + (strip - logoHeight(17)) / 2, 17);
    },
  };
}

function voucherBack(job: PrintJob): Side {
  const width = A7.height;
  const height = A7.width;
  return {
    width,
    height,
    draw(doc, c, bleed) {
      background(doc, c.blush, width, height, bleed);
      const qr = 40;
      drawQr(doc, c, job.url, 7, 7, qr);
      const x = 7 + qr + 5;
      const inner = width - x - 7;
      let y = text(doc, VOUCHER.backTitle.de, x, 6.5, { size: 5.2, colour: c.ink, bold: true, width: inner, leading: 1.12 });
      y = text(doc, VOUCHER.backTitle.en, x, y + 0.8, { size: 3.1, colour: c.muted, width: inner });
      const ask = askFor(job.placement);
      y = text(doc, ask.de, x, y + 3, { size: 2.9, colour: c.ink, width: inner });
      text(doc, ask.en, x, y + 1, { size: 2.7, colour: c.muted, width: inner });
      const terms = { size: 1.95, colour: c.muted, width: width - 14 - 26 };
      const bottom = text(doc, VOUCHER.terms.de, 7, 51.5, terms);
      text(doc, VOUCHER.terms.en, 7, bottom + 0.6, terms);
      drawLogo(doc, c.ink, width - 7 - 18, height - 7 - logoHeight(18), 18);
    },
  };
}

// ─── Table tent ───────────────────────────────────────────────────────────────

function tentFace(doc: Doc, c: Palette, job: PrintJob, side: 'review' | 'help') {
  const { width, face } = TENT;
  const onPink = side === 'review';
  const main = onPink ? c.white : c.ink;
  const second = onPink ? c.white : c.muted;
  const title = onPink ? HEADLINES[job.placement] : TENT_HELP.title;
  const body = onPink ? askFor(job.placement) : TENT_HELP.body;
  const edge = 9;
  const inner = width - edge * 2;
  const y = text(doc, title.de, edge, 9, { size: 14, colour: main, bold: true, width: width - edge, leading: 1.02 });
  text(doc, title.en, edge, y + 2, { size: 6, colour: second, width: inner });

  const qr = 50;
  const top = face - edge - qr;
  const de = { size: 4.1, colour: main, bold: true, width: inner };
  const en = { size: 3.6, colour: second, width: inner };
  const height = textHeight(doc, body.de, de) + 1.2 + textHeight(doc, body.en, en);
  const below = text(doc, body.de, edge, top - 6 - height, de);
  text(doc, body.en, edge, below + 1.2, en);
  // Whoever misses something must not end up on the review page: this side opens an email instead.
  drawQr(doc, c, onPink ? job.url : `mailto:${job.contactEmail}`, edge, top, qr);
  const logo = 27;
  drawLogo(doc, main, width - edge - logo, face - edge - logoHeight(logo), logo);
}

/** The side with the code for Booking.com: a saying with its drawing, or the plain design. */
function reviewFace(doc: Doc, c: Palette, job: PrintJob, bleed: number) {
  const saying = job.design as ReviewSaying;
  if (saying in SCENES) return sayingFace(doc, c, job, saying, bleed);
  background(doc, c.pink, TENT.width, TENT.face, bleed);
  drawMark(doc, c.pinkSoft, 76, -30, 92);
  tentFace(doc, c, job, 'review');
}

/** The printed sheet, see tent-net.ts for its shape. */
function tentNet(job: PrintJob): Side {
  const { width, face } = TENT;
  // Colour runs a little onto the base, so a fold that is slightly off shows no white strip.
  const over = 2;
  return {
    width,
    height: TENT_HEIGHT,
    draw(doc, c, bleed) {
      background(doc, c.white, width, TENT_HEIGHT, bleed);
      const half = (side: 'review' | 'help') => {
        doc.save();
        doc.rect(-bleed, 0, width + bleed * 2, face + over).clip();
        if (side === 'review') reviewFace(doc, c, job, bleed);
        else {
          background(doc, c.blush, width, face, bleed);
          drawMark(doc, c.rose, 76, -30, 92);
          tentFace(doc, c, job, side);
        }
        doc.restore();
      };
      const ridge = TENT_FLAP + face;
      doc.save().translate(width, ridge).rotate(180);
      half('review');
      doc.restore();
      doc.save().translate(0, ridge);
      half('help');
      doc.restore();

      text(doc, job.name, 0, ridge + face + 15, {
        size: 2.8,
        colour: c.muted,
        width,
        align: 'center',
      });
    },
  };
}

function tentCutLines(doc: Doc, colour: Colour, lineWidth: number) {
  doc.path(TENT_OUTLINE);
  for (const slit of TENT_SLITS) doc.moveTo(slit.from, slit.y).lineTo(slit.to, slit.y);
  doc.lineWidth(lineWidth).stroke(colour);
}

function tentFoldLines(doc: Doc, colour: Colour, lineWidth: number, folds: readonly number[] = TENT_FOLDS) {
  for (const y of folds) doc.moveTo(0, y).lineTo(TENT.width, y);
  doc.lineWidth(lineWidth).dash(3, { space: 2 }).stroke(colour).undash();
}

/** Second page for the print shop, same size and position as the artwork. */
function tentDieLine(doc: Doc) {
  const { width, face, base } = TENT;
  // Names that cutting machines know; they are never printed.
  const spot = doc as unknown as { addSpotColor(name: string, c: number, m: number, y: number, k: number): void };
  spot.addSpotColor('CutContour', 0, 100, 0, 0);
  spot.addSpotColor('Crease', 100, 0, 0, 0);
  tentCutLines(doc, 'CutContour', 0.25);
  tentFoldLines(doc, 'Crease', 0.25);

  const note = (value: string, y: number, bold = false) =>
    text(doc, value, 10, y, { size: 3.4, colour: CMYK.ink, bold, width: width - 20, align: 'center', leading: 1.5 });
  const [first, ridge, last] = TENT_FOLDS as [number, number, number];
  note('Bodenlasche, Schlitz von links bis zur Mitte', first - 16);
  const y = note('Stanzform, nicht drucken', first + 24, true);
  note(
    [
      'Durchgezogen (CutContour): schneiden',
      'Gestrichelt (Crease): rillen',
      '',
      `Offen ${width} × ${TENT_HEIGHT} mm`,
      `Seiten je ${width} × ${face} mm (A6), Boden ${base} mm tief`,
      'Beschnitt 3 mm',
      '',
      'Karton 300 g/m², einseitig bedruckt',
      'Laufrichtung parallel zu den Rilllinien',
      'Ohne Kleben: Laschen an den Schlitzen ineinanderstecken',
      '',
      'Seite 1, steht auf dem Kopf',
    ].join('\n'),
    y + 3,
  );
  note('Seite 2', ridge + face / 2);
  note('Bodenlasche, Schlitz von rechts bis zur Mitte', last + 12);
}

/** Half the area of the print shop version: two upright A7 tents fit next to each other on A4. */
const SHEET_SCALE = Math.SQRT1_2;

function tentSheet(doc: Doc, job: PrintJob) {
  addPage(doc, A4.width, A4.height);
  const side = tentNet(job);
  const width = side.width * SHEET_SCALE;
  const top = (A4.height - side.height * SHEET_SCALE) / 2;
  const left = 9;
  for (const x of [left, left + width + OFFICE_BLEED * 2]) {
    doc.save().translate(x, top).scale(SHEET_SCALE);
    drawSide(doc, RGB, side, 0, 0, OFFICE_BLEED / SHEET_SCALE);
    tentFoldLines(doc, RGB.white, 0.3, TENT_FOLDS.slice(0, 2));
    tentFoldLines(doc, RGB.muted, 0.3, TENT_FOLDS.slice(2));
    tentCutLines(doc, RGB.muted, 0.3);
    doc.restore();
  }
  tentSteps(doc, left + width * 2 + OFFICE_BLEED * 3 + 5, top);
}

/** Folding instructions in the free strip next to the pieces. */
function tentSteps(doc: Doc, x: number, top: number) {
  const width = A4.width - x - 7;
  let y = text(doc, TENT_STEPS.title, x, top, { size: 4.4, colour: RGB.ink, bold: true, width }) + 5;
  TENT_STEPS.steps.forEach((step, i) => {
    doc.save().translate(x, y);
    doc.lineWidth(0.3).lineJoin('round');
    STEP_DRAWINGS[i]!(doc);
    doc.restore();
    y = text(doc, `${i + 1}. ${step.title}`, x, y + 31, { size: 3.1, colour: RGB.ink, bold: true, width });
    y = text(doc, step.body, x, y + 0.6, { size: 2.6, colour: RGB.muted, width }) + 7;
  });
  text(doc, TENT_STEPS.paper, x, y, { size: 2.6, colour: RGB.muted, width });
}

/** Small line drawings, up to 28 mm wide and high. */
const STEP_DRAWINGS: Array<(doc: Doc) => void> = [
  // One end of the sheet: outline and slit.
  (doc) => {
    doc.save().rect(-1, -1, 30, 29).clip().scale(27 / TENT.width);
    doc.path(TENT_OUTLINE).fill(RGB.white);
    doc.rect(0, TENT_FLAP, TENT.width, TENT.face).fill(RGB.pink);
    tentCutLines(doc, RGB.ink, 1.2);
    doc.restore();
  },
  // The sheet from the side: ridge up, flaps turned inwards.
  (doc) => {
    doc.moveTo(10, 23).lineTo(1, 27).lineTo(12, 2).lineTo(23, 27).lineTo(14, 23).stroke(RGB.ink);
    for (const [x, y] of [[1, 27], [12, 2], [23, 27]] as const) doc.circle(x, y, 0.9).fill(RGB.pink);
  },
  // Both flaps, half pushed into each other: each lies on top on its own side of the slit.
  (doc) => {
    doc.rect(7, 0, 19, 18).fillAndStroke(RGB.rose, RGB.ink);
    doc.rect(0, 10, 19, 18).fillAndStroke(RGB.white, RGB.ink);
    doc.rect(13, 0, 13, 18).fill(RGB.rose);
    doc.moveTo(13, 0).lineTo(26, 0).lineTo(26, 18).lineTo(13, 18).lineTo(13, 9).stroke(RGB.ink);
    doc.moveTo(13, 18).lineTo(13, 19).stroke(RGB.ink);
    const arrow = (x: number, from: number, to: number) => {
      const tip = Math.sign(to - from) * 1.6;
      doc.moveTo(x, from).lineTo(x, to).moveTo(x - 1.4, to - tip).lineTo(x, to).lineTo(x + 1.4, to - tip).stroke(RGB.pink);
    };
    doc.lineWidth(0.5);
    arrow(19.5, 4, 11);
    arrow(6, 24, 17);
  },
  // The standing tent.
  (doc) => {
    doc.path('M16.4 2.3 Q19.4 10 18.7 23.7 L13.1 26.6 Q13.6 16.5 16.4 2.3 Z').fillAndStroke(RGB.white, RGB.ink);
    doc.path('M2.8 0 L16.4 2.3 Q13.6 16.5 13.1 26.6 L0 22.5 Q-0.6 10.6 2.8 0 Z').fillAndStroke(RGB.pink, RGB.ink);
  },
];

// ─── Pages ────────────────────────────────────────────────────────────────────

function sidesOf(job: PrintJob): Side[] {
  if (job.material === 'TENT') return [tentNet(job)];
  if (job.material === 'VOUCHER') return [voucherFront(job), voucherBack(job)];
  if (job.material === 'POSTER') return [poster(job)];
  if (job.material === 'CUP') return [cupWrap(job)];
  if (job.material === 'BOTTLE') return [bottleLabel(job, true)];
  return checkoutCard(job) ?? [cardFront(job), cardBack(job)];
}

function addPage(doc: Doc, width: number, height: number) {
  doc.addPage({ size: [width * MM, height * MM], margin: 0 });
  doc.scale(MM);
}

function drawSide(doc: Doc, c: Palette, side: Side, x: number, y: number, bleed: number) {
  doc.save();
  doc.rect(x - bleed, y - bleed, side.width + bleed * 2, side.height + bleed * 2).clip();
  doc.translate(x, y);
  side.draw(doc, c, bleed);
  doc.restore();
}

/** Final size plus bleed on every side, with the trim and bleed boxes a print shop reads. */
function addShopPage(doc: Doc, width: number, height: number) {
  addPage(doc, width + SHOP_BLEED * 2, height + SHOP_BLEED * 2);
  const b = SHOP_BLEED * MM;
  const page = doc.page as unknown as { dictionary: { data: Record<string, unknown> } };
  page.dictionary.data.BleedBox = [0, 0, width * MM + b * 2, height * MM + b * 2];
  page.dictionary.data.TrimBox = [b, b, width * MM + b, height * MM + b];
}

function shopPage(doc: Doc, side: Side) {
  addShopPage(doc, side.width, side.height);
  drawSide(doc, CMYK, side, SHOP_BLEED, SHOP_BLEED, SHOP_BLEED);
}

function shopPages(doc: Doc, job: PrintJob) {
  const sides =
    job.material === 'LUGGAGE'
      ? job.luggage!.numbers.flatMap((number) => [luggageFront(job, number), luggageBack()])
      : sidesOf(job);
  for (const side of sides) shopPage(doc, side);
  if (job.material === 'TENT') dieLinePage(doc, TENT.width, TENT_HEIGHT, tentDieLine);
  if (job.material === 'LUGGAGE') dieLinePage(doc, LUGGAGE.width, LUGGAGE.height, luggageDieLine);
  if (job.material === 'CUP') dieLinePage(doc, CUP_SHEET.width, CUP_SHEET.height, cupDieLine);
  if (job.material === 'BOTTLE') dieLinePage(doc, BOTTLE.width, BOTTLE.height, bottleDieLine);
}

function dieLinePage(doc: Doc, width: number, height: number, draw: (doc: Doc) => void) {
  addShopPage(doc, width, height);
  doc.save().translate(SHOP_BLEED, SHOP_BLEED);
  draw(doc);
  doc.restore();
}

/** Short lines outside the pieces that show where to cut. */
function cutMarks(doc: Doc, pieces: Array<{ x: number; y: number }>, side: Side, page: { width: number; height: number }) {
  const len = 4;
  const gap = OFFICE_BLEED + 0.6;
  const xs = new Set(pieces.flatMap((p) => [p.x, p.x + side.width]));
  const ys = new Set(pieces.flatMap((p) => [p.y, p.y + side.height]));
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    doc.moveTo(x1, y1).lineTo(x2, y2).lineWidth(0.15).stroke(RGB.ink);
  for (const x of xs) {
    line(x, Math.max(0, top - gap - len), x, top - gap);
    line(x, bottom + gap, x, Math.min(page.height, bottom + gap + len));
  }
  for (const y of ys) {
    line(Math.max(0, left - gap - len), y, left - gap, y);
    line(right + gap, y, Math.min(page.width, right + gap + len), y);
  }
}

function officePages(doc: Doc, job: PrintJob) {
  if (job.material === 'TENT') return tentSheet(doc, job);
  if (job.material === 'POSTER') {
    addPage(doc, A3.width, A3.height);
    return drawSide(doc, RGB, poster(job), 0, 0, 0);
  }
  if (job.material === 'LUGGAGE') return luggageSheets(doc, job);
  if (job.material === 'CUP') return cupSheet(doc, job);
  if (job.material === 'BOTTLE') {
    const label = bottleLabel(job, false);
    return sheet(doc, [label, label, label], 1, OFFICE_BLEED * 2);
  }
  for (const side of sidesOf(job)) sheet(doc, [side, side, side, side], 2, OFFICE_BLEED * 2);
}

/**
 * Pieces of the same size on one A4 page, row by row, with cut marks. The page is symmetrical, so
 * front and back meet when printed on both sides.
 */
function sheet(doc: Doc, sides: Side[], cols: number, gap: number): Array<{ x: number; y: number }> {
  const { width, height } = sides[0]!;
  const page = cols * (width + gap) - gap > A4.width ? { width: A4.height, height: A4.width } : A4;
  const rows = Math.ceil(sides.length / cols);
  addPage(doc, page.width, page.height);
  const x0 = (page.width - cols * width - (cols - 1) * gap) / 2;
  const y0 = (page.height - rows * height - (rows - 1) * gap) / 2;
  const pieces = sides.map((_, i) => ({ x: x0 + (i % cols) * (width + gap), y: y0 + Math.floor(i / cols) * (height + gap) }));
  sides.forEach((side, i) => drawSide(doc, RGB, side, pieces[i]!.x, pieces[i]!.y, OFFICE_BLEED));
  cutMarks(doc, pieces, sides[0]!, page);
  return pieces;
}

/** Two wraps on one A4 page, one in the bend of the other, to try a design on a plain white cup. */
function cupSheet(doc: Doc, job: PrintJob) {
  addPage(doc, A4.height, A4.width);
  const x = (A4.height - CUP_SHEET.width) / 2;
  const step = 86;
  const y = (A4.width - CUP_SHEET.height - step) / 2;
  for (const top of [y, y + step]) {
    drawSide(doc, RGB, cupWrap(job), x, top, 0);
    doc.save().translate(x, top).path(cupOutline()).lineWidth(0.15).stroke(RGB.line).restore();
  }
}

/** Four strips on one A4 page, printed on one side; the dashed lines show where to cut. */
function luggageSheets(doc: Doc, job: PrintJob) {
  const { numbers } = job.luggage!;
  const { width, height, tag } = LUGGAGE;
  const left = (A4.width - LUGGAGE_PER_SHEET * width) / 2;
  const top = (A4.height - height) / 2;
  for (let i = 0; i < numbers.length; i += LUGGAGE_PER_SHEET) {
    addPage(doc, A4.width, A4.height);
    const strips = numbers.slice(i, i + LUGGAGE_PER_SHEET);
    strips.forEach((number, n) => drawSide(doc, RGB, luggageFront(job, number, true), left + n * width, top, 0));
    for (let n = 0; n <= strips.length; n++) doc.moveTo(left + n * width, top).lineTo(left + n * width, top + height);
    for (const y of [0, tag, height]) doc.moveTo(left, top + y).lineTo(left + strips.length * width, top + y);
    doc.lineWidth(0.2).dash(1.6, { space: 1.4 }).stroke(RGB.muted).undash();
    const note = { colour: RGB.muted, width: A4.width - left * 2, align: 'center' as const };
    text(doc, LUGGAGE_TEXTS.sheet.parts, left, top - 8, { ...note, size: 3.6 });
    text(doc, LUGGAGE_TEXTS.sheet.print, left, top + height + 4, { ...note, size: 2.8 });
  }
}

/** Two cards on one A4 sheet: the backs with fields to type in first, then the fronts. */
function guestCardSheet(doc: Doc) {
  const cards = sheet(doc, [guestCardBack, guestCardBack], 1, 12);
  // Typed text needs a font with every letter in it; the embedded ones only carry the letters used here.
  doc.font('Helvetica').initForm();
  cards.forEach(({ x, y }, i) => {
    const field = (name: string, box: typeof GUEST_TEXT, inset: number, options: object) =>
      doc.formText(`${name} ${i + 1}`, x + box.x + inset, y + box.y + inset, box.width - inset * 2, box.height - inset * 2, options);
    field(GUEST_CARD.field, GUEST_TEXT, 4, { multiline: true, noScroll: true, fontSize: 12 });
    field(GUEST_CARD.from.de, GUEST_FROM, 0, { fontSize: 12 });
  });
  text(doc, GUEST_CARD.sheet, 0, 13, { size: 3.4, colour: RGB.muted, width: A4.width, align: 'center' });
  sheet(doc, [guestCardFront, guestCardFront], 1, 12);
}

export function renderGuestCard(format: ReviewPrintFormat): Promise<Buffer> {
  return pdf('Gästekarte', format, (doc) => {
    if (format === 'office') return guestCardSheet(doc);
    shopPage(doc, guestCardFront);
    shopPage(doc, guestCardBack);
  });
}

export function renderReviewPrint(job: PrintJob, format: ReviewPrintFormat): Promise<Buffer> {
  return pdf(job.name, format, (doc) => (format === 'shop' ? shopPages(doc, job) : officePages(doc, job)));
}

function pdf(title: string, format: ReviewPrintFormat, draw: (doc: Doc) => void): Promise<Buffer> {
  const doc = new PDFDocument({
    autoFirstPage: false,
    margin: 0,
    info: { Title: `${title} (${format === 'shop' ? 'Druckerei' : 'Selbst drucken'})`, Author: 'Prize by Radisson, Bern City' },
  });
  doc.registerFont('regular', join(FONT_DIR, 'Outfit-Regular.ttf'));
  doc.registerFont('semibold', join(FONT_DIR, 'Outfit-SemiBold.ttf'));
  const done = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  draw(doc);
  doc.end();
  return done;
}
