import type { ReviewBottleDesign } from '@housekeeping/shared';
import { diver, melted, rower, suitcase, thirsty } from './bears';
import { around, AROUND, BOTTLE, code, fit, FRONT, line, wave } from './bottle-parts';
import { background, drawLogo, text, textHeight, type Colour, type Doc, type Palette, type PrintJob } from './drawing';
import { BOTTLES } from './print-texts';

/** One picture per saying, so that no two bottles look the same on the counter. */
type Draw = (doc: Doc, c: Palette, job: PrintJob, bleed: number) => void;

const { width, height } = BOTTLE;

function stroke(doc: Doc, path: string, colour: Colour, size: number) {
  doc.path(path).lineWidth(size).lineCap('round').lineJoin('round').stroke(colour);
}

function drawAt(doc: Doc, x: number, y: number, draw: () => void, turn = 0, scale = 1) {
  doc.save().translate(x, y).rotate(turn).scale(scale);
  draw();
  doc.restore();
}

function english(doc: Doc, value: string, x: number, middle: number, colour: Colour, wide = FRONT.width) {
  const style = { size: 4.3, colour, width: wide, leading: 1.2 };
  text(doc, value, x + 0.3, middle - textHeight(doc, value, style) / 2, style);
}

// ─── Keine trockene Heimreise ─────────────────────────────────────────────────

/** The headline stands in the water; only its feet get wet, more would look crossed out. */
const swim: Draw = (doc, c, job, bleed) => {
  const water = 27.6;
  const surface = wave(water, [[0.55, 3, 0.07], [0.35, 5, 0.62]], bleed);
  const { de, en } = BOTTLES.CLASSIC;
  const [dry, wet] = de.split('\n') as [string, string];
  const [upper, lower] = [fit(doc, dry, 9), fit(doc, wet, 12.4)];
  const depth = water + lower * 0.11;
  const headline = (colour: Colour) => {
    line(doc, dry, FRONT.x, depth - lower * 0.7 - 4.3, upper, colour);
    line(doc, wet, FRONT.x, depth, lower, colour);
  };
  background(doc, c.blush, width, height, bleed);
  headline(c.ink);
  drawAt(doc, 74, water + 1, () => suitcase.behind(doc, c));
  doc.path(surface).fill(c.pink);
  doc.save().path(surface).clip();
  headline(c.white);
  doc.restore();
  drawAt(doc, 74, water + 1, () => suitcase.front(doc, c));
  doc.path(wave(53, [[1.4, 3, 0.2], [0.7, 4, 0.2]], bleed)).fill(c.pinkSoft);
  english(doc, en, FRONT.x, 43.6, c.white);
  drawLogo(doc, c.white, 66, 39, 15);
  code(doc, c, job, { question: c.ink, english: c.muted, ask: c.white }, 32.4);
};

// ─── Bleiben Sie flüssig ──────────────────────────────────────────────────────

/** Middle, half width and lower end of every drip. */
const DRIPS = [
  [5, 2.2, 21], [12.5, 1.6, 9], [21, 2, 7.6], [30, 1.5, 10], [39.5, 2.1, 7.4], [48.5, 1.6, 9.4], [57, 1.9, 7.6], [66, 2.2, 17], [73.5, 1.6, 11], [82, 2.6, 29],
  [90.5, 2, 15], [102, 2.3, 6.6], [114, 1.8, 6.2], [126, 2.1, 6.8], [138, 1.7, 6], [150, 2, 6.8], [161.6, 2, 24], [170, 2.2, 13], [181, 1.8, 8], [190, 2.4, 18], [198, 1.7, 11],
] as const;

/** Pink runs down from the upper edge, and the bear has already melted. */
const drip: Draw = (doc, c, job, bleed) => {
  background(doc, c.rose, width, height, bleed);
  const top = 3.4;
  around(doc, () => {
    let path = `M-0.2 ${-bleed} V${top}`;
    DRIPS.forEach(([x, r, end], i) => {
      const after = i === DRIPS.length - 1 ? AROUND + 0.2 : (x + r + DRIPS[i + 1]![0] - DRIPS[i + 1]![1]) / 2;
      path += ` C${x - r} ${top} ${x - r} ${top} ${x - r} ${top + 2.4} V${end - r} A${r} ${r} 0 0 0 ${x + r} ${end - r} V${top + 2.4} C${x + r} ${top} ${x + r} ${top} ${after} ${top}`;
    });
    doc.path(`${path} V${-bleed} Z`).fill(c.pink);
    for (const [x, r, end] of DRIPS) if (end > 12) stroke(doc, `M${x - r * 0.4} ${end - r - 4} V${end - r * 0.9}`, c.pinkSoft, 0.8);
  });
  for (const [x, y, r] of [[5, 28, 1.5], [66, 23.4, 1.3], [161.6, 30.6, 1.4], [190, 24.6, 1.4]] as const) {
    doc.path(`M${x} ${y - r * 2.2} C${x + r * 0.5} ${y - r} ${x + r} ${y - r * 0.5} ${x + r} ${y} A${r} ${r} 0 0 1 ${x - r} ${y} C${x - r} ${y - r * 0.5} ${x - r * 0.5} ${y - r} ${x} ${y - r * 2.2} Z`).fill(c.pink);
  }
  doc.path(wave(48.4, [[0.7, 2, 0.3], [0.5, 5, 0.1]], bleed)).fill(c.pink);

  const { de, en } = BOTTLES.BOTTLE_LIQUID;
  const [first, second] = de.split('\n') as [string, string];
  line(doc, first, FRONT.x, 18.4, 8.2, c.ink);
  const size = 15.6;
  line(doc, second, FRONT.x, 32, size, c.pink);
  // The word itself drips, from the round letters so that it stays readable.
  for (const [before, letter, length] of [['fl', 'ü', 4.6], ['flüs', 's', 3]] as const) {
    doc.font('semibold').fontSize(size);
    const x = FRONT.x - size * 0.03 + doc.widthOfString(before) + doc.widthOfString(letter) / 2;
    stroke(doc, `M${x} 31.4 V${32 + length}`, c.pink, 1.2);
    doc.circle(x, 32 + length, 1.05).fill(c.pink);
  }
  drawAt(doc, 74, 49.2, () => melted.behind(doc, c));
  english(doc, en, FRONT.x, 42, c.ink);
  drawLogo(doc, c.white, 11.8, 49.9, 11);
  code(doc, c, job, { question: c.ink, english: c.muted, ask: c.ink });
};

// ─── Wir sind nah am Wasser gebaut ────────────────────────────────────────────

type House = { x: number; w: number; h: number; tone: 'pink' | 'pinkSoft' | 'rose' | 'white'; roof: number; cries?: boolean };
const HOUSES: House[] = [
  { x: 0, w: 9, h: 13, tone: 'pink', roof: 4.6 },
  { x: 9, w: 8, h: 11.6, tone: 'white', roof: 4 },
  { x: 17, w: 10, h: 14, tone: 'pinkSoft', roof: 4.6 },
  { x: 27, w: 13, h: 14.2, tone: 'pink', roof: 5.4, cries: true },
  { x: 40, w: 8, h: 13.4, tone: 'rose', roof: 4.2 },
  { x: 48, w: 13, h: 12.6, tone: 'pink', roof: 5.2, cries: true },
  { x: 61, w: 10, h: 14, tone: 'pinkSoft', roof: 4.6 },
  { x: 168, w: 9, h: 13.6, tone: 'pink', roof: 4.4 },
  { x: 177, w: 12, h: 11.4, tone: 'pinkSoft', roof: 5 },
  { x: 189, w: 7, h: 14.6, tone: 'white', roof: 3.8 },
  { x: 196, w: 8, h: 12, tone: 'pink', roof: 4 },
];

/** The old town of Bern on the river Aare. It cannot say goodbye without tears either. */
const oldTown: Draw = (doc, c, job, bleed) => {
  const quay = 47;
  background(doc, c.blush, width, height, bleed);
  around(doc, () => {
    // Bridge over the river, below the code.
    let arches = `M84 ${quay - 3.2} H170 V${quay + 4} H84 Z`;
    for (let x = 89; x < 166; x += 15.6) arches += ` M${x} ${quay + 4} V${quay + 1.4} A5.8 3.2 0 0 1 ${x + 11.6} ${quay + 1.4} V${quay + 4} Z`;
    doc.path(arches).fill(c.pinkSoft, 'even-odd');
    // Clock tower.
    doc.path(`M73 ${quay} V22 H71.8 L73.6 18.4 C75.6 17 76.2 15.2 76.4 13.4 H75.7 L77.6 8.6 L79.5 13.4 H78.8 C79 15.2 79.6 17 81.6 18.4 L83.4 22 H82.2 V${quay} Z`).fill(c.pink);
    doc.circle(77.6, 27, 3.1).fill(c.white);
    stroke(doc, 'M77.6 27 V25 M77.6 27 L79 27.9', c.pink, 0.5);
    for (const [x, y] of [[75.4, 34], [78.4, 34], [75.4, 39.4], [78.4, 39.4]] as const) doc.roundedRect(x, y, 1.6, 2.6, 0.8).fill(c.rose);
    for (const house of HOUSES) drawHouse(doc, c, house, quay);
  });
  doc.path(wave(quay, [[0.35, 4, 0], [0.3, 7, 0.4]], bleed)).fill(c.pink);
  around(doc, () => {
    for (const house of HOUSES) if (house.cries) tears(doc, c, house, quay);
    for (const [x, y, long] of [[44, 55, 9], [88, 50.6, 7], [104, 55.4, 10], [128, 51.4, 7], [146, 56.4, 9], [168, 51.2, 7], [190, 56.6, 10]] as const) {
      stroke(doc, `M${x} ${y} q${long / 4} -1.3 ${long / 2} 0 t${long / 2} 0`, c.pinkSoft, 0.7);
    }
  });
  drawAt(doc, 73, 51.6, () => rower.behind(doc, c), 0, 0.62);

  const { de, en } = BOTTLES.BOTTLE_TEARS;
  de.split('\n').forEach((value, i) => line(doc, value, FRONT.x, 11 + i * 8.6, fit(doc, value, 8.4, 56), c.ink));
  text(doc, en, FRONT.x + 0.3, 22.4, { size: 3.4, colour: c.muted, width: 60 });
  drawLogo(doc, c.white, 11.8, 49.3, 12);
  code(doc, c, job, { question: c.ink, english: c.muted, ask: c.ink });
};

function drawHouse(doc: Doc, c: Palette, { x, w, h, tone, roof, cries }: House, quay: number) {
  const top = quay - h;
  const light = tone === 'white' || tone === 'rose';
  doc.path(`M${x} ${quay + 2} V${top} L${x + w / 2} ${top - roof} L${x + w} ${top} V${quay + 2} Z`).fill(c[tone]);
  const middle = x + w / 2;
  if (cries) {
    for (const side of [-1, 1]) stroke(doc, `M${middle + side * 2.9 - 1.2} ${top + 2.6} q1.2 1.2 2.4 0`, c.white, 0.6);
    stroke(doc, `M${middle - 1.1} ${top + 6.4} q1.1 -1 2.2 0`, c.white, 0.6);
    return;
  }
  const columns = w > 8.5 ? [-2.4, 0.8] : [-2, 0.6];
  for (const dx of columns) {
    for (let y = top + 1.4; y < quay - 3; y += 4) doc.roundedRect(middle + dx, y, 1.5, 2.3, 0.7).fill(light ? c.pink : c.blush);
  }
}

function tears(doc: Doc, c: Palette, { x, w, h }: House, quay: number) {
  const top = quay - h;
  for (const side of [-1, 1]) {
    const at = x + w / 2 + side * 2.9;
    stroke(doc, `M${at} ${top + 4.4} V${quay + 0.4}`, c.white, 1);
    stroke(doc, `M${at - 1.8} ${quay + 1.4} q1.8 1 3.6 0`, c.white, 0.5);
  }
}

// ─── Leider kein Gin drin ─────────────────────────────────────────────────────

const SLICES = [[4, 7, 9.5, 10], [21, 57, 8.5, 40], [88, 6, 8, 70], [87, 53, 10, 20], [112, 57, 8, 5], [140, 60, 9.5, 50], [166, 56, 8.5, 25], [168, -1, 9, 60], [183, 30, 9.5, 15]] as const;
const CUBES = [[62, 4, 8, 18], [150, 2, 7, -14], [172, 15, 7.6, 24], [128, 51, 6.4, 12], [101, 47, 6.8, -20], [192, 54, 8, -12], [36, 2, 6, -10]] as const;
const BERRIES = [[17, 3, 1.5], [75, 3, 1.3], [9, 47, 1.6], [6, 51, 1.3], [66, 57, 1.5], [98, 3, 1.4], [124, 58, 1.4], [159, 45, 1.6], [156, 48.6, 1.2], [181, 12, 1.6], [184.8, 13.4, 1.2], [172, 43, 1.5], [200, 45, 1.4]] as const;

/** Everything a gin and tonic needs, except the gin. The saying is on the coaster. */
const cocktail: Draw = (doc, c, job, bleed) => {
  background(doc, c.white, width, height, bleed);
  around(doc, () => {
    for (const [x, y, size, turn] of CUBES) drawAt(doc, x, y, () => {
      doc.roundedRect(-size / 2, -size / 2, size, size, 1.5).fill(c.rose);
      doc.roundedRect(-size / 2 + 1.1, -size / 2 + 1.1, size - 2.2, size - 2.2, 0.9).fill(c.blush);
      stroke(doc, `M${-size / 4} ${size / 5} L${size / 5} ${-size / 4}`, c.white, 0.8);
    }, turn);
    for (const [x, y, r] of BERRIES) {
      doc.circle(x, y, r).fill(c.ink);
      doc.circle(x - r * 0.3, y - r * 0.35, r * 0.24).fill(c.white);
    }
    for (const [x, y, r, turn] of SLICES) drawAt(doc, x, y, () => slice(doc, c), turn, r / 10);
  });

  doc.circle(38, 30, 25.6).fill(c.white);
  doc.circle(38, 30, 24).fill(c.pink);
  doc.circle(38, 30, 22.4).lineWidth(0.35).stroke(c.white);
  const { de, en } = BOTTLES.BOTTLE_GIN;
  const centred = { colour: c.white, width: 46, align: 'center' as const };
  const [first, second] = de.split('\n') as [string, string];
  text(doc, first, 15, 13.4, { ...centred, size: 6.6, bold: true });
  text(doc, second, 15, 20, { ...centred, size: 10.4, bold: true });
  text(doc, en, 15, 35.4, { ...centred, size: 3.6 });
  drawLogo(doc, c.white, 32, 42.4, 12);
  drawAt(doc, 75, 32, () => tumbler(doc, c), 5);

  code(doc, c, job, { question: c.ink, english: c.muted, ask: c.ink });
};

/** Slice of pink grapefruit with a radius of 10. */
function slice(doc: Doc, c: Palette) {
  doc.circle(0, 0, 10).fill(c.pink);
  doc.circle(0, 0, 8.7).fill(c.blush);
  for (let i = 0; i < 8; i++) {
    drawAt(doc, 0, 0, () => {
      doc.path('M0 -1.2 L2.5 -6.6 Q2.4 -7.7 1.2 -7.8 Q0 -8 -1.2 -7.8 Q-2.4 -7.7 -2.5 -6.6 Z').fill(c.pinkSoft);
    }, i * 45);
  }
}

/** Glass with ice, a slice on the rim and a straw. */
function tumbler(doc: Doc, c: Palette) {
  stroke(doc, 'M2 12 L7.4 -21', c.ink, 1.1);
  doc.path('M-9 -14 H9 L7.4 15 Q7.3 17 5.3 17 H-5.3 Q-7.3 17 -7.4 15 Z').fill(c.white);
  doc.path('M-8.5 -6 H8.5 L7.4 15 Q7.3 17 5.3 17 H-5.3 Q-7.3 17 -7.4 15 Z').fill(c.rose);
  for (const [x, y, turn] of [[-3, -4, 14], [3.6, 2.6, -16], [-2.6, 8.4, 24]] as const) {
    drawAt(doc, x, y, () => doc.roundedRect(-3, -3, 6, 6, 1.2).fill(c.blush), turn);
  }
  stroke(doc, 'M-9 -14 H9 L7.4 15 Q7.3 17 5.3 17 H-5.3 Q-7.3 17 -7.4 15 Z', c.ink, 0.8);
  drawAt(doc, -8.2, -14.6, () => slice(doc, c), 12, 0.56);
}

// ─── Durst ist schlimmer als Heimweh ──────────────────────────────────────────

/** Desert all around, one bear, one bottle. */
const desert: Draw = (doc, c, job, bleed) => {
  background(doc, c.rose, width, height, bleed);
  doc.circle(78, 16, 11.6).fill(c.blush);
  doc.circle(78, 16, 9.2).fill(c.white);
  doc.path(wave(41.4, [[2.2, 2, 0.848], [1.6, 3, 0.147], [0.4, 5, 0.1]], bleed)).fill(c.pinkSoft);
  around(doc, () => {
    drawAt(doc, 90, 48, () => cactus(doc, c), 0, 0.86);
    drawAt(doc, 203, 48, () => cactus(doc, c), 0, 1);
  });
  drawAt(doc, 74, 46, () => thirsty.behind(doc, c), 0, 1.12);
  doc.path(wave(47.6, [[1.2, 2, 0.4], [1.1, 3, 0.05], [0.4, 7, 0.2]], bleed)).fill(c.pink);
  around(doc, () => {
    for (const [x, y, long] of [[60, 56, 16], [100, 54, 18], [128, 57, 14], [152, 53, 16], [182, 56, 18]] as const) stroke(doc, `M${x} ${y} q${long / 2} -2 ${long} 0`, c.pinkSoft, 0.7);
  });

  const { de, en } = BOTTLES.BOTTLE_THIRST;
  de.split('\n').forEach((value, i) => line(doc, value, FRONT.x, 13.4 + i * 9, 9.2, c.ink));
  english(doc, en, 29, 52.5, c.white, 44);
  drawLogo(doc, c.white, 11.8, 49.3, 12);
  code(doc, c, job, { question: c.ink, english: c.muted, ask: c.ink });
};

/** Stands on (0, 0). */
function cactus(doc: Doc, c: Palette) {
  stroke(doc, 'M0 0 V-15', c.pink, 4.2);
  stroke(doc, 'M0 -5.4 H-4.4 Q-5.4 -5.4 -5.4 -6.4 V-10.4', c.pink, 2.6);
  stroke(doc, 'M0 -7.6 H4 Q5 -7.6 5 -8.6 V-12', c.pink, 2.6);
  for (const x of [-0.8, 0.8]) stroke(doc, `M${x} -2 V-14.6`, c.pinkSoft, 0.35);
  doc.circle(0, -17.6, 1.3).fill(c.white);
}

// ─── Kurz mal abgetaucht ──────────────────────────────────────────────────────

const FISH = [[91, 48, 1, 'white'], [98, 43, 0.75, 'rose'], [104, 50, 0.85, 'rose'], [112, 45, 0.7, 'white'], [122, 52, 1, 'rose'], [166, 50, 1.1, 'rose'], [178, 53, 0.8, 'white'], [186, 48.6, 0.95, 'rose'], [172, 20, 0.7, 'rose'], [182, 26, 1.2, 'white'], [203, 16, 0.8, 'rose'], [202, 40, 0.9, 'white']] as const;

/** The whole label is under water, only the snorkel still reaches the air. */
const deep: Draw = (doc, c, job, bleed) => {
  background(doc, c.blush, width, height, bleed);
  const surface = wave(6.6, [[0.8, 4, 0.1], [0.5, 7, 0.4]], bleed);
  doc.path(surface).fill(c.pink);
  doc.save().path(surface).clip();
  around(doc, () => {
    // Light from above.
    for (const [x, w] of [[14, 9], [40, 14], [84, 8], [150, 12], [186, 9]] as const) {
      const light = doc.linearGradient(0, 6, 0, 46);
      light.stop(0, c.pinkSoft as never).stop(1, c.pink as never);
      doc.path(`M${x} 0 H${x + w} L${x + w - 8} 47 H${x - 18} Z`).fill(light);
    }
  });
  doc.restore();
  around(doc, () => {
    for (const [x, tall, lean] of [[2, 13, 1], [6, 18, -1], [10, 10, 1], [88, 12, 1], [134, 9, -1], [138, 13, 1], [142, 8, 1], [158, 12, -1], [200, 16, 1]] as const) {
      stroke(doc, `M${x} ${height + bleed} c${2.4 * lean} ${-tall / 3} ${-2.4 * lean} ${-tall / 1.6} 0 ${-tall}`, c.pinkSoft, 1.9);
    }
    for (const [x, y, size, tone] of FISH) drawAt(doc, x, y, () => fish(doc, c, c[tone]), 0, size);
    for (const [x, y, r] of [[89, 34, 1.2], [91.4, 29.6, 0.8], [89.6, 25, 0.6], [55, 53, 0.9], [57.6, 56, 0.6], [128, 47, 0.9], [202, 25, 1], [8, 33, 1], [5.6, 28, 0.7]] as const) doc.circle(x, y, r).lineWidth(0.4).stroke(c.white);
  });
  drawAt(doc, 75, 40, () => diver.behind(doc, c));

  const { de, en } = BOTTLES.BOTTLE_DIVE;
  const [first, second] = de.split('\n') as [string, string];
  line(doc, first, FRONT.x, 19.6, 9.4, c.white);
  line(doc, second, FRONT.x, 29.6, fit(doc, second, 11, 54), c.white);
  english(doc, en, FRONT.x, 36.4, c.white);
  drawLogo(doc, c.white, 13.4, 44, 14);
  code(doc, c, job, { question: c.white, ask: c.white });
};

/** Swims to the left. */
function fish(doc: Doc, c: Palette, colour: Colour) {
  doc.path('M-4 0 C-2 -2.6 1.6 -2.6 3 0 L5 -1.8 Q4.4 0 5 1.8 L3 0 C1.6 2.6 -2 2.6 -4 0 Z').fill(colour);
  doc.circle(-2.2, -0.4, 0.4).fill(c.pink);
}

export const BOTTLE_DRAWINGS: Record<'CLASSIC' | ReviewBottleDesign, Draw> = {
  CLASSIC: swim,
  BOTTLE_LIQUID: drip,
  BOTTLE_TEARS: oldTown,
  BOTTLE_GIN: cocktail,
  BOTTLE_THIRST: desert,
  BOTTLE_DIVE: deep,
};
