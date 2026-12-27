import { background, CMYK, drawLogo, drawMark, drawQr, logoHeight, text, type Doc, type Palette, type PrintJob, type Side } from './drawing';
import { LUGGAGE_TEXTS } from './print-texts';
import { fitting } from './sayings';

/**
 * Luggage tag for guests who leave their bags after check-out: one long strip with the same number
 * twice. The upper part hangs on the bag, the lower part comes off and stays with the guest.
 * Both parts carry a code of their own.
 */

const TAG = 164;
const SLIP = 116;
export const LUGGAGE = { width: 49, height: TAG + SLIP, tag: TAG, slip: SLIP, hole: { y: 9, diameter: 6 } };

const { width } = LUGGAGE;
const EDGE = 5;
const INNER = width - EDGE * 2;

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

export function luggageFront(job: PrintJob, number: string): Side {
  return {
    width,
    height: LUGGAGE.height,
    draw(doc, c, bleed) {
      background(doc, c.blush, width, LUGGAGE.height, bleed);
      doc.rect(-bleed, -bleed, width + bleed * 2, TAG + bleed).fill(c.pink);
      tagPart(doc, c, job.url, number);
      doc.save().translate(0, TAG);
      slipPart(doc, c, job.luggage!.slipUrl, number);
      doc.restore();
    },
  };
}

/** The same on every tag and without a number, so a sheet that slips in the printer mixes nothing up. */
export function luggageBack(): Side {
  return {
    width,
    height: LUGGAGE.height,
    draw(doc, c, bleed) {
      background(doc, c.white, width, LUGGAGE.height, bleed);
      holeMark(doc, c);
      const logo = 30;
      for (const middle of [TAG / 2, TAG + SLIP / 2]) drawLogo(doc, c.ink, (width - logo) / 2, middle - logoHeight(logo) / 2, logo);
    },
  };
}

function holeMark(doc: Doc, c: Palette) {
  const { y, diameter } = LUGGAGE.hole;
  doc.circle(width / 2, y, diameter / 2 + 1.6).fill(c.white);
  doc.circle(width / 2, y, diameter / 2).lineWidth(0.2).stroke(c.line);
}

function tagPart(doc: Doc, c: Palette, url: string, number: string) {
  holeMark(doc, c);
  const { title } = LUGGAGE_TEXTS.tag;
  const y = text(doc, title.de, EDGE, 15.2, { size: fitting(doc, 'semibold', title.de, INNER), colour: c.white, bold: true, width, leading: 1.02 });
  text(doc, title.en, EDGE, y + 1.4, { size: 3.4, colour: c.white, width: INNER });
  parkedSuitcase(doc, c, EDGE, 42.4);

  // White field: the number to find the bag, and room to write on.
  const top = 69;
  doc.roundedRect(EDGE, top, INNER, 27, 2.2).fill(c.white);
  bigNumber(doc, c, number, top + 0.6);
  text(doc, LUGGAGE_TEXTS.tag.name, EDGE + 3, top + 16.6, { size: 2.3, colour: c.muted, width: INNER });
  doc.moveTo(EDGE + 3, top + 24.4).lineTo(width - EDGE - 3, top + 24.4).lineWidth(0.2).stroke(c.line);

  codeAndAsk(doc, c, url, 99.5, c.white, c.white);
  drawLogo(doc, c.white, EDGE, TAG - EDGE - logoHeight(14), 14);
}

function slipPart(doc: Doc, c: Palette, url: string, number: string) {
  const { name, title, show } = LUGGAGE_TEXTS.slip;
  const y = text(doc, `${name.de} · ${name.en}`, EDGE, 5, { size: 2.5, colour: c.muted, width: INNER });
  const below = text(doc, title.de, EDGE, y + 0.6, { size: 6.6, colour: c.ink, bold: true, width, leading: 1.04 });
  text(doc, title.en, EDGE, below + 1, { size: 2.9, colour: c.muted, width: INNER });

  const top = 29.5;
  doc.roundedRect(EDGE, top, INNER, 23, 2.2).fill(c.white);
  bigNumber(doc, c, number, top + 0.2);
  const line = text(doc, show.de, EDGE + 3, top + 15.6, { size: 2.3, colour: c.ink, width: INNER - 6 });
  text(doc, show.en, EDGE + 3, line, { size: 2.1, colour: c.muted, width: INNER - 6 });

  codeAndAsk(doc, c, url, 55.5, c.ink, c.muted);
  drawLogo(doc, c.ink, EDGE, SLIP - EDGE - logoHeight(14), 14);
}

function bigNumber(doc: Doc, c: Palette, number: string, y: number) {
  text(doc, number, EDGE, y, { size: 14, colour: c.ink, bold: true, width: INNER, align: 'center', leading: 1.12 });
}

function codeAndAsk(doc: Doc, c: Palette, url: string, y: number, main: Palette['ink'], second: Palette['ink']) {
  const qr = 32;
  drawQr(doc, c, url, EDGE, y, qr);
  const { de, en } = LUGGAGE_TEXTS.ask;
  const below = text(doc, de, EDGE, y + qr + 2, { size: 2.7, colour: main, bold: true, width: INNER });
  text(doc, en, EDGE, below + 0.4, { size: 2.3, colour: second, width: INNER });
}

/** A suitcase next to a parking sign; the "P" on the sign is the one from our logo. */
function parkedSuitcase(doc: Doc, c: Palette, x: number, y: number) {
  doc.save().translate(x, y).lineCap('round').lineJoin('round');
  doc.moveTo(0, 23.4).lineTo(39, 23.4).lineWidth(0.7).stroke(c.rose);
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
