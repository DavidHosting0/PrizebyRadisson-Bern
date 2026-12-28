import type { ReviewCupDesign } from '@housekeeping/shared';
import { CMYK, drawLogo, drawMark, text, type Colour, type Doc, type Palette, type PrintJob, type Side } from './drawing';
import { onTheWay } from './on-the-way';
import { CUPS, type PrintText } from './print-texts';

/**
 * Wrap for a coffee cup to go. A cup is a cone, so its wrap is a curved strip: everything is placed
 * by the distance along the upper edge (u, 0 in the middle) and the distance below that edge (s).
 *
 * Common 8 oz cup: 80 mm at the top, 57 mm at the base, 90 mm high. The rim stays free, that is
 * where people drink. Every cup supplier has a template of its own, the artwork is moved into it.
 */
export const CUP = { top: 80, base: 57, height: 90, rim: 9, wrap: 77, overlap: 8 };

const slant = Math.hypot(CUP.height, (CUP.top - CUP.base) / 2);
const cone = (CUP.top - CUP.base) / 2 / slant;
/** Radius of the upper and the lower edge of the wrap. */
const OUTER = CUP.top / 2 / cone - CUP.rim;
const INNER = OUTER - CUP.wrap;
/** Once around the cup, measured along the upper edge. */
const AROUND = 2 * Math.PI * cone * OUTER;
const START = -AROUND / 2;
const END = AROUND / 2 + CUP.overlap;
const halfAngle = (END - START) / 2 / OUTER;

/** The flat sheet the wrap is cut from. */
export const CUP_SHEET = {
  width: Math.ceil(2 * OUTER * Math.sin(halfAngle)),
  height: Math.ceil(OUTER - INNER * Math.cos(halfAngle)),
};

const centre = { x: CUP_SHEET.width / 2, y: OUTER };
const angle = (u: number) => (u - CUP.overlap / 2) / OUTER;
const point = (u: number, s: number) => {
  const r = OUTER - s;
  return [centre.x + r * Math.sin(angle(u)), centre.y - r * Math.cos(angle(u))] as const;
};

/** Curved band between two heights, by default all the way around. */
function band(from: number, to: number, u1 = START, u2 = END): string {
  const [a, b, c, d] = [point(u1, from), point(u2, from), point(u2, to), point(u1, to)];
  return `M${a.join(' ')} A${OUTER - from} ${OUTER - from} 0 0 1 ${b.join(' ')} L${c.join(' ')} A${OUTER - to} ${OUTER - to} 0 0 0 ${d.join(' ')} Z`;
}

/** Outline of the wrap, larger by the bleed. */
export const cupOutline = (bleed = 0) => band(-bleed, CUP.wrap + bleed, START - bleed, END + bleed);

/** Draws upright at one place of the cup: (0, 0) is u and s. */
function at(doc: Doc, u: number, s: number, draw: () => void) {
  doc.save().rotate((angle(u) * 180) / Math.PI, { origin: [centre.x, centre.y] });
  doc.translate(centre.x, s);
  draw();
  doc.restore();
}

/** Text that follows the curve, letter by letter. Returns the height below it. */
function curved(doc: Doc, value: string, u: number, s: number, style: { size: number; colour: Colour; bold?: boolean; leading?: number }): number {
  const step = style.size * (style.leading ?? 1.28);
  value.split('\n').forEach((line, row) => {
    doc.font(style.bold ? 'semibold' : 'regular').fontSize(style.size).fillColor(style.colour);
    const top = s + row * step;
    // The letters stand on the line below them, which is a little shorter than the upper edge.
    const stretch = OUTER / (OUTER - top - style.size);
    [...line].forEach((letter, i) => {
      const width = doc.widthOfString(letter);
      const middle = doc.widthOfString(line.slice(0, i + 1)) - width / 2;
      at(doc, u + middle * stretch, top, () => doc.text(letter, -width / 2, 0, { lineBreak: false }));
    });
  });
  return s + value.split('\n').length * step;
}

type Draw = (doc: Doc, c: Palette, job: PrintJob, bleed: number) => void;

/** Left edges of the two sides that face each other: the saying, and the code. */
const SAYING = -101;
const CODE = 29;

function headline(doc: Doc, c: Palette, title: PrintText, main: Colour, second: Colour) {
  const y = curved(doc, title.de, SAYING, 6, { size: 10.2, colour: main, bold: true, leading: 1.04 });
  curved(doc, title.en, SAYING, y + 2.4, { size: 4.4, colour: second });
}

function code(doc: Doc, c: Palette, job: PrintJob, s: number, white: boolean) {
  at(doc, CODE + 34, s, () => onTheWay(doc, c, job, -34, 0, { column: 38, white }));
}

function hot(doc: Doc, colour: Colour, u: number, s: number) {
  curved(doc, `${CUPS.hot.de} · ${CUPS.hot.en}`, u, s, { size: 2.7, colour });
}

/** The roofs of Bern all the way around the cup. */
const bern: Draw = (doc, c, job, bleed) => {
  doc.path(cupOutline(bleed)).fill(c.blush);
  const ground = 63;
  // Houses all the way around, two rows. Whole numbers of houses, so the seam does not show.
  const row = (count: number, tall: number[], roof: number, colour: Colour, windows?: Colour) => {
    const w = AROUND / count;
    for (let i = -1; i <= count + 1; i++) {
      const h = tall[(i + tall.length) % tall.length]!;
      at(doc, START + i * w, ground, () => {
        doc.path(`M${-w / 2 - 0.2} 4 V${-h} L0 ${-h - roof} L${w / 2 + 0.2} ${-h} V4 Z`).fill(colour);
        if (windows) for (const x of [-w / 5, w / 5]) doc.roundedRect(x - 0.6, -h + 0.7, 1.2, 1.7, 0.6).fill(windows);
      });
    }
  };
  row(20, [9, 12, 8, 11, 10], 5, c.rose);
  at(doc, -68, ground - 3, () => {
    doc.scale(0.82);
    // Minster, clock tower and parliament.
    doc.path('M-27 3 V-13 H-25.8 V-18 L-22.6 -27 L-19.4 -18 V-13 H-18.2 V-7 L-15.4 -12 H-3 L-1 -7 V3 Z').fill(c.pinkSoft);
    doc.path('M4 3 V-14 H2.9 L4.5 -17.6 C6.7 -18.9 7.2 -20.6 7.4 -22.4 H6.7 L8.5 -26 L10.3 -22.4 H9.6 C9.8 -20.6 10.3 -18.9 12.5 -17.6 L14.1 -14 H13 V3 Z').fill(c.pink);
    doc.circle(8.5, -9.4, 2.7).fill(c.white);
    doc.moveTo(8.5, -9.4).lineTo(8.5, -11.1).moveTo(8.5, -9.4).lineTo(9.8, -8.6).lineWidth(0.4).stroke(c.pink);
    doc.path('M19 3 V-9 H24 V-11 H26.5 C26.5 -16.4 29.4 -18.8 31.7 -19.5 V-22 H32.6 V-19.5 C34.9 -18.8 37.8 -16.4 37.8 -11 H40.3 V-9 H45.3 V3 Z').fill(c.pinkSoft);
  });
  row(24, [2.8, 5, 3.2, 4.2], 4.6, c.pink, c.rose);
  doc.path(band(ground, CUP.wrap + bleed, START - bleed, END + bleed)).fill(c.pink);
  headline(doc, c, CUPS.classic, c.ink, c.muted);
  code(doc, c, job, 6, false);
  at(doc, CODE + 34, 66, () => drawLogo(doc, c.white, -34, 0, 14));
  hot(doc, c.white, SAYING, 69);
};

const open: Draw = (doc, c, job, bleed) => {
  doc.path(cupOutline(bleed)).fill(c.pink);
  headline(doc, c, CUPS.open, c.white, c.white);
  doc.path(band(69, 69.9, SAYING, SAYING + 64)).fill(c.rose);
  at(doc, -72, 42, () => {
    doc.lineCap('round').lineJoin('round');
    // Suitcase, packed and closed.
    doc.path('M-17 5 V1 Q-17 -0.4 -15.6 -0.4 H-6.4 Q-5 -0.4 -5 1 V5').lineWidth(1.3).stroke(c.white);
    doc.roundedRect(-25, 5, 28, 20.4, 2.8).fill(c.white);
    for (const x of [-18, -11, -4]) doc.moveTo(x, 9).lineTo(x, 21.4);
    doc.lineWidth(1).stroke(c.rose);
    for (const x of [-19.4, -2.6]) doc.circle(x, 25.8, 1.6).fill(c.white);
    // Cup, lid off.
    doc.path('M12.4 8 H27.6 L25.8 26 Q25.6 27 24.6 27 H15.4 Q14.4 27 14.2 26 Z').fill(c.white);
    drawMark(doc, c.pink, 17.4, 12.4, 9.4);
    doc.save().rotate(24, { origin: [27, 1] });
    doc.translate(3, -1.6);
    doc.path('M19 2.6 L20 -0.6 Q20.2 -1.2 20.9 -1.2 H33.1 Q33.8 -1.2 34 -0.6 L35 2.6 Z').fill(c.rose);
    doc.restore();
    for (const [x, y] of [[15.4, 5], [19.4, 4]] as const) doc.path(`M${x} ${y} c-1.8 -2.2 1.8 -3.6 0 -6`).lineWidth(1).stroke(c.white);
  });
  code(doc, c, job, 14, true);
  at(doc, CODE + 34, 60, () => drawLogo(doc, c.white, -34, 0, 18));
  hot(doc, c.white, CODE + 22, 66.4);
};

/** A railway line runs once around the cup, from check-out to the front door. */
const route: Draw = (doc, c, job, bleed) => {
  doc.path(cupOutline(bleed)).fill(c.blush);
  headline(doc, c, CUPS.route, c.ink, c.muted);
  code(doc, c, job, 5, false);
  const line = 44.5;
  doc.path(band(line - 1.7, line + 1.7, START - bleed, END + bleed)).fill(c.pink);
  const first = SAYING + 3;
  const step = (AROUND - 12) / CUPS.stops.length;
  CUPS.stops.forEach((stop, i) => {
    const u = first + i * step;
    at(doc, u, line, () => doc.circle(0, 0, 2.7).lineWidth(1.2).fillAndStroke(c.white, c.pink));
    const y = curved(doc, stop.de, u - 3, line + 4.6, { size: 3.7, colour: c.ink, bold: true });
    curved(doc, stop.en, u - 3, y, { size: 3.1, colour: c.muted });
  });
  at(doc, SAYING, 62.5, () => drawLogo(doc, c.ink, 0, 0, 14));
  hot(doc, c.muted, CODE, 67);
};

const CUP_DRAWINGS: Record<ReviewCupDesign, Draw> = { CUP_OPEN: open, CUP_ROUTE: route };

export function cupWrap(job: PrintJob): Side {
  return {
    ...CUP_SHEET,
    draw(doc, c, bleed) {
      doc.path(cupOutline(bleed)).clip();
      (CUP_DRAWINGS[job.design as ReviewCupDesign] ?? bern)(doc, c, job, bleed);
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
