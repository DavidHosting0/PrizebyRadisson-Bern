import type { ReviewCupDesign } from '@housekeeping/shared';
import { eyes, head, smile } from './bears';
import { AROUND, at, band, CUP, cupOutline, curved, END, OUTER, START, trace } from './cup-parts';
import { drawLogo, drawMark, text, type Colour, type Doc, type Palette, type PrintJob } from './drawing';
import { onTheWay } from './on-the-way';
import { CUPS, type PrintText } from './print-texts';

/** One picture per cup, drawn on the curved wrap: u runs around the cup, s down from the rim. */
type Draw = (doc: Doc, c: Palette, job: PrintJob, bleed: number) => void;

/** Left edges of the two sides that face each other: the saying, and the code. */
const SAYING = -101;
const CODE = 29;

function headline(doc: Doc, c: Palette, title: PrintText, main: Colour, second: Colour) {
  const y = curved(doc, title.de, SAYING, 6, { size: 10.2, colour: main, bold: true, leading: 1.04 });
  curved(doc, title.en, SAYING, y + 2.4, { size: 4.4, colour: second });
}

/** Text with its middle at u. */
function middled(doc: Doc, value: string, u: number, s: number, style: { size: number; colour: Colour; bold?: boolean }) {
  const half = doc.font(style.bold ? 'semibold' : 'regular').fontSize(style.size).widthOfString(value) / 2;
  curved(doc, value, u - half * (OUTER / (OUTER - s - style.size)), s, style);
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

type Place = readonly [number, number];

/** Bends instead of corners, as on a map of railway lines. */
function rounded(places: Place[], size = 5): Place[] {
  return places.flatMap((corner, i): Place[] => {
    const [before, after] = [places[i - 1], places[i + 1]];
    if (!before || !after) return [corner];
    const towards = (other: Place): Place => {
      const share = Math.min(0.5, size / Math.hypot(other[0] - corner[0], other[1] - corner[1]));
      return [corner[0] + (other[0] - corner[0]) * share, corner[1] + (other[1] - corner[1]) * share];
    };
    const [a, b] = [towards(before), towards(after)];
    return [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => [0, 1].map((k) => (1 - t) ** 2 * a[k]! + 2 * t * (1 - t) * corner[k]! + t ** 2 * b[k]!) as unknown as Place);
  });
}

/** Way home as a map of railway lines, from check-out to the front door. */
const route: Draw = (doc, c, job, bleed) => {
  doc.path(cupOutline(bleed)).fill(c.white);
  doc.lineJoin('round').lineCap('butt');
  const rail = (places: Place[], colour: Colour, size: number) => doc.path(trace(rounded(places))).lineWidth(size).stroke(colour);
  const over = [START - bleed - 4, END + bleed + 4] as const;
  rail([[-22, -9], [-22, 27], [17, 66], [62, 66], [68, 72], [over[1], 72]], c.rose, 3);
  rail([[over[0], 72], [-112, 72], [-98, 86]], c.rose, 3);
  rail([[20, -9], [20, 22], [-37, 79], [-41, 84]], c.pinkSoft, 3);
  const [low, high] = [51, 20];
  rail([[over[0], 44], [-82, 44], [-75, low], [-41, low], [-10, high], [0, high], [28, 48], [62, 48], [70, 56], [102, 56], [114, 44], [over[1], 44]], c.pink, 4.4);

  headline(doc, c, CUPS.route, c.ink, c.muted);
  code(doc, c, job, 5, false);
  // Where a guest gets on, changes and gets off.
  const stops = [[-98, 44], [-54, low], [-5, high], [44, 48], [88, 56]] as const;
  CUPS.stops.forEach((stop, i) => {
    const [u, s] = stops[i]!;
    at(doc, u, s, () => doc.circle(0, 0, 3.4).lineWidth(1.4).fillAndStroke(c.white, c.ink));
    const y = curved(doc, stop.de, u - 3, i === 2 ? s - 13.6 : s + 5, { size: 3.7, colour: c.ink, bold: true });
    curved(doc, stop.en, u - 3, y, { size: 3.1, colour: c.muted });
  });
  at(doc, SAYING, 61, () => drawLogo(doc, c.ink, 0, 0, 14));
  hot(doc, c.muted, -79, 66);
};

/** The cup is a bear. */
const bear: Draw = (doc, c, job, bleed) => {
  doc.path(cupOutline(bleed)).fill(c.blush);
  doc.path(band(50, CUP.wrap + bleed, START - bleed, END + bleed)).fill(c.pink);
  const middle = SAYING + 33;
  at(doc, middle, 0, () => {
    for (const side of [-1, 1]) {
      doc.circle(side * 21.5, 13, 8.4).fill(c.pink);
      doc.circle(side * 21.5, 13, 4.4).fill(c.rose);
    }
    // Head and shoulders in one piece.
    doc.path('M-30 33 C-30 15 -17 7.4 0 7.4 C17 7.4 30 15 30 33 C30 42 32.4 50 35 60 H-35 C-32.4 50 -30 42 -30 33 Z').fill(c.pink);
    doc.ellipse(0, 39, 13.4, 9.6).fill(c.blush);
    doc.path('M-5.2 33.4 Q-5.2 31.4 0 31.4 Q5.2 31.4 5.2 33.4 Q5.2 36.8 0 38.6 Q-5.2 36.8 -5.2 33.4 Z').fill(c.ink);
    doc.lineCap('round').lineJoin('round');
    doc.path('M0 38.6 V41.4 M-5.4 41 Q-3.4 44.6 0 41.4 Q3.4 44.6 5.4 41').lineWidth(1.1).stroke(c.ink);
    for (const side of [-1, 1]) {
      doc.circle(side * 13, 25.4, 2.7).fill(c.ink);
      doc.circle(side * 13 + 0.9, 24.4, 0.85).fill(c.white);
      doc.path(`M${side * 9.6} 18.4 Q${side * 13} 16.2 ${side * 16.6} 18.8`).lineWidth(1.1).stroke(c.ink);
      doc.ellipse(side * 20.6, 32, 3.2, 2.2).fill(c.pinkSoft);
    }
  });
  middled(doc, CUPS.bear.de, middle, 52.4, { size: 11, colour: c.white, bold: true });
  middled(doc, CUPS.bear.en, middle, 66, { size: 4.2, colour: c.white });
  code(doc, c, job, 9, false);
  at(doc, CODE + 34, 56, () => drawLogo(doc, c.white, -34, 0, 15));
  hot(doc, c.white, CODE + 20, 60.4);
};

/**
 * Knitting pattern, one letter per stitch: w is white, r is rose. Every band is repeated around the
 * cup, so its width has to divide the number of stitches.
 */
const STITCHES = 96;
const KNITTING = [
  ['w...'],
  ['..r...', '.r.r..', 'r...r.'],
  ['......'],
  [
    'ww.....ww...............',
    'wwwwwwwww....ww.ww......',
    'wwwwwwwww...wwwwwww.....',
    'ww.www.ww...wwwwwww..r..',
    'wwwwwwwww....wwwww......',
    'wwww.wwww.....www.......',
    '.wwwwwww.......w........',
    '..wwwww.................',
  ],
  ['......'],
  ['r...r.', '.r.r..', '..r...'],
].flat();

/** The cup wears a jumper, knitted with bears and hearts. */
const jumper: Draw = (doc, c, job, bleed) => {
  doc.path(cupOutline(bleed)).fill(c.pink);
  const [wide, high, top] = [AROUND / STITCHES, 1.8, 44.6];
  for (const [letter, colour] of [['w', c.white], ['r', c.rose]] as const) {
    let path = '';
    [...KNITTING.entries(), [-23.4, 'w...'] as const].forEach(([row, pattern]) => {
      const s = top + row * high;
      for (let i = -2; i < STITCHES + 6; i++) {
        if (pattern[(i + STITCHES) % pattern.length] !== letter) continue;
        const u = START + i * wide;
        // A stitch looks like a small v.
        for (const side of [-1, 1]) {
          const [inner, outer] = [u + wide / 2 + side * 0.08, u + wide / 2 + side * wide * 0.47];
          path += trace([[inner, s + high * 0.42], [outer, s - high * 0.1], [outer, s + high * 0.72], [inner, s + high * 1.24]], true);
        }
      }
    });
    doc.path(path).fill(colour);
  }
  headline(doc, c, CUPS.warm, c.white, c.white);
  code(doc, c, job, 6.6, true);
  at(doc, -10, 12, () => drawLogo(doc, c.white, -10, 0, 18));
  hot(doc, c.white, -26, 30);
};

/** A suitcase that has been around, with stickers from Bern. */
const luggage: Draw = (doc, c, job, bleed) => {
  doc.path(cupOutline(bleed)).fill(c.rose);
  const ribs = 26;
  for (let i = -1; i <= ribs + 1; i++) {
    const u = START + (i * AROUND) / ribs;
    doc.path(band(-bleed, CUP.wrap + bleed, u - 1.3, u + 1.3)).fill(c.blush);
  }
  const sticker = (u: number, s: number, turn: number, draw: () => void) => at(doc, u, s, () => {
    doc.rotate(turn).lineCap('round').lineJoin('round');
    draw();
  });
  const icon = (path: string, colour: Colour, size = 0.9) => doc.path(path).lineWidth(size).stroke(colour);

  sticker(-69, 21, -3, () => {
    doc.roundedRect(-34, -15, 68, 31, 3).fill(c.pink);
    doc.font('semibold').fontSize(10.4).fillColor(c.white);
    doc.text(CUPS.luggage.de, -29.6, -12.6, { lineBreak: false });
    doc.font('regular').fontSize(4.4).text(CUPS.luggage.en, -29, 0.4, { lineBreak: false });
    // This side up, fragile, keep dry.
    icon('M9 12.4 V4.4 M6.6 6.8 L9 4.4 L11.4 6.8 M15 12.4 V4.4 M12.6 6.8 L15 4.4 L17.4 6.8', c.white);
    icon('M21 4.2 H27 Q27 8.6 24 8.6 Q21 8.6 21 4.2 Z M24 8.6 V12.4 M22 12.4 H26', c.white);
  });
  const bearSticker = () => {
    doc.circle(0, 0, 11).fill(c.white);
    doc.circle(0, 0, 9.8).lineWidth(0.5).stroke(c.pink);
    doc.save().translate(0, 9).scale(1.05);
    head(doc, c);
    eyes(doc, c);
    smile(doc, c);
    doc.restore();
  };
  const country = () => {
    doc.ellipse(0, 0, 12.4, 8.6).fill(c.white);
    doc.ellipse(0, 0, 11.4, 7.6).lineWidth(0.7).stroke(c.ink);
    text(doc, 'CH', -12, -6.1, { size: 9.4, colour: c.ink, bold: true, width: 24, align: 'center' });
  };
  const alps = () => {
    doc.roundedRect(-14, -11, 28, 22, 2.4).fill(c.pink);
    doc.circle(7.6, -4.6, 3).fill(c.rose);
    doc.path('M-14 8 L-6.4 -5.4 L-1.6 2.4 L2.4 -2.4 L14 8.4 V8.6 Q14 11 11.6 11 H-11.6 Q-14 11 -14 8.6 Z').fill(c.white);
    doc.path('M-14 8.6 L-11 3 L-6.6 6.2 L-2.6 3.4 L3 6.6 L8 4 L14 8.6 Q14 11 11.6 11 H-11.6 Q-14 11 -14 8.6 Z').fill(c.pinkSoft);
  };
  const heart = () => doc.path('M0 8.4 C-11.6 1 -9.4 -7.6 -4 -7.6 C-1.6 -7.6 -0.4 -6 0 -4.8 C0.4 -6 1.6 -7.6 4 -7.6 C9.4 -7.6 11.6 1 0 8.4 Z').lineWidth(1.6).fillAndStroke(c.pink, c.white);
  const airport = () => {
    doc.roundedRect(-15, -8, 30, 16, 2).fill(c.ink);
    text(doc, 'BRN', -15, -6.3, { size: 10, colour: c.white, bold: true, width: 30, align: 'center' });
  };
  const goodbye = () => {
    doc.roundedRect(-21, -5, 42, 10.4, 5.2).fill(c.white);
    text(doc, CUPS.goodbye, -21, -3.3, { size: 5.2, colour: c.pink, bold: true, width: 42, align: 'center' });
  };
  sticker(-90, 54, -8, bearSticker);
  sticker(-62, 53, 7, country);
  sticker(-37, 50, -9, heart);
  sticker(-11, 17, 7, alps);
  sticker(-3, 43, -6, airport);
  sticker(-17, 66, 4, goodbye);
  sticker(113, 18, 6, heart);
  sticker(113, 55, -5, alps);
  // The code is on the address label.
  at(doc, CODE + 34, 5, () => doc.roundedRect(-36, 0, 73, 41, 3).fill(c.white));
  code(doc, c, job, 7, false);
  at(doc, CODE + 34, 53, () => drawLogo(doc, c.ink, -34, 0, 16));
  hot(doc, c.ink, CODE + 21, 58);
};

export const CUP_DRAWINGS: Record<'CLASSIC' | ReviewCupDesign, Draw> = {
  CLASSIC: bern,
  CUP_OPEN: open,
  CUP_ROUTE: route,
  CUP_BEAR: bear,
  CUP_WARM: jumper,
  CUP_LUGGAGE: luggage,
};
