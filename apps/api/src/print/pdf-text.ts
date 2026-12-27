import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Text for printed documents. The PDF standard fonts only know Western European
 * letters, so Inter is embedded; it comes as one file per alphabet, and each piece of
 * text uses the first file that has its letters (Łukasz, Şahin, Nguyễn, Юлія, Ελένη).
 * Liberation Sans, the font of the invoices, has them all in one file.
 */

// dist/print and src/print both sit two levels below apps/api.
const ASSETS = path.resolve(__dirname, '..', '..', 'assets', 'print');
const ALPHABETS = ['latin', 'latin-ext', 'cyrillic', 'greek', 'vietnamese'] as const;

export type Weight = 400 | 700;
export type Family = 'inter' | 'liberation';
type Style = { size: number; weight?: Weight; family?: Family };
type Run = { font: string; text: string };

/** Inter lifts some asterisks depending on their neighbours; in "************1111" that looks broken. */
const FEATURES = { calt: false } as unknown as PDFKit.Mixins.OpenTypeFeatures[];

const files = new Map<string, Buffer>();

export function printAsset(name: string): Buffer {
  let file = files.get(name);
  if (!file) files.set(name, (file = readFileSync(path.join(ASSETS, name))));
  return file;
}

const fontName = (alphabet: string, weight: Weight) => `inter-${alphabet}-${weight}`;

const fontsOf = (family: Family, weight: Weight) =>
  family === 'liberation' ? [`liberation-${weight}`] : ALPHABETS.map((alphabet) => fontName(alphabet, weight));

/** Main font for texts that are Latin only (fixed wording). */
export const latinFont = (weight: Weight) => fontName('latin', weight);

export function registerPrintFonts(doc: PDFKit.PDFDocument): void {
  for (const alphabet of ALPHABETS) {
    for (const weight of [400, 700] as const) {
      const name = fontName(alphabet, weight);
      doc.registerFont(name, printAsset(`${name}-normal.woff`));
    }
  }
  doc.registerFont('liberation-400', printAsset('../fonts/LiberationSans-Regular.ttf'));
  doc.registerFont('liberation-700', printAsset('../fonts/LiberationSans-Bold.ttf'));
}

function hasGlyph(doc: PDFKit.PDFDocument, font: string, char: string): boolean {
  doc.font(font);
  const current = (doc as unknown as { _font: { font: { hasGlyphForCodePoint(cp: number): boolean } } })._font;
  return current.font.hasGlyphForCodePoint(char.codePointAt(0)!);
}

/** Splits text into pieces per font. Letters no font has (e.g. Chinese) become "?". */
export function fontRuns(doc: PDFKit.PDFDocument, value: string, weight: Weight, family: Family = 'inter'): Run[] {
  const fonts = fontsOf(family, weight);
  const runs: Run[] = [];
  for (const original of value.normalize('NFC')) {
    const previous = runs.at(-1);
    // Stay in the current file as long as possible, so a word is not cut more than needed.
    const order = [...(previous ? [previous.font] : []), ...fonts];
    let char = original;
    let font = order.find((name) => hasGlyph(doc, name, original));
    if (!font) {
      char = '?';
      font = fonts[0];
    }
    if (previous?.font === font) previous.text += char;
    else runs.push({ font, text: char });
  }
  return runs;
}

function runsWidth(doc: PDFKit.PDFDocument, runs: Run[], size: number): number {
  return runs.reduce((sum, run) => sum + doc.font(run.font).fontSize(size).widthOfString(run.text, { features: FEATURES }), 0);
}

/**
 * One line of text from `x`, `y` (top), or up to `x` with `align: 'right'`. Text that is too long gets smaller, down to
 * `minSize`, and is then cut with "…", so it never runs into the next field.
 */
export function drawLine(
  doc: PDFKit.PDFDocument,
  value: string,
  x: number,
  y: number,
  opts: Style & { color?: string; maxWidth?: number; minSize?: number; align?: 'left' | 'right' },
): void {
  const weight = opts.weight ?? 400;
  const maxWidth = opts.maxWidth ?? Infinity;
  const minSize = opts.minSize ?? opts.size;
  let size = opts.size;
  let runs = fontRuns(doc, value, weight, opts.family);
  while (size > minSize && runsWidth(doc, runs, size) > maxWidth) size = Math.max(minSize, size - 0.25);
  if (runsWidth(doc, runs, size) > maxWidth) {
    const chars = [...value.normalize('NFC')];
    const cut = (length: number) => fontRuns(doc, `${chars.slice(0, length).join('').trimEnd()}…`, weight, opts.family);
    let fits = 1;
    let tooLong = chars.length;
    while (tooLong - fits > 1) {
      const middle = (fits + tooLong) >> 1;
      if (runsWidth(doc, cut(middle), size) > maxWidth) tooLong = middle;
      else fits = middle;
    }
    runs = cut(fits);
  }

  // Smaller text keeps the same baseline as its neighbours.
  const top = y + (opts.size - size) * 0.97;
  let left = opts.align === 'right' ? x - runsWidth(doc, runs, size) : x;
  doc.fillColor(opts.color ?? '#000000');
  for (const run of runs) {
    doc.font(run.font).fontSize(size).text(run.text, left, top, { lineBreak: false, features: FEATURES });
    left += doc.widthOfString(run.text, { features: FEATURES });
  }
}

/** Splits text into lines that fit `maxWidth`, between words. Draw each with `drawLine`. */
export function wrapText(doc: PDFKit.PDFDocument, value: string, opts: Style & { maxWidth: number }): string[] {
  const lines: string[] = [];
  for (const word of value.split(/\s+/).filter(Boolean)) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && runsWidth(doc, fontRuns(doc, longer, opts.weight ?? 400, opts.family), opts.size) <= opts.maxWidth) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}
