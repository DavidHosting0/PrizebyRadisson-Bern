import { readFileSync } from 'fs';
import { join } from 'path';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFString,
  type PDFPage,
} from 'pdf-lib';
import PdfKit from 'pdfkit';
import { findEmmaForm, originOf } from './emma-form';
import { plainSigns, writeInForm, type Edit, type Piece } from './emma-write';
import { findRecipient, locksOf, type Known, type Lock } from './invoice-recipient';
import { PageReader, linesOf, type PageText, type TextLine, type TextRun } from './pdf-text';
import { replaceRanges } from './pdf-tokens';

/**
 * Changes the recipient on an invoice PDF and nothing else. The old lines are
 * taken out of the file (not covered up), the new ones are written in their
 * place, and the result is read again: every other piece of text must stand
 * exactly where it belongs, or the changed file is thrown away.
 *
 * An invoice in EMMA's own form (emma-form.ts) is written the way EMMA does
 * it, with the invoice's own fonts (emma-write.ts). Any other PDF, e.g. one
 * opened from the computer, gets the lines laid over it in a similar font.
 */

/** With a German text for staff. */
export class InvoicePdfError extends Error {}

export const MAX_RECIPIENT_LINES = 9;
export const MAX_LINE_CHARS = 90;
/** An invoice is short; reading a whole book would hold up the server. */
const MAX_PAGES = 30;

export type InvoiceLineView = { id: string; text: string; locked: Lock | null };

export type InvoiceView = {
  pages: number;
  /** The text of the first page, to choose the recipient by hand. */
  lines: InvoiceLineView[];
  recipient: {
    lineIds: string[];
    lines: string[];
    /** The line with the name; company numbers can stand above it. */
    name: string;
    sure: boolean;
    /** In EMMA's own form: its address is the only thing that can be changed. */
    emma: boolean;
  } | null;
  /** Lines outside the recipient, on any page, that show the same name. */
  alsoNamed: string[];
};

type Loaded = { doc: PDFDocument; pages: PageText[]; lines: TextLine[] };

const LOCK_TEXT: Record<Lock, string> = {
  amount: 'Teil einer Zeile mit einem Betrag',
  date: 'ein Datum',
  number: 'eine Rechnungs- oder Kontonummer',
  issuer: 'eine Angabe des Hotels',
  label: 'eine Angabe zur Rechnung oder zum Aufenthalt',
};

const UNREADABLE = 'Das PDF kann nicht gelesen werden.';

async function load(bytes: Uint8Array): Promise<Loaded> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    // pdf-lib's own error class does not survive its build; the message does.
    if (/encrypted/i.test((e as Error).message)) throw new InvoicePdfError('Das PDF ist gegen Änderungen geschützt.');
    throw new InvoicePdfError(UNREADABLE);
  }
  try {
    if (doc.getPageCount() > MAX_PAGES) throw new InvoicePdfError(`Das PDF hat mehr als ${MAX_PAGES} Seiten.`);
    const reader = new PageReader(doc);
    const pages = doc.getPages().map((p, i) => reader.read(p, i));
    if (!pages.length) throw new Error('no pages');
    return { doc, pages, lines: pages.flatMap((p, i) => linesOf(p, i)) };
  } catch (e) {
    throw e instanceof InvoicePdfError ? e : new InvoicePdfError(UNREADABLE);
  }
}

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export async function readInvoice(bytes: Uint8Array, known: Known = {}): Promise<InvoiceView> {
  const { doc, lines } = await load(bytes);
  const recipient = findRecipient(lines, known);
  const locks = locksOf(lines, known);
  const name = recipient ? plain(recipient.name) : '';
  // The same address on the other pages changes as well.
  const changes = recipient?.emma ? doc.getPages().flatMap((_, i) => findEmmaForm(lines, i)?.address ?? []) : (recipient?.lines ?? []);
  return {
    pages: doc.getPageCount(),
    lines: lines.filter((l) => l.page === 0).map((l) => ({ id: l.id, text: l.text, locked: locks.get(l.id) ?? null })),
    recipient: recipient && { lineIds: recipient.lines.map((l) => l.id), lines: recipient.lines.map((l) => l.text), name: recipient.name, sure: recipient.sure, emma: recipient.emma },
    alsoNamed: name.length > 4 ? lines.filter((l) => !changes.includes(l) && plain(l.text).includes(name)).map((l) => l.text) : [],
  };
}

/** Lines as typed or proposed: no empty ones at the ends, no control characters. */
export function cleanRecipient(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.some((l) => typeof l !== 'string')) throw new InvoicePdfError('Die Empfängerzeilen fehlen.');
  const lines = (raw as string[])
    .map((l) => l.normalize('NFC').replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (!lines.length) throw new InvoicePdfError('Der Empfänger darf nicht leer sein.');
  if (lines.length > MAX_RECIPIENT_LINES) throw new InvoicePdfError(`Höchstens ${MAX_RECIPIENT_LINES} Zeilen für den Empfänger.`);
  const long = lines.find((l) => l.length > MAX_LINE_CHARS);
  if (long) throw new InvoicePdfError(`Die Zeile «${long.slice(0, 40)}…» ist zu lang. Bitte auf zwei Zeilen verteilen.`);
  return lines;
}

/** Nothing here may be changed behind the back of a signature or an electronic invoice inside the file. */
function assertChangeable(doc: PDFDocument, page: PDFPage) {
  const form = doc.catalog.lookup(PDFName.of('AcroForm'));
  const flags = form instanceof PDFDict ? form.lookup(PDFName.of('SigFlags')) : undefined;
  const signed = (flags instanceof PDFNumber && flags.asNumber() & 1) || doc.catalog.has(PDFName.of('Perms'));
  if (signed) throw new InvoicePdfError('Das PDF ist digital signiert und darf nicht geändert werden.');
  const names = doc.catalog.lookup(PDFName.of('Names'));
  if (doc.catalog.has(PDFName.of('AF')) || (names instanceof PDFDict && names.has(PDFName.of('EmbeddedFiles')))) {
    throw new InvoicePdfError('Im PDF steckt eine elektronische Rechnung. Bitte in EMMA ändern.');
  }
  if (page.getRotation().angle % 360) throw new InvoicePdfError('Die Seite ist gedreht gespeichert und kann nicht geändert werden.');
}

const FONT_DIR = join(__dirname, '..', '..', 'assets', 'fonts');
const fontFiles = new Map<string, Buffer>();
function fontFile(bold: boolean): Buffer {
  const name = bold ? 'LiberationSans-Bold.ttf' : 'LiberationSans-Regular.ttf';
  const file = fontFiles.get(name) ?? readFileSync(join(FONT_DIR, name));
  fontFiles.set(name, file);
  return file;
}

type Placed = { text: string; x: number; y: number; size: number; bold: boolean; color: [number, number, number] };

/** Room for the new lines: how far they may go to the right and down. */
function roomFor(block: TextLine[], loaded: Loaded, page: PDFPage) {
  const [first, last] = [block[0], block.at(-1)!];
  const others = loaded.lines.filter((l) => l.page === first.page && !block.includes(l));
  const top = first.y + first.size;
  const beside = others.filter((l) => l.x > first.x && l.y < top && l.y + l.size > last.y - 0.3 * last.size);
  const box = page.getCropBox();
  const right = Math.min(box.x + box.width - 24, ...beside.map((l) => l.x - 8));
  const below = others.filter((l) => l.y < last.y && l.x < right && l.endX > first.x).map((l) => l.y + l.size);
  const rules = loaded.pages[first.page].rules.filter((r) => r.y < last.y - 1 && r.x1 < right && r.x2 > first.x).map((r) => r.y + 1);
  return { right, bottom: Math.max(box.y + 24, ...below, ...rules) + 3 };
}

/** Put the new lines where the old ones were; a little closer or smaller if they need it. */
function layOut(lines: string[], block: TextLine[], room: { right: number; bottom: number }, widthOf: (text: string, size: number, bold: boolean) => number): Placed[] {
  const [first, second] = block;
  const bodyBold = second ? second.bold : false;
  const bold = (i: number) => (i === 0 ? first.bold : bodyBold);
  const gap = second ? (first.y - block.at(-1)!.y) / (block.length - 1) : 1.2 * first.size;
  const color = first.runs[0].color;
  for (const shrink of [1, 0.95, 0.9, 0.85, 0.8]) {
    const size = first.size * shrink;
    if (size < 6 && shrink < 1) break;
    if (lines.some((l, i) => first.x + widthOf(l, size, bold(i)) > room.right)) continue;
    const available = lines.length > 1 ? (first.y - room.bottom - 0.25 * size) / (lines.length - 1) : Infinity;
    const step = Math.min(gap, available);
    if (step < Math.min(gap, 1.08 * size)) continue;
    return lines.map((text, i) => ({ text, x: first.x, y: first.y - i * step, size, bold: bold(i), color }));
  }
  const wide = lines.find((l, i) => first.x + widthOf(l, 0.8 * first.size, bold(i)) > room.right);
  throw new InvoicePdfError(
    wide ? `Die Zeile «${wide.slice(0, 60)}» ist zu lang für den Platz auf der Rechnung. Bitte auf zwei Zeilen verteilen.` : `Für ${lines.length} Zeilen ist auf der Rechnung kein Platz. Bitte Zeilen zusammenfassen.`,
  );
}

/** A page of the same size with only the new lines, to be laid over the invoice. */
async function drawLines<T extends Placed>(page: PDFPage, make: (doc: PDFKit.PDFDocument) => T[]): Promise<{ pdf: Buffer; placed: T[] }> {
  const box = page.getCropBox();
  const doc = new PdfKit({ size: [box.width, box.height], margin: 0, autoFirstPage: true });
  const chunks: Buffer[] = [];
  const done = new Promise<void>((resolve, reject) => {
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', resolve);
    doc.on('error', reject);
  });
  doc.registerFont('regular', fontFile(false));
  doc.registerFont('bold', fontFile(true));
  const placed = make(doc);
  for (const p of placed) {
    doc
      .font(p.bold ? 'bold' : 'regular')
      .fontSize(p.size)
      .fillColor(p.color.map((c) => Math.round(c * 255)) as [number, number, number])
      .text(p.text, p.x - box.x, box.height - (p.y - box.y), { lineBreak: false, baseline: 'alphabetic' });
  }
  doc.end();
  await done;
  return { pdf: Buffer.concat(chunks), placed };
}

function assertLetters(doc: PDFKit.PDFDocument, lines: string[]) {
  doc.font('regular');
  const font = (doc as unknown as { _font: { font: { hasGlyphForCodePoint(cp: number): boolean } } })._font.font;
  const missing = [...new Set(lines.join(''))].filter((c) => c.trim() && !font.hasGlyphForCodePoint(c.codePointAt(0)!));
  if (missing.length) throw new InvoicePdfError(`Diese Zeichen kann die Rechnung nicht zeigen: ${missing.slice(0, 5).join(' ')}. Bitte in lateinischer Schrift schreiben.`);
}

/** Take the text of these runs out, and copies of it for screen readers with it. */
const removalOf = (runs: TextRun[]): Edit[] =>
  runs.flatMap((r) => [
    { page: r.page, stream: r.stream, start: r.op.start, end: r.op.end, text: r.blank },
    ...r.marks.map((m) => ({ page: r.page, stream: r.stream, start: m.start, end: m.end, text: '/Span BMC' })),
  ]);

function applyEdits(doc: PDFDocument, pages: PDFPage[], edits: Edit[]) {
  const streams = new Map<string, { first: Edit; ranges: Map<number, Edit> }>();
  for (const e of edits) {
    const entry = streams.get(e.stream.key) ?? { first: e, ranges: new Map<number, Edit>() };
    entry.ranges.set(e.start, e);
    streams.set(e.stream.key, entry);
  }
  for (const {
    first: { stream, page },
    ranges,
  } of streams.values()) {
    const bytes = replaceRanges(stream.bytes, [...ranges.values()]);
    if (stream.form) {
      const old = doc.context.lookup(stream.form) as PDFRawStream;
      const dict = Object.fromEntries(old.dict.entries().filter(([k]) => !['/Length', '/Filter', '/DecodeParms'].includes(k.toString())).map(([k, v]) => [k.decodeText(), v]));
      doc.context.assign(stream.form, doc.context.flateStream(bytes, dict));
      continue;
    }
    // Replace the old content for good, so the old recipient is not left in the file.
    const node = pages[page].node;
    const contents = node.get(PDFName.of('Contents'));
    const refs = contents instanceof PDFRef ? [contents] : [];
    const list = node.Contents();
    if (list instanceof PDFArray) refs.push(...list.asArray().filter((o): o is PDFRef => o instanceof PDFRef));
    node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(bytes)));
    refs.forEach((ref) => doc.context.delete(ref));
  }
}

/** A tagged PDF can hold the text a second time, for screen readers. */
function removeSpokenText(doc: PDFDocument, old: string[]) {
  const names = old.map(plain).filter((n) => n.length > 2);
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFDict)) continue;
    for (const key of ['ActualText', 'Alt', 'E']) {
      const value = object.lookup(PDFName.of(key));
      if (!(value instanceof PDFString || value instanceof PDFHexString)) continue;
      const spoken = plain(value.decodeText());
      if (names.some((n) => spoken.includes(n))) object.delete(PDFName.of(key));
    }
  }
}

const sameRun = (a: TextRun, b: TextRun, up: number) =>
  a.page === b.page && a.text === b.text && Math.abs(a.x - b.x) < 0.05 && Math.abs(a.y + up - b.y) < 0.05 && Math.abs(a.endX - b.endX) < 0.05 && Math.abs(a.size - b.size) < 0.05 && a.font === b.font && a.plain === b.plain;

/** Read the finished file again: everything but the recipient is as it was, and the new recipient is there. */
async function verify(result: Uint8Array, before: PageText[], gone: Set<TextRun>, moved: Map<TextRun, number>, placed: Piece[]) {
  const after = (await load(result)).pages;
  const failed = new InvoicePdfError('Die Kontrolle nach dem Ändern hat etwas Unerwartetes gefunden. Die Rechnung wurde nicht geändert.');
  if (after.length !== before.length) throw failed;
  before.forEach((p, page) => {
    const kept = p.runs.filter((r) => !gone.has(r) && r.text);
    const added: TextRun[] = [];
    let k = 0;
    for (const r of after[page].runs) {
      if (!r.text) continue;
      if (k < kept.length && sameRun(kept[k], r, moved.get(kept[k]) ?? 0)) k++;
      else added.push(r);
    }
    if (k !== kept.length) throw failed;
    const lines = linesOf({ ...after[page], runs: added }, page);
    const wanted = placed.filter((l) => l.page === page);
    const fits = lines.length === wanted.length && lines.every((l, i) => plain(l.text) === plain(wanted[i].text) && Math.abs(l.y - wanted[i].y) < 0.1 && Math.abs(l.x - wanted[i].x) < 2);
    if (!fits) throw failed;
  });
}

export type RecipientChange = { lineIds: string[]; lines: string[] };

/** The invoice with another recipient. Throws an InvoicePdfError when that is not safely possible. */
export async function changeRecipient(bytes: Uint8Array, change: RecipientChange, known: Known = {}): Promise<Buffer> {
  const wanted = cleanRecipient(change.lines);
  const loaded = await load(bytes);
  const { doc, lines, pages } = loaded;

  const block = change.lineIds.map((id) => lines.find((l) => l.id === id)).filter((l): l is TextLine => !!l);
  if (!block.length || block.length !== new Set(change.lineIds).size) throw new InvoicePdfError('Bitte die Zeilen des Empfängers auswählen.');
  block.sort((a, b) => b.y - a.y);
  if (block.some((l) => l.page !== 0)) throw new InvoicePdfError('Der Empfänger muss auf der ersten Seite stehen.');
  const locks = locksOf(lines, known);
  for (const l of block) {
    const lock = locks.get(l.id);
    if (lock) throw new InvoicePdfError(`«${l.text.slice(0, 60)}» ist ${LOCK_TEXT[lock]} und darf nicht geändert werden. Bitte in EMMA ändern.`);
  }
  const pdfPages = doc.getPages();
  assertChangeable(doc, pdfPages[0]);

  const inForm = await changeInForm(loaded, block, wanted.map(plainSigns));
  if (inForm) return inForm;

  const between = lines.filter((l) => l.page === 0 && !block.includes(l) && l.y < block[0].y && l.y > block.at(-1)!.y && l.x < Math.max(...block.map((b) => b.endX)) && l.endX > block[0].x);
  if (block.some((l) => Math.abs(l.x - block[0].x) > 3) || between.length) throw new InvoicePdfError('Die gewählten Zeilen stehen nicht direkt untereinander.');
  const gone = new Set(block.flatMap((l) => l.runs));
  assertOwnPlace(pages, gone);

  const page = pdfPages[0];
  const room = roomFor(block, loaded, page);
  const drawn = await drawLines(page, (pen) => {
    assertLetters(pen, wanted);
    return layOut(wanted, block, room, (text, size, bold) => pen.font(bold ? 'bold' : 'regular').fontSize(size).widthOfString(text));
  });
  applyEdits(doc, pdfPages, removalOf([...gone]));
  removeSpokenText(doc, block.map((l) => l.text));
  await layOver(doc, page, drawn.pdf);
  return finish(loaded, gone, new Map(), drawn.placed.map((p) => ({ ...p, page: 0 })));
}

/** The text to change must stand in one place only, else it would change somewhere else as well. */
function assertOwnPlace(pages: PageText[], gone: Set<TextRun>) {
  for (const r of gone) {
    if (r.stream.form && pages.some((p) => p.runs.some((x) => x.stream.key === r.stream.key && x.stream !== r.stream))) throw new InvoicePdfError('Der Empfänger steht in einem Teil, der mehrmals vorkommt. Bitte in EMMA ändern.');
    if (!r.stream.form && r.stream.key !== `page:${r.page}`) throw new InvoicePdfError('Der Aufbau dieses PDFs wird nicht unterstützt.');
  }
}

async function layOver(doc: PDFDocument, page: PDFPage, pdf: Buffer) {
  const [overlay] = await doc.embedPdf(pdf);
  // A page need not start at 0/0.
  const box = page.getCropBox();
  page.drawPage(overlay, { x: box.x, y: box.y, width: box.width, height: box.height });
}

async function finish({ doc, pages }: Loaded, gone: Set<TextRun>, moved: Map<TextRun, number>, placed: Piece[]): Promise<Buffer> {
  const result = Buffer.from(await doc.save({ useObjectStreams: false, updateFieldAppearances: false }));
  await verify(result, pages, gone, moved, placed);
  return result;
}

/** EMMA's own form: write the address like EMMA, on every page that shows it. Null when it is not that form. */
async function changeInForm(loaded: Loaded, block: TextLine[], wanted: string[]): Promise<Buffer | null> {
  const { doc, lines, pages } = loaded;
  const main = findEmmaForm(lines);
  if (!main) return null;
  if (block.length !== main.address.length) throw new InvoicePdfError('Bitte die ganze Anschrift ersetzen, nicht nur einzelne Zeilen davon.');
  const shown = (ls: TextLine[]) => ls.map((l) => l.text).join('\n');
  const pdfPages = doc.getPages();
  const metrics = new PdfKit({ autoFirstPage: false });
  metrics.registerFont('regular', fontFile(false));
  metrics.registerFont('bold', fontFile(true));

  const edits: Edit[] = [];
  const placed: Piece[] = [];
  const foreign: Piece[] = [];
  const moved = new Map<TextRun, number>();
  const gone = new Set<TextRun>();
  for (let i = 0; i < pages.length; i++) {
    const form = i ? findEmmaForm(lines, i) : main;
    if (!form) continue;
    if (shown(form.address) !== shown(main.address)) throw new InvoicePdfError(`Auf Seite ${i + 1} steht eine andere Anschrift als auf der ersten. Bitte in EMMA ändern.`);
    const others = lines.filter((l) => l.page === i && !form.address.includes(l) && !form.below.includes(l) && (form.right === null || originOf(l)[0] < form.right - 0.5));
    const box = pdfPages[i].getCropBox();
    const right = form.right === null ? box.x + box.width - 24 : form.right - form.pitch;
    const done = writeInForm(form, pages[i], others, wanted, right, (letter, bold) => (metrics.font(bold ? 'bold' : 'regular').fontSize(1).widthOfString(letter) * 1.1));
    if (!done) return null;
    if ('tooLong' in done) throw new InvoicePdfError(`Die Zeile «${done.tooLong.slice(0, 60)}» ist zu lang für den Platz auf der Rechnung. Bitte auf zwei Zeilen verteilen.`);
    if ('tooMany' in done) throw new InvoicePdfError(`Für ${wanted.length} Zeilen ist auf der Rechnung kein Platz. Bitte Zeilen zusammenfassen.`);
    assertLetters(metrics, done.foreign.map((f) => f.text));
    edits.push(...done.edits);
    placed.push(...done.lines);
    foreign.push(...done.foreign);
    done.moved.forEach((up, r) => moved.set(r, up));
    form.address.forEach((l) => l.runs.forEach((r) => gone.add(r)));
  }
  applyEdits(doc, pdfPages, edits);
  removeSpokenText(doc, main.address.map((l) => l.text));
  for (const i of new Set(foreign.map((f) => f.page))) {
    const drawn = await drawLines(pdfPages[i], () => foreign.filter((f) => f.page === i));
    await layOver(doc, pdfPages[i], drawn.pdf);
  }
  return finish(loaded, gone, moved, placed);
}
