import { BEARS } from './bottle-bears';
import { askFor, background, CMYK, drawLogo, drawMark, drawQr, text, textHeight, type Doc, type Palette, type PrintJob, type Side } from './drawing';
import { CODE_FIELD } from './on-the-way';
import { BOTTLES, ON_THE_WAY, type PrintText } from './print-texts';

/** Label for a half-litre bottle, about 65 mm thick. It goes once around and overlaps. */
export const BOTTLE = { width: 212, height: 60, overlap: 8 };

const { width, height } = BOTTLE;
const AROUND = width - BOTTLE.overlap;
/** Headline and bear must be seen together without turning the bottle, so the headline stays narrow. */
const FRONT = { x: 11.5, width: 51 };
const BEAR = 74;
const CODE = { x: 96, y: 9 };
/** Room for what the law and the bottler want on the label. */
const DETAILS = { x: 164, y: 9, width: 34, height: 37 };
/** Height of the water. The headline stands dry above it and gets wet below. */
const WATER = 27.6;

/** `details` keeps the white field free; labels from the office printer are glued next to the original one. */
export function bottleLabel(job: PrintJob, details: boolean): Side {
  const design = job.design in BOTTLES ? (job.design as keyof typeof BOTTLES) : 'CLASSIC';
  const [title, bear] = [BOTTLES[design], BEARS[design]];
  return {
    width,
    height,
    draw(doc, c, bleed) {
      const surface = wave(WATER, [0.55, 3, 0.07], [0.35, 5, 0.62], bleed);
      background(doc, c.blush, width, height, bleed);
      if (!details) drawMark(doc, c.rose, 167, 9, 37);
      headline(doc, title, c.ink);
      doc.save().translate(BEAR, WATER + 1);
      bear.behind(doc, c);
      doc.restore();
      doc.path(surface).fill(c.pink);
      doc.save().path(surface).clip();
      headline(doc, title, c.white);
      if (!details) drawMark(doc, c.pinkSoft, 167, 9, 37);
      doc.restore();
      doc.save().translate(BEAR, WATER + 1);
      bear.front?.(doc, c);
      doc.restore();
      doc.path(wave(53, [1.4, 3, 0.2], [0.7, 4, 0.2], bleed)).fill(c.pinkSoft);

      const small = { size: 4.3, colour: c.white, width: FRONT.width, leading: 1.2 };
      text(doc, title.en, FRONT.x + 0.3, 43.6 - textHeight(doc, title.en, small) / 2, small);
      drawLogo(doc, c.white, BEAR - 8, 39, 15);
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

/** Lines as wide as the front, unless they are short. Drawn twice: in black, and in white where the water is. */
function headline(doc: Doc, title: PrintText, colour: Palette['ink']) {
  const [dry, wet] = title.de.split('\n') as [string, string];
  const fit = (line: string, max: number) => Math.min(max, FRONT.width / doc.font('semibold').fontSize(1).widthOfString(line));
  const [upper, lower] = [fit(dry, 9), fit(wet, 12.4)];
  // Only the feet get wet, more of it would look crossed out. Capitals are 0.7 em high, the font's line starts 1 em above.
  const depth = WATER + lower * 0.11;
  const line = (value: string, size: number, baseline: number) => text(doc, value, FRONT.x - size * 0.03, baseline - size, { size, colour, bold: true, width: 120 });
  line(dry, upper, depth - lower * 0.7 - 4.3);
  line(wet, lower, depth);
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
