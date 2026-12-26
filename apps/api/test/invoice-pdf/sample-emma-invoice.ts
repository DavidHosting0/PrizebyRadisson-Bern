import { PDFDocument, PDFName } from 'pdf-lib';

/**
 * A made-up invoice built like EMMA's own form: every piece of text is one
 * "BT x y Td <hex>Tj ET", with fonts that are not in the file and carry EMMA's
 * own letter widths, and umlauts from a second font. All names and numbers are
 * invented.
 *
 * With `paid` it is the one for what a guest paid at the hotel (seen
 * 2026-12-26): a second address on the right, the number of the guest's
 * document above the name, "Copy", and numbers written as "[<hex>]TJ".
 */

export const EMMA_NUMBER = 'AIS0TEST01';
export const EMMA_ADDRESS = ['NL000000000B00', '00000000', 'SAMPLE TRAVEL BV', 'MUSTERKADE 12-3', '1011 AB', 'AMSTERDAM - Netherlands'];

export type EmmaSampleOptions = {
  address?: string[];
  pages?: number;
  /** Another address on the second page. */
  second?: string[];
  heading?: string;
  labels?: [party: string, reservation: string];
  /** Text between the address and the table. */
  note?: string;
  paid?: boolean;
};

export const GUEST_ADDRESS = ['X1A23B45', 'ERIKA MUSTER', 'BERN - Switzerland'];

const NARROW = '333 333 500 625 625 996 754 333 333 333 625 996 333 333 333 333 625 625 625 625 625 625 625 625 625 625 333 333 996 996 996 517 996 738 625 700 721 571 554 738 721 275 554 663 533 904 721 754 592 775 646 646 625 721 721 996 721 683 608 333 333 333 625 500 625 533 571 533 571 533 371 571 571 242 242 533 242 867 571 571 571 571 350 500 371 571 554 867 554 554 479 442 500 442 625';
/** From code 160 on; the 32 codes before it have a placeholder. */
const UMLAUTS =
  '600 333 625 625 625 625 500 625 625 500 404 554 996 600 500 625 625 996 388 388 625 554 625 333 625 388 404 554 996 996 996 517 738 738 738 738 738 738 975 700 571 571 571 571 275 275 275 275 721 721 754 754 754 754 754 996 754 721 721 721 721 683 592 608 533 533 533 533 533 533 850 533 533 533 533 533 242 242 242 242 571 571 571 571 571 571 571 996 571 571 571 571 571 554 571 554';
const numbers = (s: string) => s.split(' ').map(Number);

type Font = 'C001' | 'C002' | 'C003' | 'C004';

/** Text the way EMMA writes it: umlauts one by one from their own font. */
function show(text: string, font: Font, size: number, umlauts: string): string {
  const hex = (s: string) => Buffer.from(s, 'latin1').toString('hex').toUpperCase();
  return text
    .split(/([\u00a1-\u00ff])/)
    .filter(Boolean)
    .map((p) => (p > '\u00a0' ? `/${umlauts} ${size.toFixed(2)} Tf <${hex(p)}>Tj /${font} ${size.toFixed(2)} Tf` : `<${hex(p)}>Tj`))
    .join(' ');
}

export async function sampleEmmaInvoice(o: EmmaSampleOptions = {}): Promise<Buffer> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = (name: string, first: number, widths: number[], italic = 0) =>
    doc.context.register(
      doc.context.obj({
        Type: 'Font',
        Subtype: 'Type1',
        BaseFont: name,
        Encoding: 'WinAnsiEncoding',
        FirstChar: first,
        LastChar: first + widths.length - 1,
        Widths: widths,
        FontDescriptor: doc.context.register(doc.context.obj({ Type: 'FontDescriptor', FontName: name, Flags: 32, Ascent: 718, Descent: -207, CapHeight: 718, ItalicAngle: italic, StemV: 105, FontBBox: [-166, -225, 1000, 931] })),
      }),
    );
  const fonts = {
    C001: font('Helvetica-BoldOblique', 32, numbers(NARROW), -12),
    C002: font('Helvetica', 32, numbers(NARROW)),
    C003: font('Helvetica-Bold', 32, numbers(NARROW)),
    ...(o.paid && { C004: font('Courier-Bold', 32, Array<number>(95).fill(600)) }),
    [o.paid ? 'C005' : 'C004']: font('Helvetica', 128, [...Array<number>(32).fill(600), ...numbers(UMLAUTS)]),
  };

  const count = o.pages ?? 1;
  for (let i = 0; i < count; i++) {
    const out: string[] = [];
    let used = '';
    const at = (x: number, y: number, text: string, f: Font = 'C002', size = 7) => {
      // EMMA names a font only when it changes.
      const now = `/${f} ${size.toFixed(2)} Tf`;
      const shown = o.paid && !/[A-Za-z]/.test(text) && size === 7 ? show(text, f, size, 'C005').replace(/(<\w+>)Tj/g, '[$1]TJ') : `${o.paid ? '0.00 Tw ' : ''}${show(text, f, size, o.paid ? 'C005' : 'C004')}`;
      out.push(`0 g BT ${x.toFixed(2)} ${y.toFixed(2)} Td 0 Tw ${used === now ? '' : `${now} `}${shown} ET`);
      used = now;
    };
    const heading = (x: number, y: number, text: string) => {
      out.push(`q 0.00 w 0 g ${x.toFixed(2)} ${(y - 3.35).toFixed(2)} 30.00 1.00 re f Q`);
      at(x, y, text, 'C001', 5);
    };

    heading(31.2, 716.5, o.heading ?? 'Fiscal information:');
    const address = (i && o.second) || o.address || (o.paid ? GUEST_ADDRESS : EMMA_ADDRESS);
    let y = 706.9;
    for (const l of address) {
      // A guest's document number is a number too; without a city EMMA prints " - Switzerland".
      at(31.2, y, /^[A-Z]{0,3}[\d.-]{6}|^(?=(?:\D*\d){3})[A-Z\d]{8}$|^- /.test(l) ? ` ${l}` : l, 'C002', 5.6);
      y -= 9.6;
    }
    const [party, reservation] = o.labels ?? ['Party ', 'Reservation: '];
    at(31.2, y, party, 'C003', 5.6);
    at(46.45, y, '3000000000', 'C002', 5.6);
    at(116.25, y, 'Branch ', 'C003', 5.6);
    at(135.95, y, '90000000', 'C002', 5.6);
    y -= 9.9;
    at(31.2, y, `${reservation}0TEST00`, 'C003', 5.6);
    at(103.1, y, 'Voucher: ', 'C003', 5.6);
    at(128.4, y, '0000000000-1', 'C002', 5.6);

    if (o.paid) {
      at(31.2, y - 9.6, 'Loyalty program ****000000000000 GOLD', 'C003', 5.6);
      heading(322.3, 715.95, 'Postal address:');
      at(322.3, 706.35, 'ERIKA MUSTER', 'C002', 5.6);
      at(322.3, 696.75, 'BERN - Switzerland', 'C002', 5.6);
      at(322.3, 677.25, 'Reservation:', 'C003', 5.6);
      at(354.4, 677.25, ' 0TEST00    ', 'C002', 5.6);
      at(390.75, 677.25, 'Voucher: ', 'C003', 5.6);
      at(416.05, 677.25, '0000000000', 'C002', 5.6);
      at(322.3, 665.25, 'Copy', 'C004', 7);
    }

    if (o.note) at(31.2, 612, o.note);
    heading(30.35, 578.45, 'Invoice N:');
    heading(81.35, 578.45, 'Billing date');
    heading(259.35, 578.45, 'Main guest name:');
    at(30.35, 565.2, EMMA_NUMBER);
    at(81.35, 565.2, '01.11.2026');
    at(259.35, 565.2, 'Muster, Erika');
    heading(32.05, 531.4, 'SERV. DATE');
    at(83.05, 518.15, '0000 - Muster, Erika', 'C003');
    [
      ['01.11.2026', 'City Tax', '5,30'],
      ['01.11.2026', 'Room', '110,00'],
    ].forEach(([d, t, a], k) => {
      at(32.05, 504.4 - k * 13.75, d);
      at(83.05, 504.4 - k * 13.75, t);
      at(483.65, 504.4 - k * 13.75, a);
    });
    heading(139.2, 268.9, 'Tax info:');
    at(139.2, 255, 'VAT');
    at(270, 255, '3.8%');
    at(139.2, 241.3, 'Total', 'C003');
    at(330, 241.3, '115,30');
    at(127.65, 55.05, 'prize Schweiz GmbH | Geschäftsführer: Erika Vorlage');

    const page = doc.addPage([595, 842]);
    page.node.set(PDFName.of('Resources'), doc.context.obj({ Font: fonts } as never));
    // EMMA breaks the lines after 254 signs, wherever that is.
    const content = o.paid ? out.join(' ').replace(/(.{1,254})(?: |$)/g, '$1\r\n') : out.join('\r\n');
    page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.stream(content)));
  }
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}
