import { background, CMYK, drawLogo, drawMark, logoHeight, text, type Doc, type Palette, type PrintJob, type Side } from './drawing';
import { onTheWay } from './on-the-way';
import { BOTTLE as TITLE } from './print-texts';

/** Label for a half-litre bottle, about 65 mm thick. It goes once around and overlaps. */
export const BOTTLE = { width: 212, height: 60, overlap: 8 };

const { width, height } = BOTTLE;
const AROUND = width - BOTTLE.overlap;
const EDGE = 7;
/** Room for what the law and the bottler want on the label. */
const DETAILS = { x: 164, y: 6, width: 35, height: 34 };

/** `details` keeps the white field free; labels from the office printer are glued next to the original one. */
export function bottleLabel(job: PrintJob, details: boolean): Side {
  return {
    width,
    height,
    draw(doc, c, bleed) {
      background(doc, c.pink, width, height, bleed);
      const y = text(doc, TITLE.de, EDGE, 5, { size: 9.4, colour: c.white, bold: true, width: 90, leading: 1.04 });
      text(doc, TITLE.en, EDGE, y + 1.4, { size: 4, colour: c.white, width: 80 });
      wave(doc, c, 44, 2.2, 6, 0, bleed, 'pinkSoft');
      floatingSuitcase(doc, c, 56, 25.5);
      wave(doc, c, 48.5, 2, 8, 0.5, bleed, 'rose');
      drawLogo(doc, c.pink, EDGE, height - 2.6 - logoHeight(12), 12);
      onTheWay(doc, c, job, 91, 7, { column: 36, white: true });
      if (details) doc.roundedRect(DETAILS.x, DETAILS.y, DETAILS.width, DETAILS.height, 2.2).fill(c.white);
      else drawMark(doc, c.pinkSoft, 169, 6, 33);
    },
  };
}

/** Water around the whole bottle. Whole waves only, so the pattern meets where the label overlaps. */
function wave(doc: Doc, c: Palette, y: number, high: number, count: number, shift: number, bleed: number, colour: 'rose' | 'pinkSoft') {
  const long = AROUND / count;
  let x = (shift - 1) * long;
  let path = `M${x} ${y}`;
  while (x < width + bleed) {
    path += ` c${long / 4} ${-high * 1.4} ${long / 4} ${-high * 1.4} ${long / 2} 0 s${long / 4} ${high * 1.4} ${long / 2} 0`;
    x += long;
  }
  doc.path(`${path} V${height + bleed} H${(shift - 1) * long} Z`).fill(c[colour]);
}

/** Our guest's suitcase takes the water way home. */
function floatingSuitcase(doc: Doc, c: Palette, x: number, y: number) {
  doc.save().translate(x, y).rotate(-9, { origin: [9, 12] }).lineCap('round').lineJoin('round');
  doc.path('M5.6 3 V0.4 Q5.6 -0.8 6.8 -0.8 H13.2 Q14.4 -0.8 14.4 0.4 V3').lineWidth(1.1).stroke(c.white);
  doc.roundedRect(0, 3, 20, 21, 2.4).fill(c.white);
  for (const line of [5, 10, 15]) doc.moveTo(line, 6.4).lineTo(line, 21);
  doc.lineWidth(0.9).stroke(c.rose);
  doc.restore();
}

/** Second page for the print shop, same size and position as the artwork. */
export function bottleDieLine(doc: Doc) {
  const spot = doc as unknown as { addSpotColor(name: string, c: number, m: number, y: number, k: number): void };
  spot.addSpotColor('CutContour', 0, 100, 0, 0);
  doc.rect(0, 0, width, height).lineWidth(0.25).stroke('CutContour' as never);
  const { x, y } = DETAILS;
  doc.roundedRect(x, y, DETAILS.width, DETAILS.height, 2.2);
  doc.moveTo(AROUND, 0).lineTo(AROUND, height).lineWidth(0.2).dash(1.5, { space: 1.5 }).stroke(CMYK.muted).undash();
  text(doc, 'Weisses Feld für die Pflichtangaben und den Strichcode des Abfüllers', x + 3, y + 3, { size: 2.7, colour: CMYK.ink, width: DETAILS.width - 6, leading: 1.4 });
  const next = text(doc, 'Stanzform, nicht drucken', EDGE, 7, { size: 3.4, colour: CMYK.ink, bold: true, width: 120 });
  text(
    doc,
    [
      `Etikett ${width} × ${height} mm für eine Flasche von 0,5 Liter mit rund 65 mm Durchmesser.`,
      `Rechts ${BOTTLE.overlap} mm zum Überlappen. Beschnitt 3 mm.`,
      '',
      'Wasserfestes Etikett verwenden. Bei anderen Flaschen das Motiv in die Vorlage des Abfüllers',
      'einpassen und den QR-Code nicht verzerren und nicht verkleinern.',
    ].join('\n'),
    EDGE,
    next + 2,
    { size: 2.8, colour: CMYK.ink, width: 145, leading: 1.45 },
  );
}
