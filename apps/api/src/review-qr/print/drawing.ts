import qrcode from 'qrcode-generator';
import type { ReviewDesign, ReviewQrMaterial, ReviewQrPlacement } from '@housekeeping/shared';
import { LOGO_HEIGHT, LOGO_MARK_PATH, LOGO_WIDTH, LOGO_WORDMARK_PATH, MARK_HEIGHT } from './logo-paths';
import { REVIEW_ASK, type PrintText } from './print-texts';

/** Shared pieces of all print files. Everything is in millimetres, font sizes included. */

export const A7 = { width: 74, height: 105 };

export type Doc = PDFKit.PDFDocument;
export type Colour = string | [number, number, number, number];
export type Palette = Record<'pink' | 'pinkSoft' | 'blush' | 'rose' | 'ink' | 'muted' | 'line' | 'white', Colour>;

/** Brand pink is #E62E8A; the CMYK values are its print equivalents, text is pure black ink. */
export const RGB: Palette = {
  pink: '#E62E8A',
  pinkSoft: '#EC569F',
  blush: '#FDEDF5',
  rose: '#F9D3E5',
  ink: '#161616',
  muted: '#5C5C5C',
  line: '#B9B9B9',
  white: '#FFFFFF',
};
export const CMYK: Palette = {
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
  design: ReviewDesign;
  /** Full address in the QR code, e.g. https://prizebern.com/q/zimmer. Never printed as text (the hotel's wish). */
  url: string;
  /** In the code on the second side of the table tent. */
  contactEmail: string;
  voucherOffer: PrintText;
  /** Only for luggage tags: the code on the guest's part and one number per tag. */
  luggage?: { slipUrl: string; numbers: string[] };
};

export type Side = {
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
export function drawQr(doc: Doc, c: Palette, url: string, x: number, y: number, size: number) {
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

export function drawLogo(doc: Doc, colour: Colour, x: number, y: number, width: number) {
  doc.save().translate(x, y).scale(width / LOGO_WIDTH);
  doc.path(`${LOGO_MARK_PATH} ${LOGO_WORDMARK_PATH}`).fill(colour, 'even-odd');
  doc.restore();
}

export const logoHeight = (width: number) => (width * LOGO_HEIGHT) / LOGO_WIDTH;

/** The flowing "P" from the logo as a large cropped shape. */
export function drawMark(doc: Doc, colour: Colour, x: number, y: number, height: number) {
  doc.save().translate(x, y).scale(height / MARK_HEIGHT);
  doc.path(LOGO_MARK_PATH).fill(colour, 'even-odd');
  doc.restore();
}

export function background(doc: Doc, colour: Colour, width: number, height: number, bleed: number) {
  doc.rect(-bleed, -bleed, width + bleed * 2, height + bleed * 2).fill(colour);
}

export type TextStyle = { size: number; colour: Colour; bold?: boolean; width: number; align?: 'left' | 'center'; leading?: number };

/** Draws text and returns the y position below it. */
export function text(doc: Doc, value: string, x: number, y: number, s: TextStyle): number {
  doc.font(s.bold ? 'semibold' : 'regular').fontSize(s.size).fillColor(s.colour);
  // Outfit's own line height is 1.26 em; correct it to the wanted leading.
  const lineGap = s.size * ((s.leading ?? 1.28) - 1.26);
  const options = { width: s.width, align: s.align ?? 'left', lineGap };
  doc.text(value, x, y, options);
  return y + doc.heightOfString(value, options);
}

export function textHeight(doc: Doc, value: string, s: TextStyle): number {
  doc.font(s.bold ? 'semibold' : 'regular').fontSize(s.size);
  return doc.heightOfString(value, { width: s.width, lineGap: s.size * ((s.leading ?? 1.28) - 1.26) });
}

export function askFor(placement: ReviewQrPlacement): PrintText {
  return placement === 'CHECKOUT' ? REVIEW_ASK.checkout : REVIEW_ASK.duringStay;
}
