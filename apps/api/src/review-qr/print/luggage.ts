import { background, CMYK, drawLogo, drawMark, drawQr, logoHeight, text, type Doc, type Palette, type PrintJob, type Side } from './drawing';
import { LUGGAGE_TEXTS } from './print-texts';
import { fitting } from './sayings';

/**
 * Luggage tag for guests who leave their bags after check-out: one long strip with the same number
 * twice. The upper part hangs on the bag, the lower part comes off and stays with the guest.
 * Both parts carry a code of their own.
 */

const TAG = 164;
const SLIP = 85;
export const LUGGAGE = { width: 50, height: TAG + SLIP, tag: TAG, slip: SLIP, hole: { y: 9, diameter: 6 } };

const { width } = LUGGAGE;
const EDGE = 6;
const INNER = width - EDGE * 2;
const LOGO = 12.5;
const SLIP_LOGO = 11;

/** Every number from 1000 to 9999 once, in a fixed random order. */
const NUMBERS = shuffled(Array.from({ length: 9000 }, (_, i) => String(1000 + i)));

/** The number of the n-th tag ever printed. It comes back only after 9000 tags. */
export function luggageNumber(n: number): string {
  return NUMBERS[n % NUMBERS.length]!;
}

/** Fixed seed: the order must stay the same, otherwise numbers would come back too early. */
function shuffled(list: string[]): string[] {
  let seed = 20261227;
  for (let i = list.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 2 ** 32) * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/**
 * `framed` is for the office printer: each part is a panel with a white border, so four strips on a
 * sheet stay apart and a cut that is slightly off does not show. The print shop gets colour up to the edge.
 */
export function luggageFront(job: PrintJob, number: string, framed = false): Side {
  return {
    width,
    height: LUGGAGE.height,
    draw(doc, c, bleed) {
      parts(doc, c, bleed, framed);
      tagPart(doc, c, job.url, number);
      doc.save().translate(0, TAG);
      slipPart(doc, c, job.luggage!.slipUrl, number);
      doc.restore();
    },
  };
}

/** Print shop only. The same on every tag and without a number, so nothing can be mixed up. */
export function luggageBack(): Side {
  return {
    width,
    height: LUGGAGE.height,
    draw(doc, c, bleed) {
      parts(doc, c, bleed, false);
      holeMark(doc, c);
      const logo = 28;
      const x = (width - logo) / 2;
      drawLogo(doc, c.white, x, (TAG - logoHeight(logo)) / 2, logo);
      drawLogo(doc, c.ink, x, TAG + (SLIP - logoHeight(logo)) / 2, logo);
    },
  };
}

/** The coloured ground of both parts. */
function parts(doc: Doc, c: Palette, bleed: number, framed: boolean) {
  if (framed) {
    const border = 2;
    const panel = (y: number, height: number) => doc.roundedRect(border, y + border, width - border * 2, height - border * 2, 3.5);
    background(doc, c.white, width, LUGGAGE.height, 0);
    panel(0, TAG).fill(c.pink);
    panel(TAG, SLIP).fill(c.blush);
  } else {
    background(doc, c.blush, width, LUGGAGE.height, bleed);
    doc.rect(-bleed, -bleed, width + bleed * 2, TAG + bleed).fill(c.pink);
  }
}

function holeMark(doc: Doc, c: Palette) {
  const { y, diameter } = LUGGAGE.hole;
  doc.circle(width / 2, y, diameter / 2 + 1.6).fill(c.white);
  doc.circle(width / 2, y, diameter / 2).lineWidth(0.2).stroke(c.line);
}

function tagPart(doc: Doc, c: Palette, url: string, number: string) {
  holeMark(doc, c);
  const { title } = LUGGAGE_TEXTS.tag;
  const y = text(doc, title.de, EDGE, 15.5, { size: fitting(doc, 'semibold', title.de, INNER), colour: c.white, bold: true, width, leading: 1.02 });
  text(doc, title.en, EDGE, y + 2.6, { size: 3.2, colour: c.white, width: INNER });
  parkedSuitcase(doc, c, EDGE, 45);

  // White field: the number to find the bag, and room for a name.
  const top = 71.5;
  whiteField(doc, c, top, 25.5);
  bigNumber(doc, c, number, top + 0.4);
  text(doc, LUGGAGE_TEXTS.tag.name, EDGE + 3, top + 15.8, { size: 2.3, colour: c.muted, width: INNER });
  doc.moveTo(EDGE + 3, top + 22.8).lineTo(width - EDGE - 3, top + 22.8).lineWidth(0.2).stroke(c.line);

  const { ask } = LUGGAGE_TEXTS.tag;
  const below = text(doc, ask.de, EDGE, codeField(doc, c, url, 100) + 2, { size: 2.6, colour: c.white, bold: true, width: INNER });
  text(doc, ask.en, EDGE, below + 0.4, { size: 2.2, colour: c.white, width: INNER });
  drawLogo(doc, c.white, EDGE, TAG - EDGE - logoHeight(LOGO), LOGO);
}

/** About the size of a bank card, so it fits in a wallet. Its name comes first: it is the guest's receipt. */
function slipPart(doc: Doc, c: Palette, url: string, number: string) {
  const { name, title, show, ask } = LUGGAGE_TEXTS.slip;
  const y = text(doc, name.de, EDGE, 4.6, { size: 4.5, colour: c.ink, bold: true, width: INNER, leading: 1.1 });
  text(doc, name.en, EDGE, y, { size: 2.4, colour: c.muted, width: INNER });
  drawLogo(doc, c.ink, width - EDGE - SLIP_LOGO, 5.4, SLIP_LOGO);

  const top = 14;
  whiteField(doc, c, top, 21.4);
  bigNumber(doc, c, number, top - 0.4);
  const line = text(doc, show.de, EDGE + 3, top + 14.6, { size: 2.3, colour: c.ink, width: INNER - 6 });
  text(doc, show.en, EDGE + 3, line, { size: 2.1, colour: c.muted, width: INNER - 6 });

  const below = codeField(doc, c, url, 37.2);
  const next = text(doc, title, EDGE, below + 1.3, { size: 3.3, colour: c.ink, bold: true, width: INNER, leading: 1.15 });
  const last = text(doc, ask.de, EDGE, next + 0.5, { size: 2, colour: c.ink, width });
  text(doc, ask.en, EDGE, last, { size: 2, colour: c.muted, width });
}

function whiteField(doc: Doc, c: Palette, y: number, height: number) {
  doc.roundedRect(EDGE, y, INNER, height, 2.2).fill(c.white);
}

function bigNumber(doc: Doc, c: Palette, number: string, y: number) {
  text(doc, number, EDGE, y, { size: 13.6, colour: c.ink, bold: true, width: INNER, align: 'center', leading: 1.12 });
}

/** As wide as the field with the number, the code in its middle. Returns where the field ends. */
function codeField(doc: Doc, c: Palette, url: string, y: number): number {
  const qr = 32;
  whiteField(doc, c, y, qr);
  drawQr(doc, c, url, (width - qr) / 2, y, qr);
  return y + qr;
}

/** A suitcase next to a parking sign; the "P" on the sign is the one from our logo. */
function parkedSuitcase(doc: Doc, c: Palette, x: number, y: number) {
  doc.save().translate(x, y).lineCap('round').lineJoin('round');
  doc.moveTo(0, 23.4).lineTo(38, 23.4).lineWidth(0.7).stroke(c.rose);
  // Suitcase.
  doc.path('M6.4 6 V1.6 Q6.4 0.6 7.4 0.6 H13 Q14 0.6 14 1.6 V6').lineWidth(1).stroke(c.white);
  doc.roundedRect(1.6, 5.4, 17.2, 16, 2.2).fill(c.white);
  for (const line of [6.4, 10.2, 14]) doc.moveTo(line, 8.6).lineTo(line, 18.2);
  doc.lineWidth(0.8).stroke(c.rose);
  for (const wheel of [5, 15.4]) doc.circle(wheel, 22, 1.3).fill(c.white);
  // Parking sign.
  doc.moveTo(30.5, 14).lineTo(30.5, 23).lineWidth(1.1).stroke(c.white);
  doc.roundedRect(23.5, 0, 14, 14, 2.4).fill(c.white);
  drawMark(doc, c.pink, 27, 2.4, 9.2);
  doc.restore();
}

/** Last page for the print shop, same size and position as the artwork. */
export function luggageDieLine(doc: Doc) {
  const spot = doc as unknown as { addSpotColor(name: string, c: number, m: number, y: number, k: number): void };
  spot.addSpotColor('CutContour', 0, 100, 0, 0);
  spot.addSpotColor('Perforation', 100, 0, 0, 0);
  doc.rect(0, 0, width, LUGGAGE.height);
  doc.circle(width / 2, LUGGAGE.hole.y, LUGGAGE.hole.diameter / 2);
  doc.lineWidth(0.25).stroke('CutContour' as never);
  doc.moveTo(0, TAG).lineTo(width, TAG).lineWidth(0.25).dash(1.5, { space: 1.5 }).stroke('Perforation' as never).undash();

  const note = (value: string, y: number, bold = false) =>
    text(doc, value, EDGE, y, { size: 2.7, colour: CMYK.ink, bold, width: INNER, leading: 1.45 });
  const y = note('Stanzform, nicht drucken', 22, true);
  note(
    [
      'Durchgezogen (CutContour): schneiden und bohren',
      'Gestrichelt (Perforation): perforieren',
      '',
      `Endformat ${width} × ${LUGGAGE.height} mm`,
      `Loch ${LUGGAGE.hole.diameter} mm`,
      'Beschnitt 3 mm',
      '',
      'Karton 300 g/m², ungestrichen, damit man darauf schreiben kann',
      '',
      'Jede Vorderseite hat eine andere Nummer. Alle Rückseiten sind gleich.',
      '',
      'Mit Gummikordel liefern, nicht eingezogen',
    ].join('\n'),
    y + 2,
  );
  note('Teil fürs Gepäck', TAG - 8);
  note('Abholschein für den Gast', TAG + 5);
}
