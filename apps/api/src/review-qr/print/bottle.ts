import type { ReviewBottleDesign } from '@housekeeping/shared';
import { BOTTLE_DRAWINGS } from './bottle-designs';
import { AROUND, BOTTLE, DETAILS } from './bottle-parts';
import { CMYK, text, type Doc, type PrintJob, type Side } from './drawing';

export { BOTTLE };

const { width, height } = BOTTLE;

/** `details` keeps the white field free; labels from the office printer are glued next to the original one. */
export function bottleLabel(job: PrintJob, details: boolean): Side {
  return {
    width,
    height,
    draw(doc, c, bleed) {
      (BOTTLE_DRAWINGS[job.design as ReviewBottleDesign] ?? BOTTLE_DRAWINGS.CLASSIC)(doc, c, job, bleed);
      if (details) doc.roundedRect(DETAILS.x, DETAILS.y, DETAILS.width, DETAILS.height, 2.2).fill(c.white);
    },
  };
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
