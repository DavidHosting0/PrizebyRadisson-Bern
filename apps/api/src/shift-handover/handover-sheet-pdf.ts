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

const LEFT = 57;
const RIGHT = 541;
/** Everything except the logo and the times starts on this line. */
const AXIS = 152;
const PERSON_X = 426;
const PAGE_HEIGHT = 841.89;
/** The list stops here, above the page number. */
const BOTTOM = PAGE_HEIGHT - 60;

const INK = '#1c1c1c';
const GREY = '#6b6b6b';
const RULE = '#c9c9c9';

const TEXT = { family: 'geologica', weight: 300, size: 10.5, color: INK } as const;
const BOLD = { ...TEXT, weight: 500 } as const;
const SMALL = { ...TEXT, size: 8.5, color: GREY } as const;
const HEADLINE = 24;
const LINE_HEIGHT = 15;
const PARAGRAPH_LINE = 16;
const HEAD_HEIGHT = 17;
/** Rows get higher while there is room, so that a short list fills the sheet too. */
const ROW_MIN = 21;
const ROW_MAX = 34;
/** From the rule above the confirmation to its text, and from its text to the signature line. */
const CONFIRMATION_GAP = 20;
const SIGNATURE_GAP = 60;

const SHIFTS = SHIFT_HANDOVER_LABELS.en;

const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: HOTEL_TIME_ZONE, ...options });
const longDate = format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const date = format({ day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = format({ day: 'numeric', month: 'short' });
const time = format({ hour: '2-digit', minute: '2-digit' });
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

/** A night shift ends on the next day; then the time alone would not be clear. */
function timeOn(at: Date, forDate: string): string {
  const day = shortDate.format(at);
  return day === shortDate.format(noon(forDate)) ? time.format(at) : `${time.format(at)}, ${day}`;
}

function rule(doc: PDFKit.PDFDocument, y: number, { from = LEFT, color = RULE, width = 0.5 } = {}): void {
  doc.moveTo(from, y).lineTo(RIGHT, y).lineWidth(width).strokeColor(color).stroke();
}

/** What the person signs, sentence by sentence. */
export function handoverConfirmation(sheet: HandoverSheet): string[] {
  const from = SHIFTS[sheet.fromShift].toLowerCase();
  const to = SHIFTS[sheet.toShift].toLowerCase();
  const open = sheet.tasks.filter((task) => !task.completed).length;
  const confirmed = `I confirm that this sheet shows correctly which tasks were completed during the ${from} on ${date.format(noon(sheet.forDate))}, by whom and at what time.`;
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

export function renderHandoverSheetPdf(sheet: HandoverSheet): Promise<Buffer> {
  const headline = `${SHIFTS[sheet.fromShift]} handover`;
  const day = longDate.format(noon(sheet.forDate));
  // Everything is placed by hand; without margins pdfkit never starts a page itself.
  const doc = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true, info: { Title: `${headline}, ${day}` } });
  registerPrintFonts(doc);
  const done = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const handedOver = `Handed over by ${sheet.handedOverBy} to the ${SHIFTS[sheet.toShift].toLowerCase()} at ${timeOn(sheet.handedOverAt, sheet.forDate)}`;
  const completed = sheet.tasks.filter((task) => task.completed).length;
  doc.image(printAsset('prize-logo.png'), LEFT, 53, { width: 74 });
  drawLine(doc, headline, AXIS, 48, { ...BOLD, size: HEADLINE });
  drawLine(doc, day, AXIS, 78, { ...TEXT, size: HEADLINE });
  let y = 121;
  for (const value of [...wrapText(doc, handedOver, { ...TEXT, maxWidth: RIGHT - AXIS }), `${completed} of ${sheet.tasks.length} tasks done`]) {
    drawLine(doc, value, AXIS, y, TEXT);
    y += PARAGRAPH_LINE;
  }
  y += 31;

  const rows = inOrder(sheet.tasks).map((task) => {
    const cell = (value: string, x: number, width: number) => {
      const style = task.completed ? TEXT : BOLD;
      return { x, width, style, lines: wrapText(doc, value, { ...style, maxWidth: width }) };
    };
    const cells = task.completed
      ? [
          cell(task.completedAt ? timeOn(task.completedAt, sheet.forDate) : '–', LEFT, AXIS - LEFT - 8),
          cell(task.label, AXIS, PERSON_X - AXIS - 10),
          cell(task.completedBy ?? '–', PERSON_X, RIGHT - PERSON_X),
        ]
      : [cell('Not done', LEFT, AXIS - LEFT - 8), cell(task.label, AXIS, RIGHT - AXIS)];
    return { cells, text: Math.max(1, ...cells.map(({ lines }) => lines.length)) * LINE_HEIGHT };
  });
  const confirmation = handoverConfirmation(sheet).flatMap((sentence) => wrapText(doc, sentence, { ...TEXT, maxWidth: RIGHT - AXIS }));
  const confirmationHeight = CONFIRMATION_GAP + confirmation.length * PARAGRAPH_LINE + SIGNATURE_GAP + 20;

  const wrapped = rows.reduce((sum, row) => sum + row.text - LINE_HEIGHT, 0);
  const room = BOTTOM - confirmationHeight - y - HEAD_HEIGHT - wrapped;
  const padding = Math.min(ROW_MAX, Math.max(ROW_MIN, room / Math.max(1, rows.length))) - LINE_HEIGHT;

  const startList = () => {
    drawLine(doc, 'Time', LEFT, y, SMALL);
    drawLine(doc, 'Task', AXIS, y, SMALL);
    drawLine(doc, 'Done by', PERSON_X, y, SMALL);
    y += HEAD_HEIGHT;
    rule(doc, y, { color: INK, width: 1 });
  };
  const nextPage = () => {
    doc.addPage();
    drawLine(doc, `${headline}, ${day}`, AXIS, 46, SMALL);
    y = 78;
  };

  startList();
  rows.forEach(({ cells, text }, i) => {
    const height = text + padding;
    if (y + height > BOTTOM) {
      nextPage();
      startList();
    } else if (i) rule(doc, y);
    for (const { x, width, style, lines } of cells) {
      lines.forEach((value, n) => drawLine(doc, value, x, y + padding / 2 + 0.5 + n * LINE_HEIGHT, { ...style, maxWidth: width, minSize: 6 }));
    }
    y += height;
  });

  if (y + confirmationHeight > BOTTOM) nextPage();
  rule(doc, y, { color: INK, width: 1 });
  y += CONFIRMATION_GAP;
  drawLine(doc, 'Confirmation', LEFT, y, BOLD);
  confirmation.forEach((value, i) => drawLine(doc, value, AXIS, y + i * PARAGRAPH_LINE, TEXT));
  y += confirmation.length * PARAGRAPH_LINE + SIGNATURE_GAP;
  drawLine(doc, 'Signature', LEFT, y - 11, BOLD);
  rule(doc, y, { from: AXIS, color: INK, width: 0.75 });
  drawLine(doc, sheet.handedOverBy, AXIS, y + 6, { ...TEXT, maxWidth: 240, minSize: 7 });
  drawLine(doc, `Bern, ${date.format(sheet.handedOverAt)}`, RIGHT, y + 6, { ...TEXT, align: 'right' });

  const pages = doc.bufferedPageRange().count;
  for (let page = 0; pages > 1 && page < pages; page++) {
    doc.switchToPage(page);
    drawLine(doc, `Page ${page + 1} of ${pages}`, RIGHT, PAGE_HEIGHT - 44, { ...SMALL, align: 'right' });
  }
  doc.end();
  return done;
}
