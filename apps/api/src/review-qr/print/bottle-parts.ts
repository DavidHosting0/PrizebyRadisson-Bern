import { askFor, drawQr, text, type Colour, type Doc, type Palette, type PrintJob } from './drawing';
import { CODE_FIELD } from './on-the-way';
import { ON_THE_WAY } from './print-texts';

/** Label for a half-litre bottle, about 65 mm thick. It goes once around and overlaps. */
export const BOTTLE = { width: 212, height: 60, overlap: 8 };
export const AROUND = BOTTLE.width - BOTTLE.overlap;
/** Room for what the law and the bottler want on the label. */
export const DETAILS = { x: 164, y: 9, width: 34, height: 37 };
/** Saying and drawing must be seen together without turning the bottle: nothing important after 86 mm. */
export const FRONT = { x: 11.5, width: 51 };
const CODE = { x: 96, y: 9 };

/** Draws a pattern so that it meets where the label overlaps. */
export function around(doc: Doc, draw: () => void) {
  for (const shift of [-AROUND, 0, AROUND]) {
    doc.save().translate(shift, 0);
    draw();
    doc.restore();
  }
}

type Swing = [high: number, count: number, shift: number];

/** Hills or water around the whole bottle, filled down to the lower edge. Whole waves only, for the seam. */
export function wave(y: number, swings: Swing[], bleed: number): string {
  const turn = (count: number) => (2 * Math.PI * count) / AROUND;
  const at = (x: number) => swings.reduce((sum, [high, count, shift]) => sum + high * Math.sin(turn(count) * x + 2 * Math.PI * shift), y);
  const slope = (x: number) => swings.reduce((sum, [high, count, shift]) => sum + high * turn(count) * Math.cos(turn(count) * x + 2 * Math.PI * shift), 0);
  const step = 4;
  let path = `M${-bleed} ${at(-bleed)}`;
  for (let x = -bleed; x < BOTTLE.width + bleed; x += step) {
    const [next, third] = [x + step, step / 3];
    path += ` C${x + third} ${at(x) + slope(x) * third} ${next - third} ${at(next) - slope(next) * third} ${next} ${at(next)}`;
  }
  return `${path} V${BOTTLE.height + bleed} H${-bleed} Z`;
}

/** Size at which a line fills the front, up to a maximum. */
export function fit(doc: Doc, line: string, max: number, width = FRONT.width): number {
  return Math.min(max, width / doc.font('semibold').fontSize(1).widthOfString(line));
}

/** One line of a headline. `baseline` is where the letters stand; the font's line starts 1 em above. */
export function line(doc: Doc, value: string, x: number, baseline: number, size: number, colour: Colour) {
  text(doc, value, x - size * 0.03, baseline - size, { size, colour, bold: true, width: 120 });
}

/** Code with the question next to it. `gap` moves the request below a drawing or a waterline. */
export function code(doc: Doc, c: Palette, job: PrintJob, colours: { question: Colour; ask: Colour; english?: Colour }, gap?: number) {
  drawQr(doc, c, job.url, CODE.x, CODE.y, CODE_FIELD);
  const left = CODE.x + CODE_FIELD + 3.6;
  const below = text(doc, ON_THE_WAY.de, left, CODE.y - 1, { size: 5.4, colour: colours.question, bold: true, width: 34, leading: 1.08 });
  const next = text(doc, ON_THE_WAY.en, left, below + 0.6, { size: 2.7, colour: colours.english ?? colours.question, width: 34 });
  const ask = askFor(job.placement);
  const last = text(doc, ask.de, left, gap ?? next + 1.8, { size: 2.7, colour: colours.ask, bold: true, width: 30 });
  text(doc, ask.en, left, last + 0.5, { size: 2.5, colour: gap ? colours.ask : (colours.english ?? colours.ask), width: 30 });
}
