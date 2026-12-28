import { background, drawLogo, logoHeight, text, type Colour, type Doc, type Palette, type Side } from './drawing';
import { GUEST_CARD } from './print-texts';

/**
 * Card for a guest whose stay is not going well. The front office writes a few words for this one
 * guest on the back. There is no code and no word about reviews on it: these guests are not asked.
 */
export const A6 = { width: 148, height: 105 };

const { width, height } = A6;
const EDGE = 9;
/** Where the table with the flowers begins. */
const FLOOR = 92;
/** White field for the words to the guest, and the line for who writes them. */
export const GUEST_TEXT = { x: EDGE, y: EDGE, width: width - EDGE * 2, height: 66 };
export const GUEST_FROM = { x: 84, y: 82, width: width - EDGE - 84, height: 8 };

export const guestCardFront: Side = {
  width,
  height,
  draw(doc, c, bleed) {
    background(doc, c.pink, width, height, bleed);
    const { de, en } = GUEST_CARD.title;
    const y = text(doc, de, EDGE, 10, { size: 11.4, colour: c.white, bold: true, width: 95, leading: 1.06 });
    text(doc, en, EDGE, y + 2.4, { size: 4.6, colour: c.white, width: 90 });
    flowers(doc, c, bleed);
    drawLogo(doc, c.white, EDGE, FLOOR - 6 - logoHeight(24), 24);
  },
};

export const guestCardBack: Side = {
  width,
  height,
  draw(doc, c, bleed) {
    background(doc, c.blush, width, height, bleed);
    doc.roundedRect(GUEST_TEXT.x, GUEST_TEXT.y, GUEST_TEXT.width, GUEST_TEXT.height, 3).fill(c.white);
    drawLogo(doc, c.ink, EDGE, height - EDGE - logoHeight(20), 20);
    const { from, always } = GUEST_CARD;
    const line = GUEST_FROM.y + GUEST_FROM.height;
    doc.moveTo(GUEST_FROM.x, line).lineTo(GUEST_FROM.x + GUEST_FROM.width, line).lineWidth(0.25).stroke(c.ink);
    text(doc, `${from.de} · ${from.en}`, GUEST_FROM.x, line + 1.2, { size: 2.6, colour: c.muted, width: GUEST_FROM.width });
    const y = text(doc, always.de, 36, line - 7.2, { size: 2.8, colour: c.ink, bold: true, width: 44 });
    text(doc, always.en, 36, y + 0.2, { size: 2.6, colour: c.muted, width: 44 });
  },
};

/** A vase with tulips, standing on the lower edge. */
function flowers(doc: Doc, c: Palette, bleed: number) {
  doc.save().lineCap('round').lineJoin('round');
  doc.rect(-bleed, FLOOR, width + bleed * 2, height - FLOOR + bleed).fill(c.pinkSoft);
  const stems: Array<[x: number, y: number, tilt: number, colour: Colour]> = [
    [98, 38, -16, c.rose],
    [130, 34, 18, c.rose],
    [106, 24, -7, c.white],
    [123, 20, 8, c.white],
    [115, 36, 1, c.blush],
  ];
  for (const [x, y] of stems) doc.path(`M115 72 Q${115 + (x - 115) * 0.35} ${(y + 72) / 2 + 4} ${x} ${y + 5}`).lineWidth(1.3).stroke(c.white);
  // Leaves.
  doc.path('M112 70 C102 66 95 58 93 50 C103 52 111 60 114 70 Z').fill(c.pinkSoft);
  doc.path('M118 70 C126 66 133 60 136 51 C127 53 119 60 116 70 Z').fill(c.pinkSoft);
  for (const [x, y, tilt, colour] of stems) {
    doc.save().translate(x, y).rotate(tilt);
    doc.path('M-6.4 -7.6 L-3 -3.6 L0 -9 L3 -3.6 L6.4 -7.6 V0.6 C6.4 5 3.6 7.4 0 7.4 C-3.6 7.4 -6.4 5 -6.4 0.6 Z').fill(colour);
    doc.restore();
  }
  // Vase with our heart on it.
  doc.path(`M106 64 H124 L122.6 70 C129 74 130.4 81 128 87 Q126 ${FLOOR + 2} 121 ${FLOOR + 2} H109 Q104 ${FLOOR + 2} 102 87 C99.6 81 101 74 107.4 70 Z`).fill(c.white);
  doc.path('M115 88 C109.6 84 108 81.6 108 79 C108 76.8 109.7 75.4 111.5 75.4 C113 75.4 114.4 76.3 115 77.8 C115.6 76.3 117 75.4 118.5 75.4 C120.3 75.4 122 76.8 122 79 C122 81.6 120.4 84 115 88 Z').fill(c.pink);
  doc.restore();
}
