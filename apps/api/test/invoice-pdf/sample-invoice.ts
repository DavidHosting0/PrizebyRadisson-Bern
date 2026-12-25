import { PDFDocument, PDFName, StandardFonts, type PDFFont } from 'pdf-lib';

/**
 * A made-up invoice, drawn the way hotel systems do it: every field is its own
 * piece of text at a fixed position. All names and numbers are invented.
 */
export type SampleOptions = {
  recipient?: string[];
  number?: string;
  /** Put the recipient into a part of its own that the page places. */
  form?: boolean;
  /** Extra drawing instructions at the end of the first page. */
  extra?: string;
  pages?: number;
  before?: (doc: PDFDocument) => void;
};

export const SAMPLE_NUMBER = 'AIS0TEST01';
export const SAMPLE_HOLDER = 'SAMPLE TRAVEL BV';
export const SAMPLE_RECIPIENT = [SAMPLE_HOLDER, 'Musterkade 12', '1011 AB Amsterdam', 'Netherlands'];

const hex = (font: PDFFont, text: string) => font.encodeText(text).toString();

export async function sampleInvoice(o: SampleOptions = {}): Promise<Buffer> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const at = (x: number, y: number, text: string, font: 'F1' | 'F2' = 'F1', size = 9) => `BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm ${hex(font === 'F2' ? bold : regular, text)} Tj ET\n`;
  const right = (x: number, y: number, text: string) => at(Number((x - regular.widthOfTextAtSize(text, 9)).toFixed(2)), y, text);
  const fonts = { Font: { F1: regular.ref, F2: bold.ref } };

  const recipient = (o.recipient ?? SAMPLE_RECIPIENT).map((l, i) => at(60, 700 - i * 11, l)).join('');
  const number = o.number ?? SAMPLE_NUMBER;
  const head = [
    at(60, 780, 'Prize by Radisson, Bern City', 'F2', 12),
    at(380, 700, 'Invoice No.:'),
    at(460, 700, number),
    at(380, 689, 'Date:'),
    at(460, 689, '03.11.2026'),
    at(380, 678, 'Guest:'),
    at(460, 678, 'Muster, Erika'),
  ].join('');
  const table = [
    '0.5 w 60 600 m 535 600 l S\n',
    at(60, 588, 'Date', 'F2'),
    at(140, 588, 'Description', 'F2'),
    right(535, 588, 'CHF'),
    ...[
      ['01.11.2026', 'Accommodation', '110.00'],
      ['01.11.2026', 'City Tax', '5.30'],
      ['02.11.2026', 'Payment Card', '-115.30'],
    ].flatMap(([d, t, a], i) => [at(60, 572 - i * 13, d), at(140, 572 - i * 13, t), right(535, 572 - i * 13, a)]),
    at(60, 500, 'VAT 3.8 %'),
    right(535, 500, '4.03'),
  ].join('');

  for (let i = 0; i < (o.pages ?? 1); i++) {
    const page = doc.addPage([595.28, 841.89]);
    const objects: Record<string, unknown> = {};
    let content = head + (o.form ? 'q 1 0 0 1 0 0 cm /X1 Do Q\n' : recipient) + table;
    if (i > 0) content = head + table;
    else if (o.form) objects.X1 = doc.context.register(doc.context.flateStream(recipient, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 595, 842], Resources: fonts }));
    if (i === 0) content += o.extra ?? '';
    page.node.set(PDFName.of('Resources'), doc.context.obj({ ...fonts, XObject: objects } as never));
    page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(content)));
  }
  o.before?.(doc);
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}
