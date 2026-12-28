import { askFor, drawQr, text, type Doc, type Palette, type PrintJob } from './drawing';
import { ON_THE_WAY } from './print-texts';

/**
 * The code bends around the cup or bottle. The larger it is, the more it bends, and phones that look
 * down on it cannot read it any more: 21 mm without the white field reads better than 27 mm.
 */
export const CODE_FIELD = 27;

/** Code with the question next to it, for pieces the guest takes along (cups and the bottle). */
export function onTheWay(doc: Doc, c: Palette, job: PrintJob, x: number, y: number, size: { column: number; white: boolean }) {
  const { column, white } = size;
  drawQr(doc, c, job.url, x, y, CODE_FIELD);
  const left = x + CODE_FIELD + 4;
  const below = text(doc, ON_THE_WAY.de, left, y - 0.6, { size: 5.4, colour: white ? c.white : c.ink, bold: true, width: column, leading: 1.08 });
  const next = text(doc, ON_THE_WAY.en, left, below + 0.8, { size: 2.9, colour: white ? c.white : c.muted, width: column });
  const ask = askFor(job.placement);
  const last = text(doc, ask.de, left, next + 2, { size: 2.7, colour: white ? c.white : c.ink, bold: true, width: column - 4 });
  text(doc, ask.en, left, last + 0.4, { size: 2.5, colour: white ? c.white : c.muted, width: column - 4 });
}
