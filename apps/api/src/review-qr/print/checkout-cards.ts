import type { ReviewCardDesign } from '@housekeeping/shared';
import { A7, askFor, background, drawLogo, drawQr, logoHeight, text, type Doc, type Palette, type PrintJob, type Side } from './drawing';
import { BACK_TITLE, CHECKOUT_CARDS, type PrintText } from './print-texts';

/** Cards the front office hands out at check-out. The classic design is in review-print.ts. */

const { width, height } = A7;
const EDGE = 7;
const INNER = width - EDGE * 2;

type Draw = (doc: Doc, c: Palette, job: PrintJob, bleed: number) => void;

const side = (job: PrintJob, draw: Draw): Side => ({ width, height, draw: (doc, c, bleed) => draw(doc, c, job, bleed) });

// ─── Danke ────────────────────────────────────────────────────────────────────

const thanksFront: Draw = (doc, c, _job, bleed) => {
  background(doc, c.pink, width, height, bleed);
  let y = 6;
  CHECKOUT_CARDS.thanks.forEach((word, i) => {
    y = text(doc, word, EDGE, y, { size: 11.6, colour: i ? c.rose : c.white, bold: true, width: width - EDGE, leading: 1.18 });
  });
  drawLogo(doc, c.white, EDGE, height - EDGE - logoHeight(27), 27);
};

/** With a line for the name of whoever hands over the card. */
const thanksBack: Draw = (doc, c, job, bleed) => {
  background(doc, c.blush, width, height, bleed);
  const { de, en } = CHECKOUT_CARDS.thanksFrom;
  text(doc, `${de} · ${en}`, EDGE, 7, { size: 2.6, colour: c.muted, width: INNER });
  doc.moveTo(EDGE, 20).lineTo(width - EDGE, 20).lineWidth(0.25).stroke(c.ink);
  codeAndAsk(doc, c, job, 25, 36);
};

// ─── Gute Reise ───────────────────────────────────────────────────────────────

const journeyFront: Draw = (doc, c, _job, bleed) => {
  background(doc, c.blush, width, height, bleed);
  // A line like on a railway map, leaving the card at the top right.
  const route = 'M-6 70 H16 C28 70 28 58 40 58 H44 C56 58 56 46 68 46 H82';
  doc.lineCap('round').lineJoin('round');
  doc.path(route).lineWidth(3.4).stroke(c.pink);
  for (const [x, y] of [[8, 70], [42, 58]] as const) doc.circle(x, y, 2.6).lineWidth(1.1).fillAndStroke(c.white, c.pink);
  headline(doc, c, CHECKOUT_CARDS.journey);
  drawLogo(doc, c.ink, EDGE, height - EDGE - logoHeight(27), 27);
};

const journeyBack: Draw = (doc, c, job, bleed) => {
  background(doc, c.blush, width, height, bleed);
  codeAndAsk(doc, c, job, backTitle(doc, c, BACK_TITLE), 42);
};

// ─── Bis bald in Bern ─────────────────────────────────────────────────────────

const seeYouFront: Draw = (doc, c, _job, bleed) => {
  background(doc, c.blush, width, height, bleed);
  drawBern(doc, c, bleed);
  headline(doc, c, CHECKOUT_CARDS.seeYou);
  drawLogo(doc, c.white, EDGE, height - 5 - logoHeight(17), 17);
};

const seeYouBack: Draw = (doc, c, job, bleed) => {
  background(doc, c.blush, width, height, bleed);
  codeAndAsk(doc, c, job, backTitle(doc, c, CHECKOUT_CARDS.seeYouBack), 38);
};

/** Bern in flat shapes: minster, clock tower, parliament, houses and a bridge over the Aare. */
function drawBern(doc: Doc, c: Palette, bleed: number) {
  const left = -bleed;
  const right = width + bleed;
  // Houses at the back.
  doc.path(`M${left} 86 V69 L2 65 L7 69 V67 L12 63 L17 67 V70 L30 70 V66 L35 62 L40 66 V71 H52 V68 L57 64 L62 68 V70 H${right} V86 Z`).fill(c.rose);
  // Minster: spire, tower and nave.
  doc.path('M17 86 V62 H18.2 V55 L21.5 44 L24.8 55 V62 H26 V69 L28.5 65 H40 L42 69 V86 Z').fill(c.pinkSoft);
  // Clock tower.
  doc.path('M46 86 V62 H45 L46.4 58.6 C48.4 57.4 48.8 55.4 49 53 H48.4 L50 49.6 L51.6 53 H51 C51.2 55.4 51.6 57.4 53.6 58.6 L55 62 H54 V86 Z').fill(c.pink);
  doc.circle(50, 66.6, 2.5).fill(c.white);
  doc.moveTo(50, 66.6).lineTo(50, 65).moveTo(50, 66.6).lineTo(51.2, 67.3).lineWidth(0.35).stroke(c.pink);
  // Parliament, running off the edge.
  doc.path(`M58 86 V72 H62 V70.4 H64 C64 65.6 66.6 63.4 68.6 62.8 V60.6 H69.4 V62.8 C71.4 63.4 74 65.6 74 70.4 H${right} V86 Z`).fill(c.pinkSoft);
  // Houses in front.
  doc.path(`M${left} 88 V77 L2 73.6 L6 77 V79 H9 V75 L13 71.6 L17 75 V78 H22 V76 L26 72.6 L30 76 V79 H34 V75.4 L38 72 L42 75.4 V79 H57 V77 L61 73.6 L65 77 V79 H${right} V88 Z`).fill(c.pink);
  // Bridge with arches, the river underneath.
  doc.rect(left, 84, right - left, 21 + bleed).fill(c.pink);
  for (let x = -4; x < right; x += 11.8) doc.path(`M${x} 86.8 A4.7 4.7 0 0 1 ${x + 9.4} 86.8 Z`).fill(c.rose);
}

// ─── Zwei Minuten Zeit? ──────────────────────────────────────────────────

const twoMinutesFront: Draw = (doc, c, job, bleed) => {
  background(doc, c.pink, width, height, bleed);
  const { de, en } = CHECKOUT_CARDS.twoMinutes;
  const y = text(doc, de, EDGE, 7, { size: 8.8, colour: c.white, bold: true, width: INNER + 4, leading: 1.06 });
  text(doc, en, EDGE, y + 1.2, { size: 4, colour: c.white, width: INNER });
  drawQr(doc, c, job.url, EDGE, 38, 45);
  drawLogo(doc, c.white, EDGE, height - 6 - logoHeight(17), 17);
};

const twoMinutesBack: Draw = (doc, c, _job, bleed) => {
  background(doc, c.blush, width, height, bleed);
  let y = backTitle(doc, c, CHECKOUT_CARDS.stepsTitle) + 2;
  CHECKOUT_CARDS.steps.forEach((step, i) => {
    doc.circle(EDGE + 4, y + 4.6, 4).fill(c.pink);
    text(doc, String(i + 1), EDGE, y + 1.9, { size: 4.2, colour: c.white, bold: true, width: 8, align: 'center' });
    const next = text(doc, step.de, EDGE + 11.5, y, { size: 3.6, colour: c.ink, bold: true, width: INNER - 11.5 });
    text(doc, step.en, EDGE + 11.5, next + 0.2, { size: 3, colour: c.muted, width: INNER - 11.5 });
    y += 13;
  });
  const { de, en } = CHECKOUT_CARDS.stepsLater;
  y = text(doc, de, EDGE, y + 2, { size: 2.8, colour: c.ink, bold: true, width: INNER });
  text(doc, en, EDGE, y + 0.6, { size: 2.6, colour: c.muted, width: INNER });
  drawLogo(doc, c.ink, EDGE, height - 6 - logoHeight(17), 17);
};

// ─── Shared parts ─────────────────────────────────────────────────────────────

function headline(doc: Doc, c: Palette, title: PrintText) {
  const y = text(doc, title.de, EDGE, 7.5, { size: 12, colour: c.ink, bold: true, width: width - EDGE, leading: 1.02 });
  text(doc, title.en, EDGE, y + 2.6, { size: 5, colour: c.muted, width: INNER });
}

function backTitle(doc: Doc, c: Palette, title: PrintText): number {
  const y = text(doc, title.de, EDGE, 7, { size: 5.4, colour: c.ink, bold: true, width: INNER, leading: 1.14 });
  return text(doc, title.en, EDGE, y + 0.6, { size: 3.4, colour: c.muted, width: INNER }) + 4;
}

function codeAndAsk(doc: Doc, c: Palette, job: PrintJob, top: number, qr: number) {
  drawQr(doc, c, job.url, EDGE, top, qr);
  const ask = askFor(job.placement);
  const y = text(doc, ask.de, EDGE, top + qr + 4, { size: 3.1, colour: c.ink, bold: true, width: INNER });
  text(doc, ask.en, EDGE, y + 1, { size: 2.8, colour: c.muted, width: INNER });
  drawLogo(doc, c.ink, EDGE, height - 6 - logoHeight(17), 17);
}

const CARDS: Record<Exclude<ReviewCardDesign, 'CLASSIC'>, [front: Draw, back: Draw]> = {
  THANKS: [thanksFront, thanksBack],
  JOURNEY: [journeyFront, journeyBack],
  SEE_YOU: [seeYouFront, seeYouBack],
  TWO_MINUTES: [twoMinutesFront, twoMinutesBack],
};

export function checkoutCard(job: PrintJob, design: Exclude<ReviewCardDesign, 'CLASSIC'>): Side[] {
  return CARDS[design].map((draw) => side(job, draw));
}
