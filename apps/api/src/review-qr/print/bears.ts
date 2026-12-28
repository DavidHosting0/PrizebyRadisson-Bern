import type { Colour, Doc, Palette } from './drawing';

/**
 * The Bernese bear on its way home, for bottles and cups. (0, 0) is the water in front
 * of it: `behind` is drawn before the water and disappears in it, `front` floats on top.
 */
type Bear = { behind: (doc: Doc, c: Palette) => void; front?: (doc: Doc, c: Palette) => void };

const SIDES = [-1, 1];

// ─── Parts ────────────────────────────────────────────────────────────────────

function body(doc: Doc, c: Palette) {
  doc.ellipse(0, 1, 6.6, 6).fill(c.pink);
}

/** Also on the coffee cup. */
export function head(doc: Doc, c: Palette) {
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

export const smile = (doc: Doc, c: Palette) => line(doc, 'M-1.1 -6.2 Q0 -5.3 1.1 -6.2', c.ink);

export function eyes(doc: Doc, c: Palette, y = -10.1) {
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
export const suitcase: Required<Bear> = {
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

/** Melted down to a puddle, and quite happy about it. */
export const melted: Bear = {
  behind(doc, c) {
    for (const side of SIDES) {
      doc.circle(side * 5.4, -6.8, 2.3).fill(c.pink);
      doc.circle(side * 5.4, -6.8, 1.15).fill(c.rose);
    }
    doc.path('M-15 2 C-11 1.4 -9.6 -1 -8.6 -3.6 C-7 -8 -3.6 -8.6 0 -8.6 C3.6 -8.6 7 -8 8.6 -3.6 C9.6 -1 11 1.4 15 2 V4 H-15 Z').fill(c.pink);
    doc.ellipse(0, -2, 3.6, 2.3).fill(c.blush);
    doc.ellipse(0, -3.2, 1.3, 0.8).fill(c.ink);
    line(doc, 'M-1.3 -1.4 Q0 -0.3 1.3 -1.4', c.ink);
    for (const side of SIDES) line(doc, `M${side * 3.6 - 1.2} -5.2 Q${side * 3.6} -4 ${side * 3.6 + 1.2} -5.2`, c.ink, 0.5);
  },
};

/** Floats down the river in a rubber boat, as people in Bern do in summer. */
export const rower: Bear = {
  behind(doc, c) {
    doc.save().translate(0, 0.6);
    body(doc, c);
    head(doc, c);
    smile(doc, c);
    shades(doc, c);
    doc.restore();
    doc.path('M-14 -2 Q-14.4 -3.8 -12.4 -3.4 Q0 -1 12.4 -3.4 Q14.4 -3.8 14 -2 Q12.6 4.6 8 4.6 H-8 Q-12.6 4.6 -14 -2 Z').fill(c.white);
    line(doc, 'M-12 0.6 Q0 2.6 12 0.6', c.rose, 1);
  },
};

/** Home can wait, the bottle cannot. */
export const thirsty: Bear = {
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

/** Swims to the right with mask and fins; the snorkel is long enough for any depth. */
export const diver: Bear = {
  behind(doc, c) {
    line(doc, 'M6.6 1 H9 Q10.4 1 10.4 -0.4 V-37', c.white, 1.5);
    line(doc, 'M10.4 -33.6 V-37', c.ink, 1.5);
    // Fins, legs and body.
    for (const [y, turn] of [[2.6, 16], [7.4, -8]] as const) {
      doc.save().translate(-13, y).rotate(turn);
      line(doc, 'M0 0 H6', c.rose, 2.8);
      doc.path('M0.6 -1.4 L-7.4 -3.2 Q-8.6 0 -7.4 3.2 L0.6 1.4 Z').fill(c.ink);
      doc.restore();
    }
    doc.ellipse(-4.6, 5, 7.4, 4.6).fill(c.rose);
    line(doc, 'M-1.6 7.4 L4.8 11', c.rose, 2.8);
    doc.save().translate(1.6, 11.6);
    for (const side of SIDES) {
      doc.circle(side * 3.9, -12.9, 1.9).fill(c.rose);
      doc.circle(side * 3.9, -12.9, 0.95).fill(c.pinkSoft);
    }
    doc.ellipse(0, -9, 5.6, 5.2).fill(c.rose);
    doc.ellipse(0, -6.5, 2.6, 1.9).fill(c.white);
    doc.ellipse(0, -7.2, 1, 0.65).fill(c.ink);
    doc.roundedRect(-4.9, -12.5, 9.8, 4.4, 2).lineWidth(0.8).fillAndStroke(c.white, c.ink);
    eyes(doc, c, -10.3);
    doc.restore();
  },
};
