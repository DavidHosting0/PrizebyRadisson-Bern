import type { ReviewBottleDesign } from '@housekeeping/shared';
import type { Colour, Doc, Palette } from './drawing';

/**
 * The Bernese bear on its way home, a different one for every saying. (0, 0) is the water in front
 * of it: `behind` is drawn before the water and disappears in it, `front` floats on top.
 */
type Bear = { behind: (doc: Doc, c: Palette) => void; front?: (doc: Doc, c: Palette) => void };

const SIDES = [-1, 1];

// ─── Parts ────────────────────────────────────────────────────────────────────

function body(doc: Doc, c: Palette) {
  doc.ellipse(0, 1, 6.6, 6).fill(c.pink);
}

function head(doc: Doc, c: Palette) {
  for (const side of SIDES) {
    doc.circle(side * 3.9, -12.9, 1.9).fill(c.pink);
    doc.circle(side * 3.9, -12.9, 0.95).fill(c.rose);
  }
  doc.ellipse(0, -9, 5.6, 5.2).fill(c.pink);
  doc.ellipse(0, -6.9, 2.7, 2.1).fill(c.blush);
  doc.ellipse(0, -7.9, 1.05, 0.72).fill(c.ink);
}

function line(doc: Doc, path: string, colour: Colour, width = 0.4) {
  doc.path(path).lineWidth(width).lineCap('round').lineJoin('round').stroke(colour);
}

const smile = (doc: Doc, c: Palette) => line(doc, 'M-1.1 -6.2 Q0 -5.3 1.1 -6.2', c.ink);

function eyes(doc: Doc, c: Palette, y = -10.1) {
  for (const side of SIDES) doc.circle(side * 2.3, y, 0.62).fill(c.ink);
}

function shades(doc: Doc, c: Palette) {
  for (const side of SIDES) {
    doc.path(`M${side * 0.55} -11.4 H${side * 4.5} Q${side * 4.4} -8.9 ${side * 2.6} -8.9 Q${side * 0.9} -8.9 ${side * 0.55} -11.4 Z`).fill(c.ink);
  }
  doc.rect(-0.8, -11.4, 1.6, 0.55).fill(c.ink);
}

function paw(doc: Doc, c: Palette, x: number, y: number, turn = 0) {
  doc.save().translate(x, y).rotate(turn).roundedRect(-1.8, -2.5, 3.6, 5, 1.8).fill(c.pink).restore();
}

// ─── Bears ────────────────────────────────────────────────────────────────────

/** Holds on to its suitcase, which lies on its side: wheels at one end, handle at the other. */
const suitcase: Bear = {
  behind(doc, c) {
    body(doc, c);
    head(doc, c);
    smile(doc, c);
    shades(doc, c);
  },
  front(doc, c) {
    doc.rotate(-5);
    line(doc, 'M9 -0.2 H11.3 Q12.3 -0.2 12.3 0.8 V4 Q12.3 5 11.3 5 H9', c.white, 0.8);
    for (const wheel of [-0.7, 5.5]) doc.roundedRect(-12, wheel - 1.1, 3, 2.2, 1.1).fill(c.ink);
    doc.roundedRect(-10.4, -2.8, 20, 10.4, 2.2).fill(c.white);
    for (const y of [0.3, 2.6, 4.9]) line(doc, `M-7.6 ${y} H6.8`, c.rose, 0.75);
    for (const side of SIDES) paw(doc, c, side * 5, -1.9);
  },
};

/** Drifts in a swim ring with its eyes closed. */
const ring: Bear = {
  behind(doc, c) {
    body(doc, c);
    head(doc, c);
    smile(doc, c);
    for (const side of SIDES) line(doc, `M${side * 2.3 - 1} -10.3 Q${side * 2.3} -9.3 ${side * 2.3 + 1} -10.3`, c.ink, 0.45);
  },
  front(doc, c) {
    const outline = 'M-11 1.4 C-11 -1.6 -6 -3 -5 -2.2 C-3.4 -0.6 3.4 -0.6 5 -2.2 C6 -3 11 -1.6 11 1.4 C11 5 5.6 6.6 0 6.6 C-5.6 6.6 -11 5 -11 1.4 Z';
    doc.path(outline).fill(c.white);
    doc.save().path(outline).clip();
    for (const x of [-8.6, -2.9, 2.9, 8.6]) {
      doc.path(`M${x * 0.62 - 1.2} -4 H${x * 0.62 + 1.2} L${x + 1.5} 8 H${x - 1.5} Z`).fill(c.pinkSoft);
    }
    doc.restore();
    paw(doc, c, -6.6, -1.7, 38);
    paw(doc, c, 6.6, -1.7, -38);
  },
};

/** Cannot hold back the tears; that is where the water comes from. */
const tears: Bear = {
  behind(doc, c) {
    body(doc, c);
    head(doc, c);
    eyes(doc, c);
    for (const side of SIDES) {
      line(doc, `M${side * 1.5} -12.1 L${side * 3.3} -11.5`, c.ink, 0.45);
      doc.ellipse(side * 2.7, -8.9, 0.75, 0.55).fill(c.white);
      // Drops on a wide arc from the eye down to the water.
      for (const [x, y, r] of [[6.7, -10.4, 0.8], [8.7, -9, 0.95], [10.2, -6.5, 1.05], [11.1, -3.4, 1.15]] as const) {
        const lean = Math.atan2(0.9 + (x - 6) * 0.75, 1.5);
        doc.save().translate(side * x, y).rotate(side * (-90 + (lean * 180) / Math.PI));
        doc.path(`M0 ${-r * 1.7} C${r * 0.4} ${-r * 0.8} ${r} ${-r * 0.3} ${r} ${r * 0.25} A${r} ${r} 0 0 1 ${-r} ${r * 0.25} C${-r} ${-r * 0.3} ${-r * 0.4} ${-r * 0.8} 0 ${-r * 1.7} Z`).fill(c.pinkSoft);
        doc.restore();
      }
    }
    line(doc, 'M-1 -5.7 Q0 -6.5 1 -5.7', c.ink);
  },
};

/** Behind the bar with a bow tie, and honest about the glass. */
const barkeeper: Bear = {
  behind(doc, c) {
    body(doc, c);
    head(doc, c);
    eyes(doc, c);
    line(doc, 'M-3.2 -11.7 L-1.5 -11.5', c.ink, 0.5);
    line(doc, 'M1.4 -12.2 Q2.4 -13 3.4 -12.3', c.ink, 0.5);
    line(doc, 'M-0.9 -5.9 L1 -6.2', c.ink);
    doc.path('M0 -2.7 L-2.8 -4.1 V-1.3 Z M0 -2.7 L2.8 -4.1 V-1.3 Z').fill(c.ink);
    doc.circle(0, -2.7, 0.6).fill(c.ink);
    line(doc, 'M4.8 0.5 Q8.6 0.4 9.6 -3.2', c.pink, 3.4);
    line(doc, 'M10 -8.6 V-1.4 M7.9 -1.2 H12.1', c.ink, 0.5);
    doc.path('M5.6 -14 H14.4 L10 -8.4 Z').fill(c.white);
    doc.path('M7.1 -12.1 H12.9 L10 -8.4 Z').fill(c.pinkSoft);
    line(doc, 'M5.6 -14 H14.4 L10 -8.4 Z', c.ink, 0.5);
    line(doc, 'M11 -10.8 L13.4 -15.8', c.ink, 0.4);
    doc.circle(11.2, -11.3, 0.95).fill(c.rose);
    paw(doc, c, 9.8, -4.6, 0);
  },
};

/** Home can wait, the bottle cannot. */
const thirsty: Bear = {
  behind(doc, c) {
    body(doc, c);
    head(doc, c);
    for (const side of SIDES) line(doc, `M${side * 2.3 - 0.9} -9.9 Q${side * 2.3} -10.9 ${side * 2.3 + 0.9} -9.9`, c.ink, 0.45);
    line(doc, 'M4.6 0.5 Q8.4 -0.6 8.3 -5', c.pink, 3.4);
    const bottle = 'M0 -1 H1 C2 -1.2 2.2 -2.7 3.9 -2.7 H10.6 Q11.6 -2.7 11.6 -1.7 V1.7 Q11.6 2.7 10.6 2.7 H3.9 C2.2 2.7 2 1.2 1 1 H0 Z';
    doc.save().translate(0.7, -5.7).rotate(-27);
    doc.path(bottle).fill(c.white);
    doc.rect(4.9, -2.7, 4, 5.4).fill(c.pinkSoft);
    line(doc, bottle, c.ink, 0.5);
    doc.restore();
    paw(doc, c, 8.2, -6.6, 24);
  },
};

/** Only the mask and the snorkel still look out of the water. */
const diver: Bear = {
  behind(doc, c) {
    doc.translate(0, 4.6);
    head(doc, c);
    line(doc, 'M5 -4.2 Q8.2 -4.4 8.2 -8 V-17.4', c.ink, 1.5);
    line(doc, 'M8.2 -15.6 V-17.4', c.pinkSoft, 1.5);
    doc.roundedRect(-4.9, -12.7, 9.8, 4.6, 2).lineWidth(0.8).fillAndStroke(c.white, c.ink);
    eyes(doc, c, -10.4);
  },
  front(doc, c) {
    for (const [x, y, r] of [[-7.2, 3.4, 0.9], [-5.4, 6.6, 0.55], [-8.6, 7.4, 0.45], [6.2, 4.6, 0.6], [7.6, 7.2, 0.95]] as const) {
      doc.circle(x, y, r).lineWidth(0.35).stroke(c.white);
    }
    for (const x of [-1, 1]) line(doc, `M${x * 7} 0.7 Q${x * 9} 1.7 ${x * 11} 0.7`, c.rose, 0.45);
  },
};

export const BEARS: Record<'CLASSIC' | ReviewBottleDesign, Bear> = {
  CLASSIC: suitcase,
  BOTTLE_LIQUID: ring,
  BOTTLE_TEARS: tears,
  BOTTLE_GIN: barkeeper,
  BOTTLE_THIRST: thirsty,
  BOTTLE_DIVE: diver,
};
