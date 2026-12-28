import { askFor, background, CMYK, drawLogo, drawMark, drawQr, text, type Doc, type Palette, type PrintJob, type Side } from './drawing';
import { CODE_FIELD } from './on-the-way';
import { BOTTLE as TITLE, ON_THE_WAY } from './print-texts';

/** Label for a half-litre bottle, about 65 mm thick. It goes once around and overlaps. */
export const BOTTLE = { width: 212, height: 60, overlap: 8 };

const { width, height } = BOTTLE;
const AROUND = width - BOTTLE.overlap;
/** Front of the bottle: as wide as the eye sees of a round bottle without turning it. */
const FRONT = { x: 11, width: 62 };
const BEAR = 86.2;
const CODE = { x: 102, y: 9 };
/** Room for what the law and the bottler want on the label. */
const DETAILS = { x: 168, y: 9, width: 32, height: 37 };
/** Height of the water. The headline stands dry above it and gets wet below. */
const WATER = 27.6;

/** `details` keeps the white field free; labels from the office printer are glued next to the original one. */
export function bottleLabel(job: PrintJob, details: boolean): Side {
  return {
    width,
    height,
    draw(doc, c, bleed) {
      const surface = wave(WATER, [0.8, 3, 0.07], [0.45, 5, 0.62], bleed);
      background(doc, c.blush, width, height, bleed);
      if (!details) drawMark(doc, c.rose, 171, 9, 37);
      headline(doc, c.ink);
      bear(doc, c, BEAR, WATER + 1);
      doc.path(surface).fill(c.pink);
      doc.save().path(surface).clip();
      headline(doc, c.white);
      if (!details) drawMark(doc, c.pinkSoft, 171, 9, 37);
      doc.restore();
      suitcase(doc, c, BEAR, WATER + 1);
      doc.path(wave(53, [1.4, 3, 0.2], [0.7, 4, 0.2], bleed)).fill(c.pinkSoft);

      text(doc, TITLE.en, FRONT.x + 0.3, 40.2, { size: 4.4, colour: c.white, width: FRONT.width });
      drawLogo(doc, c.white, FRONT.x + FRONT.width - 17, 37.6, 17);
      code(doc, c, job);
      if (details) doc.roundedRect(DETAILS.x, DETAILS.y, DETAILS.width, DETAILS.height, 2.2).fill(c.white);
    },
  };
}

type Swing = [high: number, count: number, shift: number];

/** Water around the whole bottle. Whole waves only, so the pattern meets where the label overlaps. */
function wave(y: number, a: Swing, b: Swing, bleed: number): string {
  const turn = (count: number) => (2 * Math.PI * count) / AROUND;
  const at = (x: number) => [a, b].reduce((sum, [high, count, shift]) => sum + high * Math.sin(turn(count) * x + 2 * Math.PI * shift), y);
  const slope = (x: number) => [a, b].reduce((sum, [high, count, shift]) => sum + high * turn(count) * Math.cos(turn(count) * x + 2 * Math.PI * shift), 0);
  const step = 4;
  let path = `M${-bleed} ${at(-bleed)}`;
  for (let x = -bleed; x < width + bleed; x += step) {
    const [next, third] = [x + step, step / 3];
    path += ` C${x + third} ${at(x) + slope(x) * third} ${next - third} ${at(next) - slope(next) * third} ${next} ${at(next)}`;
  }
  return `${path} V${height + bleed} H${-bleed} Z`;
}

/** Both lines as wide as the front. Drawn twice: in black, and in white where the water is. */
function headline(doc: Doc, colour: Palette['ink']) {
  const [dry, wet] = TITLE.de.split('\n') as [string, string];
  const fit = (line: string) => FRONT.width / doc.font('semibold').fontSize(1).widthOfString(line);
  const [small, large] = [fit(dry), fit(wet)];
  text(doc, dry, FRONT.x, 6.4, { size: small, colour, bold: true, width: 120 });
  text(doc, wet, FRONT.x - 0.5, 16.2, { size: large, colour, bold: true, width: 120 });
}

/** The Bernese bear drifts home on the Aare, holding on to its suitcase. */
function bear(doc: Doc, c: Palette, x: number, y: number) {
  doc.save().translate(x, y);
  doc.ellipse(0, 1, 6.6, 6).fill(c.pink);
  for (const side of [-1, 1]) {
    doc.circle(side * 3.9, -12.9, 1.9).fill(c.pink);
    doc.circle(side * 3.9, -12.9, 0.95).fill(c.rose);
  }
  doc.ellipse(0, -9, 5.6, 5.2).fill(c.pink);
  doc.ellipse(0, -6.9, 2.7, 2.1).fill(c.blush);
  doc.ellipse(0, -7.9, 1.05, 0.72).fill(c.ink);
  doc.path('M-1.1 -6.2 Q0 -5.3 1.1 -6.2').lineWidth(0.4).lineCap('round').stroke(c.ink);
  for (const side of [-1, 1]) {
    doc.path(`M${side * 0.55} -11.4 H${side * 4.5} Q${side * 4.4} -8.9 ${side * 2.6} -8.9 Q${side * 0.9} -8.9 ${side * 0.55} -11.4 Z`).fill(c.ink);
  }
  doc.rect(-0.8, -11.4, 1.6, 0.55).fill(c.ink);
  doc.restore();
}

/** Lies on its side: wheels at one end, handle at the other, the bear's paws on top. */
function suitcase(doc: Doc, c: Palette, x: number, y: number) {
  doc.save().translate(x, y).rotate(-5);
  doc.path('M9 -0.2 H11.3 Q12.3 -0.2 12.3 0.8 V4 Q12.3 5 11.3 5 H9').lineWidth(0.8).stroke(c.white);
  for (const wheel of [-0.7, 5.5]) doc.roundedRect(-12, wheel - 1.1, 3, 2.2, 1.1).fill(c.ink);
  doc.roundedRect(-10.4, -2.8, 20, 10.4, 2.2).fill(c.white);
  for (const line of [0.3, 2.6, 4.9]) doc.moveTo(-7.6, line).lineTo(6.8, line);
  doc.lineWidth(0.75).lineCap('round').stroke(c.rose);
  for (const side of [-1, 1]) doc.roundedRect(side * 5 - 1.8, -4.4, 3.6, 5, 1.8).fill(c.pink);
  doc.restore();
}

/** The question stands dry, what to do is under water. */
function code(doc: Doc, c: Palette, job: PrintJob) {
  drawQr(doc, c, job.url, CODE.x, CODE.y, CODE_FIELD);
  const left = CODE.x + CODE_FIELD + 3.6;
  const below = text(doc, ON_THE_WAY.de, left, CODE.y - 1, { size: 5.4, colour: c.ink, bold: true, width: 34, leading: 1.08 });
  text(doc, ON_THE_WAY.en, left, below + 0.6, { size: 2.7, colour: c.muted, width: 34 });
  const ask = askFor(job.placement);
  const last = text(doc, ask.de, left, 32.4, { size: 2.7, colour: c.white, bold: true, width: 30 });
  text(doc, ask.en, left, last + 0.5, { size: 2.5, colour: c.white, width: 30 });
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
  const next = text(doc, 'Stanzform, nicht drucken', 6, 7, { size: 3.4, colour: CMYK.ink, bold: true, width: 120 });
  text(
    doc,
    [
      `Etikett ${width} × ${height} mm für eine Flasche von 0,5 Liter mit rund 65 mm Durchmesser.`,
      `Rechts ${BOTTLE.overlap} mm zum Überlappen. Beschnitt 3 mm.`,
      '',
      'Wasserfestes Etikett verwenden. Bei anderen Flaschen das Motiv in die Vorlage des Abfüllers',
      'einpassen und den QR-Code nicht verzerren und nicht verkleinern.',
    ].join('\n'),
    6,
    next + 2,
    { size: 2.8, colour: CMYK.ink, width: 145, leading: 1.45 },
  );
}
