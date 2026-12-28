import type { ReviewSaying } from '@housekeeping/shared';
import { askFor, background, drawLogo, drawMark, drawQr, logoHeight, text, type Colour, type Doc, type Palette, type PrintJob } from './drawing';
import { SAYINGS } from './print-texts';
import { TENT } from './tent-net';

/**
 * Sayings with a drawing. The side of a table tent (105 × 148 mm) is laid out here, the poster in
 * poster.ts; both use the same drawings.
 */

const { width, face: height } = TENT;
const EDGE = 9;
const QR = 44;
/** The drawing sits between the headline and this line. */
const FLOOR = height - EDGE - QR - 5;

type Tone = keyof Pick<Palette, 'pink' | 'blush' | 'rose'>;
export type Scene = {
  tone: Tone;
  /** Size of the drawing in its own coordinates; it is scaled to the free space. */
  box: { width: number; height: number };
  /** Runs over the whole width instead of being scaled; gets the lower edge and the bleed. */
  wide?: boolean;
  /** Fills everything below the drawing with pink, so the text there is white. */
  pinkBelow?: boolean;
  /** Line caps and joins are round. */
  draw: (doc: Doc, c: Palette, bleed: number) => void;
};

export function sayingFace(doc: Doc, c: Palette, job: PrintJob, saying: ReviewSaying, bleed: number) {
  const scene = SCENES[saying];
  const onPink = scene.tone === 'pink';
  const main = onPink ? c.white : c.ink;
  background(doc, c[scene.tone], width, height, bleed);

  const { de, en } = SAYINGS[saying];
  const size = Math.min(de.split('\n').length > 2 ? 10.6 : 13, fitting(doc, 'semibold', de, width - EDGE - 7));
  const y = text(doc, de, EDGE, 9, { size, colour: main, bold: true, width, leading: 1.05 });
  const top = text(doc, en, EDGE, y + 1.8, {
    size: Math.min(4.6, fitting(doc, 'regular', en, width - EDGE * 2 - 1)),
    colour: onPink ? c.white : c.muted,
    width: width - EDGE * 2,
  });

  drawScene(doc, c, scene, { top: top + 5, floor: FLOOR, width, edge: EDGE, bleed });

  const bottom = height - EDGE;
  drawQr(doc, c, job.url, EDGE, bottom - QR, QR);
  const onDark = onPink || scene.pinkBelow;
  const x = EDGE + QR + 5;
  const column = width - x - 6;
  const ask = askFor(job.placement);
  const below = text(doc, ask.de, x, bottom - QR, { size: 3.4, colour: onDark ? c.white : c.ink, bold: true, width: column });
  text(doc, ask.en, x, below + 1.2, { size: 3, colour: onDark ? c.white : c.muted, width: column });
  drawLogo(doc, onDark ? c.white : c.ink, x, bottom - logoHeight(20), 20);
}

/** Puts a drawing between two lines, as large as it fits. */
export function drawScene(
  doc: Doc,
  c: Palette,
  scene: Scene,
  room: { top: number; floor: number; width: number; edge: number; bleed: number },
) {
  const { box } = scene;
  doc.save().lineCap('round').lineJoin('round');
  if (scene.wide) {
    const scale = room.width / box.width;
    doc.translate(0, room.floor - box.height * scale).scale(scale);
    scene.draw(doc, c, room.bleed / scale);
  } else {
    const free = room.floor - room.top;
    const scale = Math.min(free / box.height, (room.width - room.edge * 2) / box.width);
    doc.translate((room.width - box.width * scale) / 2, room.top + (free - box.height * scale) / 2).scale(scale);
    scene.draw(doc, c, room.bleed / scale);
  }
  doc.restore();
}

/** Largest size at which every line of a text fits the width. */
export function fitting(doc: Doc, font: 'semibold' | 'regular', value: string, room: number): number {
  doc.font(font).fontSize(10);
  return (10 * room) / Math.max(...value.split('\n').map((line) => doc.widthOfString(line)));
}

function wave(x: number, y: number, h: number) {
  return `M${x} ${y} C${x - 4} ${y - h / 3} ${x + 4} ${y - (h * 2) / 3} ${x} ${y - h}`;
}

function dots(doc: Doc, colour: Colour, x: number, y: number, r: number) {
  for (const i of [-1, 0, 1]) doc.circle(x + i * r * 3.4, y, r);
  doc.fill(colour);
}

export const SCENES: Record<ReviewSaying, Scene> = {
  // Lift buttons from 1 to 10, like the marks on Booking.com. None of them is lit on purpose.
  FLOOR: {
    tone: 'pink',
    box: { width: 87, height: 35 },
    draw(doc, c) {
      for (let n = 1; n <= 10; n++) {
        const x = 7.5 + ((n - 1) % 5) * 18;
        const y = n > 5 ? 7.5 : 27.5;
        doc.circle(x, y, 7.5).fill(c.pinkSoft);
        doc.circle(x, y, 6).fill(c.white);
        text(doc, String(n), x - 6, y - 3.45, { size: 5.6, colour: c.pink, bold: true, width: 12, align: 'center' });
      }
    },
  },

  // Two bubbles with nothing to say.
  SILENCE: {
    tone: 'blush',
    box: { width: 87, height: 45 },
    draw(doc, c) {
      doc.path('M8 0 H40 A8 8 0 0 1 48 8 V16 A8 8 0 0 1 40 24 H17 L7 32 V24 A8 8 0 0 1 0 16 V8 A8 8 0 0 1 8 0 Z').fill(c.pink);
      dots(doc, c.white, 24, 12, 2.2);
      doc.path('M47 14 H79 A8 8 0 0 1 87 22 V29 A8 8 0 0 1 80 37 V45 L70 37 H47 A8 8 0 0 1 39 29 V22 A8 8 0 0 1 47 14 Z')
        .lineWidth(2.2).fillAndStroke(c.white, c.blush);
      dots(doc, c.pink, 63, 25.5, 2.2);
    },
  },

  EGG: {
    tone: 'pink',
    box: { width: 74, height: 46 },
    draw(doc, c) {
      doc.path('M3 24 C0 10 14 2 27 5 C37 7 43 -1 55 2 C70 6 77 18 72 29 C68 39 57 35 48 40 C38 46 28 47 20 42 C13 37 5 37 3 24 Z').fill(c.white);
      doc.circle(38, 22, 12).fill(c.pink);
      doc.path('M30.5 20 A8 8 0 0 1 36.5 14.4').lineWidth(1.8).stroke(c.rose);
    },
  },

  COFFEE: {
    tone: 'blush',
    box: { width: 60, height: 50 },
    draw(doc, c) {
      doc.translate(3, 0);
      for (const [x, y, h] of [[18, 13, 11], [27, 14, 14], [36, 13, 11]] as const) doc.path(wave(x, y, h)).lineWidth(1.7).stroke(c.pinkSoft);
      doc.circle(47, 26, 6.6).lineWidth(3).stroke(c.pink);
      doc.path('M6 17 H48 V22 C48 36 39 44 27 44 C15 44 6 36 6 22 Z').fill(c.pink);
      drawMark(doc, c.white, 22.6, 22, 15);
      doc.roundedRect(-3, 46.5, 60, 3, 1.5).fill(c.pinkSoft);
    },
  },

  // The roofs of Bern; the pink below them carries the code.
  VIEW: {
    tone: 'blush',
    wide: true,
    pinkBelow: true,
    box: { width, height: 40 },
    draw(doc, c, bleed) {
      const l = -bleed;
      const r = width + bleed;
      doc.circle(74, 14, 8).fill(c.rose);
      doc.path(`M${l} 40 V24 L4 20 L10 24 V22 L16 17 L22 22 V26 H37 V22 L43 17 L49 22 V27 H61 V23 L67 18 L73 23 V26 H90 V22 L96 17 L102 22 V25 H${r} V40 Z`).fill(c.rose);
      // Minster.
      doc.path('M22 40 V19 H23.3 V14 L27 2 L30.7 14 V19 H32 V25 L35 20 H49 L51.5 25 V40 Z').fill(c.pinkSoft);
      // Clock tower.
      doc.path('M56 40 V15 H54.9 L56.5 11 C58.7 9.7 59.2 8.4 59.4 6.6 H58.7 L60.5 3 L62.3 6.6 H61.6 C61.8 8.4 62.3 9.7 64.5 11 L66.1 15 H65 V40 Z').fill(c.pink);
      doc.circle(60.5, 20, 2.8).fill(c.white);
      doc.moveTo(60.5, 20).lineTo(60.5, 18.2).moveTo(60.5, 20).lineTo(61.8, 20.8).lineWidth(0.4).stroke(c.pink);
      // Parliament.
      doc.path('M72 40 V27 H78 V25 H80.5 C80.5 19.4 83.6 16.8 86 16.1 V13.4 H87 V16.1 C89.4 16.8 92.5 19.4 92.5 25 H95 V27 H101 V40 Z').fill(c.pinkSoft);
      // Roofs in front, then solid pink down to the lower edge.
      doc.path(`M${l} 40 V31 L3 27 L8 31 V34 H12 V29 L17 25 L22 29 V33 H28 V30 L33 26 L38 30 V34 H43 V30 L48 26 L53 30 V34 H68 V31 L73 27 L78 31 V34 H84 V31 L89 27 L94 31 V34 H98 V30 L103 26 L${r + 3} 30 V40 Z`).fill(c.pink);
      doc.rect(l, 39.5, r - l, height).fill(c.pink);
    },
  },

  SHAKEN: {
    tone: 'pink',
    box: { width: 88, height: 50 },
    draw(doc, c) {
      doc.translate(10, 0);
      doc.save().rotate(-16, { origin: [16, 27] });
      doc.path('M5 17 H27 L24 47 Q23.8 49 22 49 H10 Q8.2 49 8 47 Z').fill(c.white);
      doc.path('M5.6 15 C6.4 8.4 9 6.4 11 6 H21 C23 6.4 25.6 8.4 26.4 15 Z').fill(c.rose);
      doc.roundedRect(11.5, 0, 9, 4.6, 1.4).fill(c.white);
      doc.restore();
      for (const [x, y] of [[-3, 16], [-8, 20]] as const) doc.path(`M${x} ${y} q-2 5 0 10`).lineWidth(1.3).stroke(c.rose);
      doc.path('M42 8 H78 L61.4 27 V46 H70 Q71 46 71 47.5 Q71 49 70 49 H50 Q49 49 49 47.5 Q49 46 50 46 H58.6 V27 Z').fill(c.white);
      doc.path('M48.6 12 H71.4 L60 25 Z').fill(c.rose);
      doc.moveTo(54, 18).lineTo(73, 1).lineWidth(1).stroke(c.white);
      doc.circle(60, 12.6, 3.2).fill(c.pink);
    },
  },

  PILLOW: {
    tone: 'rose',
    box: { width: 78, height: 46 },
    draw(doc, c) {
      doc.path('M7 6 C24 10 48 10 65 6 C70 5 72 8.5 70.4 13 C67.4 21 67.4 31 70.4 39 C72 43.5 70 47 65 46 C48 42 24 42 7 46 C2 47 0 43.5 1.6 39 C4.6 31 4.6 21 1.6 13 C0 8.5 2 5 7 6 Z').fill(c.white);
      doc.path('M22 25 q4 3.6 8 0 M42 25 q4 3.6 8 0').lineWidth(1.3).stroke(c.pink);
      doc.moveTo(33.4, 32).lineTo(38.6, 32).lineWidth(1.3).stroke(c.pink);
      text(doc, 'z', 71, -1, { size: 6, colour: c.pink, bold: true, width: 8 });
      text(doc, 'z', 76, -7, { size: 8, colour: c.pink, bold: true, width: 8 });
    },
  },

  SHEEP: {
    tone: 'pink',
    box: { width: 80, height: 46 },
    draw(doc, c) {
      // Fence.
      for (const x of [22, 38, 54]) doc.roundedRect(x, 27, 4, 19, 1.2).fill(c.rose);
      for (const y of [31, 38]) doc.roundedRect(12, y, 56, 3, 1.2).fill(c.rose);
      // The jump.
      doc.path('M2 40 C10 -4 64 -12 78 40').lineWidth(1).dash(0.01, { space: 3.4 }).stroke(c.white).undash();
      doc.save().translate(24, 0).rotate(-9, { origin: [16, 12] });
      for (const [x1, y1, x2, y2] of [[8, 18, 3, 24], [12, 19, 8, 26], [22, 19, 27, 25], [26, 17, 32, 22]] as const) doc.moveTo(x1, y1).lineTo(x2, y2);
      doc.lineWidth(2).stroke(c.ink);
      for (const [x, y, r] of [[7, 12, 6], [12, 6.5, 6], [19, 5, 6], [25, 8, 6], [26, 14, 5.6], [19, 17, 6], [11, 17, 6], [16, 11, 8]] as const) doc.circle(x, y, r);
      doc.fill(c.white);
      doc.ellipse(33, 8.4, 4.4, 5.6).fill(c.ink);
      doc.ellipse(28.8, 5.6, 2.8, 1.4).fill(c.ink);
      doc.circle(34.6, 7.4, 0.8).fill(c.white);
      doc.circle(29.8, 3, 3).circle(33, 1.8, 2.8).fill(c.white);
      doc.restore();
    },
  },

  TAXI: {
    tone: 'blush',
    box: { width: 84, height: 42 },
    draw(doc, c) {
      doc.moveTo(0, 41).lineTo(84, 41).lineWidth(1.2).stroke(c.rose);
      doc.roundedRect(27, 4.4, 15, 6.4, 1.6).fill(c.ink);
      text(doc, 'TAXI', 27, 5.6, { size: 3.4, colour: c.white, bold: true, width: 15, align: 'center' });
      doc.path('M4 34 V26 C4 22.6 6 21.4 9 21 L16 20 L22.6 12.6 C23.8 11.2 25 10.8 27 10.8 H43 C45 10.8 46.4 11.4 47.6 12.8 L54 20 L64 21.8 C67.4 22.4 69 24.4 69 27.6 V34 Q69 36 67 36 H6 Q4 36 4 34 Z').fill(c.pink);
      doc.path('M20.4 20 L25 14.8 C25.6 14.2 26 14 27 14 H33.4 V20 Z M36.6 14 H42.6 C43.6 14 44.2 14.3 44.8 15 L49 20 H36.6 Z').fill(c.white);
      for (const x of [18, 55]) {
        doc.circle(x, 35.6, 6.6).fill(c.blush);
        doc.circle(x, 35.6, 5.2).fill(c.ink);
        doc.circle(x, 35.6, 2).fill(c.white);
      }
      // Somebody inside is telling the whole story.
      doc.path('M60 -2 H79 A5 5 0 0 1 84 3 V7 A5 5 0 0 1 79 12 H62 L52 16 L56 9.6 A5 5 0 0 1 55 7 V3 A5 5 0 0 1 60 -2 Z').fill(c.pinkSoft);
      dots(doc, c.white, 69.5, 5, 1.4);
    },
  },

  // A Swiss "Gipfeli", the croissant of the breakfast table.
  MOUTHFUL: {
    tone: 'pink',
    box: { width: 72, height: 42 },
    draw(doc, c) {
      doc.path('M2 38 C-1 14 15 0 36 0 C57 0 73 14 70 38 C69 41 65 41 63 38 C58 28 48 23.5 36 23.5 C24 23.5 14 28 9 38 C7 41 3 41 2 38 Z').fill(c.white);
      doc.path('M26 -1 Q24.5 12 30 25 M46 -1 Q47.5 12 42 25 M11.5 7 Q12 18 20 28 M60.5 7 Q60 18 52 28 M1 22 Q4 29 11.5 34.5')
        .lineWidth(1.5).stroke(c.pink);
      // The bite.
      for (const [x, y, r] of [[73, 30, 6], [66, 37, 6.4], [58, 41, 5]] as const) doc.circle(x, y, r).fill(c.pink);
      for (const [x, y, r] of [[64, 34, 1.3], [68.5, 38.5, 0.9], [61.5, 40, 0.8]] as const) doc.circle(x, y, r).fill(c.rose);
    },
  },

  // String lights over the roof terrace.
  UP_HERE: {
    tone: 'pink',
    wide: true,
    box: { width, height: 36 },
    draw(doc, c, bleed) {
      const swag = (y1: number, y2: number, sag: number, n: number) => {
        const x1 = -bleed - 2;
        const x2 = width + bleed + 2;
        const at = (t: number) => [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + sag * 4 * t * (1 - t)] as const;
        doc.moveTo(...at(0));
        for (let i = 1; i <= 40; i++) doc.lineTo(...at(i / 40));
        doc.lineWidth(0.7).stroke(c.white);
        for (let i = 0; i < n; i++) {
          const [x, y] = at((i + 0.5) / n);
          doc.circle(x, y + 5, 5).fill(c.pinkSoft);
          doc.roundedRect(x - 1, y - 0.2, 2, 2.4, 0.5).fill(c.white);
          doc.circle(x, y + 5, 2.9).fill(c.white);
        }
      };
      swag(5, 1, 7, 6);
      swag(19, 23, 6, 7);
    },
  },
};
