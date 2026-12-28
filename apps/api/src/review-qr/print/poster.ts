import type { ReviewSaying } from '@housekeeping/shared';
import { askFor, background, drawLogo, drawMark, drawQr, logoHeight, text, type PrintJob, type Side } from './drawing';
import { HEADLINES, SAYINGS } from './print-texts';
import { drawScene, fitting, SCENES } from './sayings';

/**
 * A3 poster, 297 × 420 mm: the headline reads from across the room, the code scans from about
 * one metre, the drawing takes the rest. Nothing but colour comes closer than 24 mm to the edge.
 */

export const A3 = { width: 297, height: 420 };

const EDGE = 24;
const QR = 104;
const BOTTOM = A3.height - EDGE;
/** The drawing sits between the headline and this line. */
const FLOOR = BOTTOM - QR - 16;

export function poster(job: PrintJob): Side {
  const saying = job.design as ReviewSaying;
  const scene = saying in SCENES ? SCENES[saying] : null;
  const title = scene ? SAYINGS[saying] : HEADLINES[job.placement];
  const { width, height } = A3;
  const inner = width - EDGE * 2;
  return {
    width,
    height,
    draw(doc, c, bleed) {
      const tone = scene?.tone ?? 'pink';
      const onPink = tone === 'pink';
      background(doc, c[tone], width, height, bleed);
      if (!scene) drawMark(doc, c.pinkSoft, 104, 92, 480);

      const size = Math.min(scene ? 44 : 56, fitting(doc, 'semibold', title.de, inner + 6));
      const y = text(doc, title.de, EDGE, EDGE - size * 0.14, {
        size,
        colour: onPink ? c.white : c.ink,
        bold: true,
        width,
        leading: 1.04,
      });
      const top = text(doc, title.en, EDGE, y + 7, {
        size: Math.min(15, fitting(doc, 'regular', title.en, inner - 1)),
        colour: onPink ? c.white : c.muted,
        width: inner,
      });
      if (scene) drawScene(doc, c, scene, { top: top + 14, floor: FLOOR, width, edge: EDGE, bleed });

      drawQr(doc, c, job.url, EDGE, BOTTOM - QR, QR);
      const onDark = onPink || scene?.pinkBelow;
      const x = EDGE + QR + 13;
      const column = width - x - EDGE + 4;
      const ask = askFor(job.placement);
      const below = text(doc, ask.de, x, BOTTOM - QR - 1, {
        size: 11.2,
        colour: onDark ? c.white : c.ink,
        bold: true,
        width: column,
        leading: 1.22,
      });
      text(doc, ask.en, x, below + 3.5, { size: 8.6, colour: onDark ? c.white : c.muted, width: column, leading: 1.24 });
      drawLogo(doc, onDark ? c.white : c.ink, x, BOTTOM - logoHeight(42), 42);
    },
  };
}
