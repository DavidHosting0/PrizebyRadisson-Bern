import type { Colour, Doc } from './drawing';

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
export const OUTER = CUP.top / 2 / cone - CUP.rim;
const INNER = OUTER - CUP.wrap;
/** Once around the cup, measured along the upper edge. */
export const AROUND = 2 * Math.PI * cone * OUTER;
export const START = -AROUND / 2;
export const END = AROUND / 2 + CUP.overlap;
const halfAngle = (END - START) / 2 / OUTER;

/** The flat sheet the wrap is cut from. */
export const CUP_SHEET = {
  width: Math.ceil(2 * OUTER * Math.sin(halfAngle)),
  height: Math.ceil(OUTER - INNER * Math.cos(halfAngle)),
};

const centre = { x: CUP_SHEET.width / 2, y: OUTER };
const angle = (u: number) => (u - CUP.overlap / 2) / OUTER;
export const point = (u: number, s: number) => {
  const r = OUTER - s;
  return [centre.x + r * Math.sin(angle(u)), centre.y - r * Math.cos(angle(u))] as const;
};

/** Curved band between two heights, by default all the way around. */
export function band(from: number, to: number, u1 = START, u2 = END): string {
  const [a, b, c, d] = [point(u1, from), point(u2, from), point(u2, to), point(u1, to)];
  return `M${a.join(' ')} A${OUTER - from} ${OUTER - from} 0 0 1 ${b.join(' ')} L${c.join(' ')} A${OUTER - to} ${OUTER - to} 0 0 0 ${d.join(' ')} Z`;
}

/** Outline of the wrap, larger by the bleed. */
export const cupOutline = (bleed = 0) => band(-bleed, CUP.wrap + bleed, START - bleed, END + bleed);

/** Draws upright at one place of the cup: (0, 0) is u and s. */
export function at(doc: Doc, u: number, s: number, draw: () => void) {
  doc.save().rotate((angle(u) * 180) / Math.PI, { origin: [centre.x, centre.y] });
  doc.translate(centre.x, s);
  draw();
  doc.restore();
}

/** Text that follows the curve, letter by letter. Returns the height below it. */
export function curved(doc: Doc, value: string, u: number, s: number, style: { size: number; colour: Colour; bold?: boolean; leading?: number }): number {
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

/** Path through places given as [u, s]: straight on the cup, slightly curved on the flat sheet. */
export function trace(places: ReadonlyArray<readonly [number, number]>, close = false): string {
  const dots: string[] = [];
  places.forEach(([u, s], i) => {
    const next = places[i + 1];
    if (!next) return dots.push(point(u, s).join(' '));
    const steps = Math.max(1, Math.ceil(Math.abs(next[0] - u) / 4));
    for (let n = 0; n < steps; n++) dots.push(point(u + ((next[0] - u) * n) / steps, s + ((next[1] - s) * n) / steps).join(' '));
  });
  return `M${dots.join(' L')}${close ? ' Z' : ''}`;
}
