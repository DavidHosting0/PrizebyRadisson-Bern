import PDFDocument from 'pdfkit';
import { HOTEL_TIME_ZONE, SHIFT_HANDOVER_LABELS, type ReceptionHandoverShift } from '@housekeeping/shared';
import { drawLine, printAsset, registerPrintFonts, wrapText } from '../print/pdf-text';

/** The sheet for the folder at the front office. Always in English, whatever language the person uses. */
export type HandoverSheet = {
  /** Operating day of the shift, YYYY-MM-DD. */
  forDate: string;
  fromShift: ReceptionHandoverShift;
  toShift: ReceptionHandoverShift;
  handedOverBy: string;
  handedOverAt: Date;
  tasks: { label: string; completed: boolean; completedBy: string | null; completedAt: Date | null }[];
};

const LEFT = 58;
const RIGHT = 541;
const TASK_X = LEFT + 32;
const PERSON_X = 364;
const TIME_X = 492;
const PADDING = 9;
const PAGE_HEIGHT = 841.89;
/** The table stops here, above the page number. */
const BOTTOM = PAGE_HEIGHT - 56;
/** A single sheet has no page number. */
const SINGLE_BOTTOM = PAGE_HEIGHT - 40;

const PINK = '#e62e8a';
/** The same pink for letters, darker: on a black and white printer they stay readable. */
const PINK_TEXT = '#c81e74';
const INK = '#222222';
const GREY = '#555555';
const RULE = '#cccccc';
const TINT = '#f4f4f4';
const PINK_RULE = '#f0a3c8';
const PINK_TINT = '#fdf0f6';

const TEXT = { family: 'carlito', weight: 400, size: 11, color: INK } as const;
const BOLD = { ...TEXT, weight: 700 } as const;
const LINE_HEIGHT = 14;
/** From the top of a line of text to the middle of its capitals. */
const TEXT_MIDDLE = 7;
const HEAD_HEIGHT = 25;
/** Rows get higher while there is room, so that a short list fills the sheet too. */
const ROW_MIN = 21;
/** Lower rows are fine when that saves a second sheet. */
const ROW_TIGHT = 17.5;
const ROW_MAX = 35;
const BOX_GAP = 18;
const SIGNATURE_GAP = 62;
/** Tasks that come along when the signature needs a new page. It never stands there alone. */
const WITH_SIGNATURE = 3;

const SHIFTS = SHIFT_HANDOVER_LABELS.en;

const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: HOTEL_TIME_ZONE, ...options });
const date = format({ day: 'numeric', month: 'long', year: 'numeric' });
const weekday = format({ weekday: 'long' });
const shortDate = format({ day: 'numeric', month: 'short' });
const time = format({ hour: '2-digit', minute: '2-digit' });

/** The day of the shift; a night shift has two ("27–28 December 2026"). */
function daysOf(sheet: HandoverSheet): string {
  const from = new Date(`${sheet.forDate}T12:00:00Z`);
  const to = sheet.handedOverAt;
  if (to <= from) return date.format(from);
  // Intl puts thin spaces around the dash, which the font does not have.
  return date.formatRange(from, to).replace(/^(\d+)\s–\s/, '$1–').replace(/\s/g, ' ');
}

/** What the person signs, sentence by sentence. */
export function handoverConfirmation(sheet: HandoverSheet): string[] {
  const from = SHIFTS[sheet.fromShift].toLowerCase();
  const to = SHIFTS[sheet.toShift].toLowerCase();
  const open = sheet.tasks.filter((task) => !task.completed).length;
  const confirmed = `I confirm that this sheet shows correctly which tasks were completed during the ${from} of ${daysOf(sheet).replace(/ /g, '\u00a0')}, by whom and at what time.`;
  if (!open) return [confirmed, 'No task is left open.'];
  return [
    confirmed,
    open === 1
      ? `The task marked as not done is still open and passes to the ${to}.`
      : `The ${open} tasks marked as not done are still open and pass to the ${to}.`,
  ];
}

/** In the order in which the tasks were done, the open ones last. */
function inOrder(tasks: HandoverSheet['tasks']): HandoverSheet['tasks'] {
  const position = ({ completed, completedAt }: HandoverSheet['tasks'][number]) => (completed ? (completedAt?.getTime() ?? 0) : Infinity);
  return tasks.map((task) => ({ task, at: position(task) })).sort((a, b) => (a.at === b.at ? 0 : a.at - b.at)).map(({ task }) => task);
}

function rule(doc: PDFKit.PDFDocument, y: number, from = LEFT, to = RIGHT, color = RULE): void {
  doc.moveTo(from, y).lineTo(to, y).lineWidth(0.6).strokeColor(color).stroke();
}

function frame(doc: PDFKit.PDFDocument, top: number, bottom: number, color = RULE): void {
  doc.rect(LEFT, top, RIGHT - LEFT, bottom - top).lineWidth(0.6).strokeColor(color).stroke();
}

/** Date, shift and people in one row of boxes. Returns where it ends. */
function drawFacts(doc: PDFKit.PDFDocument, top: number, facts: { label: string; value: string; width: number }[]): number {
  const boxes = facts.map((fact) => ({ ...fact, lines: wrapText(doc, fact.value, { ...TEXT, maxWidth: fact.width - 2 * PADDING }) }));
  const bottom = top + 24 + Math.max(...boxes.map(({ lines }) => lines.length)) * LINE_HEIGHT;
  doc.rect(LEFT, top, RIGHT - LEFT, bottom - top).fill(PINK_TINT);
  let x = LEFT;
  for (const { label, lines, width } of boxes) {
    if (x > LEFT) doc.moveTo(x, top).lineTo(x, bottom).lineWidth(0.6).strokeColor(PINK_RULE).stroke();
    drawLine(doc, label, x + PADDING, top + 7, { ...TEXT, size: 9, color: PINK_TEXT });
    lines.forEach((line, i) => drawLine(doc, line, x + PADDING, top + 18 + i * LINE_HEIGHT, { ...TEXT, maxWidth: width - 2 * PADDING, minSize: 6 }));
    x += width;
  }
  frame(doc, top, bottom, PINK_RULE);
  return bottom;
}

export function renderHandoverSheetPdf(sheet: HandoverSheet): Promise<Buffer> {
  const days = daysOf(sheet);
  const day = days.includes('–') ? days : `${weekday.format(new Date(`${sheet.forDate}T12:00:00Z`))}, ${days}`;
  const title = `Shift handover, ${SHIFTS[sheet.fromShift]}, ${day}`;
  // Everything is placed by hand; without margins pdfkit never starts a page itself.
  const doc = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true, info: { Title: title } });
  registerPrintFonts(doc);
  const done = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  doc.image(printAsset('prize-logo.png'), LEFT, 46, { width: 94 });
  drawLine(doc, 'Shift handover', RIGHT, 80.5, { ...BOLD, size: 23, align: 'right' });
  let y = drawFacts(doc, 124, [
    { label: 'Date', value: day, width: 168 },
    { label: 'Shift', value: SHIFTS[sheet.fromShift], width: 88 },
    { label: 'Handed over by', value: `${sheet.handedOverBy}, ${time.format(sheet.handedOverAt)}`, width: 139 },
    { label: 'Next shift', value: SHIFTS[sheet.toShift], width: 88 },
  ]);
  y += 14;

  // Handed over days late, the time alone would not be clear.
  const late = sheet.handedOverAt.getTime() - Date.parse(`${sheet.forDate}T12:00:00Z`) > 36 * 3_600_000;
  const clock = (at: Date) => (late ? `${shortDate.format(at)} ${time.format(at)}` : time.format(at));
  const rows = inOrder(sheet.tasks).map((task, i) => {
    const cell = (value: string, x: number, end: number, style: typeof TEXT | typeof BOLD = TEXT, color: string = INK) => {
      const width = end - x - 2 * PADDING;
      return { x: x + PADDING, width, style: { ...style, color }, lines: wrapText(doc, value.replace(/\u00a0/g, ' '), { ...style, maxWidth: width }) };
    };
    const cells = [
      cell(`${i + 1}`, LEFT, TASK_X + PADDING, TEXT, GREY),
      cell(task.label, TASK_X, PERSON_X, task.completed ? TEXT : BOLD),
      ...(task.completed
        ? [cell(task.completedBy ?? '–', PERSON_X, TIME_X), cell(task.completedAt ? clock(task.completedAt) : '–', TIME_X, RIGHT + PADDING)]
        : [cell('Not done', PERSON_X, RIGHT, BOLD, PINK_TEXT)]),
    ];
    return { cells, open: !task.completed, text: Math.max(1, ...cells.map(({ lines }) => lines.length)) * LINE_HEIGHT };
  });
  const confirmation = handoverConfirmation(sheet).flatMap((sentence) => wrapText(doc, sentence, { ...TEXT, maxWidth: RIGHT - LEFT - 2 * PADDING - 6 }));
  const boxHeight = 14 + confirmation.length * LINE_HEIGHT + SIGNATURE_GAP + 28;

  const wrapped = rows.reduce((sum, row) => sum + row.text - LINE_HEIGHT, 0);
  const room = SINGLE_BOTTOM - boxHeight - BOX_GAP - y - HEAD_HEIGHT - wrapped;
  const fitting = room / Math.max(1, rows.length);
  const single = fitting >= ROW_TIGHT;
  const padding = (single ? Math.min(ROW_MAX, fitting) : ROW_MIN) - LINE_HEIGHT;
  // Rounding must not push the last row off a sheet that was measured to fit.
  const bottom = single ? SINGLE_BOTTOM + 1 : BOTTOM;

  let tableTop = y;
  const startTable = () => {
    tableTop = y;
    doc.rect(LEFT, y, RIGHT - LEFT, HEAD_HEIGHT).fill(PINK);
    for (const [label, x] of [['No.', LEFT], ['Task', TASK_X], ['Done by', PERSON_X], ['Time', TIME_X]] as const) {
      drawLine(doc, label, x + PADDING, y + HEAD_HEIGHT / 2 - TEXT_MIDDLE, { ...BOLD, color: '#ffffff' });
    }
    y += HEAD_HEIGHT;
  };
  const nextPage = () => {
    doc.addPage();
    drawLine(doc, title, LEFT, 40, { ...TEXT, size: 9.5, color: GREY });
    y = 62;
  };

  startTable();
  rows.forEach(({ cells, open, text }, i) => {
    const height = text + padding;
    const last = i === rows.length - WITH_SIGNATURE ? rows.slice(i).reduce((sum, row) => sum + row.text + padding, 0) + BOX_GAP + boxHeight : 0;
    if (y + Math.max(height, last) > bottom) {
      frame(doc, tableTop, y);
      nextPage();
      startTable();
    }
    if (open) doc.rect(LEFT, y, RIGHT - LEFT, height).fill(TINT);
    if (i) rule(doc, y);
    for (const { x, width, style, lines } of cells) {
      const first = y + height / 2 - TEXT_MIDDLE - ((lines.length - 1) * LINE_HEIGHT) / 2;
      lines.forEach((value, n) => drawLine(doc, value, x, first + n * LINE_HEIGHT, { ...style, maxWidth: width, minSize: 6 }));
    }
    y += height;
  });
  frame(doc, tableTop, y);

  if (y + BOX_GAP + boxHeight > bottom) nextPage();
  else y += BOX_GAP;
  frame(doc, y, y + boxHeight);
  confirmation.forEach((value, i) => drawLine(doc, value, LEFT + PADDING, y + 12 + i * LINE_HEIGHT, TEXT));
  y += 14 + confirmation.length * LINE_HEIGHT + SIGNATURE_GAP;
  const signatureX = LEFT + 190;
  rule(doc, y, LEFT + PADDING, signatureX - 28, INK);
  rule(doc, y, signatureX, RIGHT - PADDING, INK);
  drawLine(doc, `Bern, ${date.format(sheet.handedOverAt)}`, LEFT + PADDING, y + 5, TEXT);
  drawLine(doc, sheet.handedOverBy, signatureX, y + 5, { ...TEXT, maxWidth: RIGHT - PADDING - signatureX, minSize: 7 });

  const pages = doc.bufferedPageRange().count;
  for (let page = 0; pages > 1 && page < pages; page++) {
    doc.switchToPage(page);
    drawLine(doc, `Page ${page + 1} of ${pages}`, RIGHT, PAGE_HEIGHT - 42, { ...TEXT, size: 9.5, color: GREY, align: 'right' });
  }
  doc.end();
  return done;
}
