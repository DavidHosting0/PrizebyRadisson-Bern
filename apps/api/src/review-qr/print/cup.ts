import type { ReviewCupDesign } from '@housekeeping/shared';
import { CUP_DRAWINGS } from './cup-designs';
import { at, CUP, cupOutline, CUP_SHEET, END, point } from './cup-parts';
import { CMYK, text, type Doc, type PrintJob, type Side } from './drawing';

export { cupOutline, CUP_SHEET };

export function cupWrap(job: PrintJob): Side {
  return {
    ...CUP_SHEET,
    draw(doc, c, bleed) {
      doc.path(cupOutline(bleed)).clip();
      (CUP_DRAWINGS[job.design as ReviewCupDesign] ?? CUP_DRAWINGS.CLASSIC)(doc, c, job, bleed);
    },
  };
}

/** Second page for the print shop, same size and position as the artwork. */
export function cupDieLine(doc: Doc) {
  const spot = doc as unknown as { addSpotColor(name: string, c: number, m: number, y: number, k: number): void };
  spot.addSpotColor('CutContour', 0, 100, 0, 0);
  doc.path(cupOutline()).lineWidth(0.25).stroke('CutContour' as never);
  const [from, to] = [point(END - CUP.overlap, 0), point(END - CUP.overlap, CUP.wrap)];
  doc.moveTo(...from).lineTo(...to).lineWidth(0.2).dash(1.5, { space: 1.5 }).stroke(CMYK.muted).undash();
  at(doc, CUP.overlap / 2, 14, () => {
    const y = text(doc, 'Stanzform, nicht drucken', -60, 0, { size: 3.4, colour: CMYK.ink, bold: true, width: 120 });
    text(
      doc,
      [
        `Abwicklung für einen Becher von 8 oz: oben ${CUP.top} mm, unten ${CUP.base} mm, ${CUP.height} mm hoch.`,
        `Der Trinkrand bleibt ${CUP.rim} mm frei. Rechts ${CUP.overlap} mm zum Überlappen. Beschnitt 3 mm.`,
        '',
        'Jeder Becher ist etwas anders: Bitte das Motiv in die Vorlage des Becherherstellers einpassen',
        'und den QR-Code dabei nicht verzerren und nicht verkleinern.',
      ].join('\n'),
      -60,
      y + 2,
      { size: 2.8, colour: CMYK.ink, width: 130, leading: 1.45 },
    );
  });
}
