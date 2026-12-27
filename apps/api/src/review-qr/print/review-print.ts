import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import qrcode from 'qrcode-generator';
import type { ReviewPrintFormat, ReviewQrMaterial, ReviewQrPlacement } from '@housekeeping/shared';
import { LOGO_HEIGHT, LOGO_MARK_PATH, LOGO_WIDTH, LOGO_WORDMARK_PATH, MARK_HEIGHT } from './logo-paths';
import {
  BACK_TITLE,
  HEADLINES,
  HOUSEKEEPING_NAME,
  REVIEW_ASK,
  TENT_HELP,
  VOUCHER,
  type PrintText,
} from './print-texts';

/**
 * Print files for the review cards, table tents and vouchers.
 *
 * All drawing happens in millimetres (the page is scaled once), font sizes included.
 * `shop`   = CMYK, one piece per page at final size plus 3 mm bleed, trim box set.
 * `office` = RGB, A4 sheets with several pieces and cut marks for the hotel's own printer.
 */

const MM = 72 / 25.4;
const FONT_DIR = join(__dirname, '..', '..', '..', 'assets', 'fonts');

export const A7 = { width: 74, height: 105 };
export const TENT = { width: 98, face: 112, base: 48, tab: 12 };
const TENT_HEIGHT = TENT.face * 2 + TENT.base + TENT.tab;
const SHOP_BLEED = 3;
const OFFICE_BLEED = 2;
const A4 = { width: 210, height: 297 };

type Doc = PDFKit.PDFDocument;
type Colour = string | [number, number, number, number];
type Palette = Record<'pink' | 'pinkSoft' | 'blush' | 'rose' | 'ink' | 'muted' | 'line' | 'white', Colour>;

/** Brand pink is #E62E8A; the CMYK values are its print equivalents, text is pure black ink. */
const RGB: Palette = {
  pink: '#E62E8A',
  pinkSoft: '#EC569F',
  blush: '#FDEDF5',
  rose: '#F9D3E5',
  ink: '#161616',
  muted: '#5C5C5C',
  line: '#B9B9B9',
  white: '#FFFFFF',
};
const CMYK: Palette = {
  pink: [0, 88, 6, 0],
  pinkSoft: [0, 74, 4, 0],
  blush: [0, 8, 1, 0],
  rose: [0, 20, 2, 0],
  ink: [0, 0, 0, 100],
  muted: [0, 0, 0, 72],
  line: [0, 0, 0, 30],
  white: [0, 0, 0, 0],
};

export type PrintJob = {
  name: string;
  placement: ReviewQrPlacement;
  material: ReviewQrMaterial;
  /** Full address in the QR code, e.g. https://prizebern.com/q/zimmer */
  url: string;
  /** In the code on the second side of the table tent. */
  contactEmail: string;
  voucherOffer: PrintText;
};

type Side = {
  width: number;
  height: number;
  draw: (doc: Doc, c: Palette, bleed: number) => void;
};

/** QR modules of a text, error correction Q (a quarter may be scratched or covered). */
export function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, 'Q');
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, row) => Array.from({ length: n }, (_, col) => qr.isDark(row, col)));
}

/** White field with rounded corners and the code in it; the field is the quiet zone. */
function drawQr(doc: Doc, c: Palette, url: string, x: number, y: number, size: number) {
  const matrix = qrMatrix(url);
  const quiet = 4;
  const module = size / (matrix.length + quiet * 2);
  doc.roundedRect(x, y, size, size, size * 0.07).fill(c.white);
  // One path for all modules, so no hairlines show between them.
  matrix.forEach((row, r) => {
    for (let start = 0; start < row.length; start++) {
      if (!row[start]) continue;
      let end = start;
      while (row[end + 1]) end++;
      doc.rect(x + (quiet + start) * module, y + (quiet + r) * module, (end - start + 1) * module, module);
      start = end;
    }
  });
  doc.fill(c.ink);
}

function drawLogo(doc: Doc, colour: Colour, x: number, y: number, width: number) {
  doc.save().translate(x, y).scale(width / LOGO_WIDTH);
  doc.path(`${LOGO_MARK_PATH} ${LOGO_WORDMARK_PATH}`).fill(colour, 'even-odd');
  doc.restore();
}

const logoHeight = (width: number) => (width * LOGO_HEIGHT) / LOGO_WIDTH;

/** The flowing "P" from the logo as a large cropped shape. */
function drawMark(doc: Doc, colour: Colour, x: number, y: number, height: number) {
  doc.save().translate(x, y).scale(height / MARK_HEIGHT);
  doc.path(LOGO_MARK_PATH).fill(colour, 'even-odd');
  doc.restore();
}

function background(doc: Doc, colour: Colour, width: number, height: number, bleed: number) {
  doc.rect(-bleed, -bleed, width + bleed * 2, height + bleed * 2).fill(colour);
}

type TextStyle = { size: number; colour: Colour; bold?: boolean; width: number; align?: 'left' | 'center'; leading?: number };

/** Draws text and returns the y position below it. */
function text(doc: Doc, value: string, x: number, y: number, s: TextStyle): number {
  doc.font(s.bold ? 'semibold' : 'regular').fontSize(s.size).fillColor(s.colour);
  // Outfit's own line height is 1.26 em; correct it to the wanted leading.
  const lineGap = s.size * ((s.leading ?? 1.28) - 1.26);
  const options = { width: s.width, align: s.align ?? 'left', lineGap };
  doc.text(value, x, y, options);
  return y + doc.heightOfString(value, options);
}

/** Address without https://, so a guest can also type it. */
const shortUrl = (url: string) => url.replace(/^https?:\/\//, '');

function askFor(placement: ReviewQrPlacement): PrintText {
  return placement === 'CHECKOUT' ? REVIEW_ASK.checkout : REVIEW_ASK.duringStay;
}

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
      doc.font('regular').fontSize(2.4).fillColor(c.muted);
      const label = shortUrl(job.url);
      doc.text(label, width - 7 - doc.widthOfString(label), height - 9.1, { lineBreak: false });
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
  let y = text(doc, title.de, 8, 7.5, { size: 11.5, colour: main, bold: true, width: width - 12, leading: 1.02 });
  text(doc, title.en, 8, y + 1.8, { size: 5, colour: second, width: width - 16 });

  const qr = 41;
  const top = face - 8 - qr;
  // Whoever misses something must not end up on the review page: this side opens an email instead.
  drawQr(doc, c, onPink ? job.url : `mailto:${job.contactEmail}`, 8, top, qr);
  const x = 8 + qr + 5;
  const inner = width - x - 7;
  y = text(doc, body.de, x, top + 0.4, { size: 3.3, colour: main, bold: true, width: inner });
  text(doc, body.en, x, y + 1.4, { size: 2.9, colour: second, width: inner });
  const logo = 20;
  drawLogo(doc, main, width - 8 - logo, face - 8 - logoHeight(logo), logo);
}

/** Flat sheet from top to bottom: face (upside down), ridge, face, base, glue tab. */
function tentNet(job: PrintJob): Side {
  const { width, face, base, tab } = TENT;
  return {
    width,
    height: TENT_HEIGHT,
    draw(doc, c, bleed) {
      doc.rect(-bleed, -bleed, width + bleed * 2, face + bleed).fill(c.pink);
      doc.rect(-bleed, face, width + bleed * 2, face).fill(c.blush);
      doc.rect(-bleed, face * 2, width + bleed * 2, base + tab + bleed).fill(c.white);

      doc.save();
      doc.rect(-bleed, -bleed, width + bleed * 2, face + bleed).clip();
      doc.translate(width, face).rotate(180);
      drawMark(doc, c.pinkSoft, 66, -26, 88);
      tentFace(doc, c, job, 'review');
      doc.restore();

      doc.save();
      doc.rect(-bleed, face, width + bleed * 2, face).clip();
      doc.translate(0, face);
      drawMark(doc, c.rose, 66, -26, 88);
      tentFace(doc, c, job, 'help');
      doc.restore();

      text(doc, `${job.name}  ·  ${shortUrl(job.url)}`, 0, face * 2 + base / 2 - 1.5, {
        size: 2.3,
        colour: c.muted,
        width,
        align: 'center',
      });
      text(doc, 'Klebelasche', 0, face * 2 + base + tab / 2 - 1.4, { size: 2.3, colour: c.line, width, align: 'center' });
    },
  };
}

const TENT_FOLDS = [TENT.face, TENT.face * 2, TENT.face * 2 + TENT.base];

function foldLines(doc: Doc, colour: Colour, width: number) {
  for (const y of TENT_FOLDS) {
    doc.moveTo(0, y).lineTo(width, y).lineWidth(0.2).dash(2, { space: 1.5 }).stroke(colour);
  }
  doc.undash();
}

// ─── Pages ────────────────────────────────────────────────────────────────────

function sidesOf(job: PrintJob): Side[] {
  if (job.material === 'TENT') return [tentNet(job)];
  if (job.material === 'VOUCHER') return [voucherFront(job), voucherBack(job)];
  return [cardFront(job), cardBack(job)];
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

function shopPages(doc: Doc, job: PrintJob) {
  for (const side of sidesOf(job)) {
    addPage(doc, side.width + SHOP_BLEED * 2, side.height + SHOP_BLEED * 2);
    const b = SHOP_BLEED * MM;
    const page = doc.page as unknown as { dictionary: { data: Record<string, unknown> } };
    page.dictionary.data.BleedBox = [0, 0, side.width * MM + b * 2, side.height * MM + b * 2];
    page.dictionary.data.TrimBox = [b, b, side.width * MM + b, side.height * MM + b];
    drawSide(doc, CMYK, side, SHOP_BLEED, SHOP_BLEED, SHOP_BLEED);
  }
  if (job.material !== 'TENT') return;
  // Die line on its own page: solid = cut, dashed = fold.
  addPage(doc, TENT.width + SHOP_BLEED * 2, TENT_HEIGHT + SHOP_BLEED * 2);
  doc.save().translate(SHOP_BLEED, SHOP_BLEED);
  doc.rect(0, 0, TENT.width, TENT_HEIGHT).lineWidth(0.2).stroke(CMYK.ink);
  foldLines(doc, CMYK.pink, TENT.width);
  const note = { size: 3.2, colour: CMYK.muted, width: TENT.width, align: 'center' as const };
  text(doc, 'Stanzform: durchgezogen = schneiden, gestrichelt = rillen und falten', 0, 12, note);
  text(doc, `Seite 1 · ${TENT.width} × ${TENT.face} mm`, 0, TENT.face / 2, note);
  text(doc, `Seite 2 · ${TENT.width} × ${TENT.face} mm`, 0, TENT.face * 1.5, note);
  text(doc, `Boden · ${TENT.width} × ${TENT.base} mm`, 0, TENT.face * 2 + TENT.base / 2 - 2, note);
  text(doc, `Klebelasche · ${TENT.tab} mm`, 0, TENT.face * 2 + TENT.base + TENT.tab / 2 - 2, note);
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
  const sides = sidesOf(job);
  const landscape = sides[0]!.width > sides[0]!.height;
  const page = landscape ? { width: A4.height, height: A4.width } : A4;
  const [cols, rows] = job.material === 'TENT' ? [2, 1] : [2, 2];
  const gap = OFFICE_BLEED * 2;
  for (const side of sides) {
    addPage(doc, page.width, page.height);
    const x0 = (page.width - cols * side.width - (cols - 1) * gap) / 2;
    const y0 = (page.height - rows * side.height - (rows - 1) * gap) / 2;
    const pieces: Array<{ x: number; y: number }> = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        pieces.push({ x: x0 + col * (side.width + gap), y: y0 + row * (side.height + gap) });
      }
    }
    // The sheet is symmetrical, so front and back meet when printed on both sides.
    for (const p of pieces) drawSide(doc, RGB, side, p.x, p.y, OFFICE_BLEED);
    if (job.material === 'TENT') {
      for (const p of pieces) {
        doc.save().translate(p.x, p.y);
        foldLines(doc, RGB.line, side.width);
        doc.restore();
      }
    }
    cutMarks(doc, pieces, side, page);
  }
}

export function renderReviewPrint(job: PrintJob, format: ReviewPrintFormat): Promise<Buffer> {
  const doc = new PDFDocument({
    autoFirstPage: false,
    margin: 0,
    info: { Title: `${job.name} (${format === 'shop' ? 'Druckerei' : 'Selbst drucken'})`, Author: 'Prize by Radisson, Bern City' },
  });
  doc.registerFont('regular', join(FONT_DIR, 'Outfit-Regular.ttf'));
  doc.registerFont('semibold', join(FONT_DIR, 'Outfit-SemiBold.ttf'));
  const done = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  if (format === 'shop') shopPages(doc, job);
  else officePages(doc, job);
  doc.end();
  return done;
}
