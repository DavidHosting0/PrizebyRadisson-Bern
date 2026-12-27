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

/** The left margin has room for the holes: the sheet goes into a folder. */
const LEFT = 64;
const RIGHT = 549;
const PAGE_HEIGHT = 841.89;
/** The table stops here, above the page number. */
const BOTTOM = PAGE_HEIGHT - 58;
const SIGNATURE_HEIGHT = 108;

/** One line down the whole sheet: the fields, the table and the signature share it. */
const PERSON_X = 340;
const TIME_X = 460;
const PADDING = 6;

const TEXT = { size: 10, family: 'liberation' } as const;
const SMALL = { size: 7.5, family: 'liberation' } as const;
const LINE_HEIGHT = 12.5;
const HEAD_HEIGHT = 19;
/** Rows get higher while there is room, so that a short list fills the sheet too. */
const ROW_MIN = 20;
const ROW_MAX = 30;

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

function line(doc: PDFKit.PDFDocument, x1: number, y1: number, x2: number, y2: number): void {
  doc.moveTo(x1, y1).lineTo(x2, y2).lineWidth(0.4).strokeColor('#000000').stroke();
}

export function renderHandoverSheetPdf(sheet: HandoverSheet): Promise<Buffer> {
  const title = `Shift handover, ${SHIFTS[sheet.fromShift]}, ${longDate.format(noon(sheet.forDate))}`;
  // Everything is placed by hand; without margins pdfkit never starts a page itself.
  const doc = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true, info: { Title: title } });
  registerPrintFonts(doc);
  const done = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  doc.image(printAsset('prize-logo.png'), LEFT, 36, { width: 78 });
  drawLine(doc, 'Shift handover', RIGHT, 50, { size: 17, weight: 700, family: 'liberation', align: 'right' });
  drawLine(doc, 'Reception, Bern City', RIGHT, 72, { ...TEXT, align: 'right' });

  let y = 104;
  const completed = sheet.tasks.filter((task) => task.completed).length;
  const fields = [
    ['Shift', SHIFTS[sheet.fromShift], 'Date', longDate.format(noon(sheet.forDate))],
    ['Handed over by', sheet.handedOverBy, 'Handed over at', timeOn(sheet.handedOverAt, sheet.forDate)],
    ['Next shift', SHIFTS[sheet.toShift], 'Tasks done', `${completed} of ${sheet.tasks.length}`],
  ];
  const fieldsTop = y;
  for (const [left, leftValue, right, rightValue] of fields) {
    line(doc, LEFT, y, RIGHT, y);
    for (const [label, value, x, end] of [[left, leftValue, LEFT, PERSON_X], [right, rightValue, PERSON_X, RIGHT]] as const) {
      drawLine(doc, label, x + PADDING, y + 5, SMALL);
      drawLine(doc, value, x + PADDING, y + 15, { ...TEXT, size: 10.5, maxWidth: end - x - 2 * PADDING, minSize: 7 });
    }
    y += 32;
  }
  line(doc, LEFT, y, RIGHT, y);
  line(doc, PERSON_X, fieldsTop, PERSON_X, y);
  y += 16;

  const rows = sheet.tasks.map((task) => {
    const cell = (value: string, x: number, end: number, weight: 400 | 700 = 400) => ({
      x: x + PADDING,
      width: end - x - 2 * PADDING,
      weight,
      lines: wrapText(doc, value, { ...TEXT, weight, maxWidth: end - x - 2 * PADDING }),
    });
    const cells = task.completed
      ? [
          cell(task.label, LEFT, PERSON_X),
          cell(task.completedBy ?? '', PERSON_X, TIME_X),
          cell(task.completedAt ? timeOn(task.completedAt, sheet.forDate) : '', TIME_X, RIGHT),
        ]
      : [cell(task.label, LEFT, PERSON_X), cell('Not done', PERSON_X, RIGHT, 700)];
    return { cells, open: !task.completed, text: Math.max(1, ...cells.map(({ lines }) => lines.length)) * LINE_HEIGHT };
  });
  const wrapped = rows.reduce((sum, row) => sum + row.text - LINE_HEIGHT, 0);
  const room = BOTTOM - SIGNATURE_HEIGHT - y - HEAD_HEIGHT - wrapped;
  const padding = Math.min(ROW_MAX, Math.max(ROW_MIN, room / Math.max(1, rows.length))) - LINE_HEIGHT;

  let tableTop = y;
  const startTable = () => {
    tableTop = y;
    doc.rect(LEFT, y, RIGHT - LEFT, HEAD_HEIGHT).fill('#e6e6e6');
    line(doc, LEFT, y, RIGHT, y);
    for (const [label, x] of [['Task', LEFT], ['Done by', PERSON_X], ['Time', TIME_X]] as const) {
      drawLine(doc, label, x + PADDING, y + 5, { ...TEXT, size: 9, weight: 700 });
    }
    line(doc, TIME_X, y, TIME_X, y + HEAD_HEIGHT);
    y += HEAD_HEIGHT;
    line(doc, LEFT, y, RIGHT, y);
  };
  const endTable = () => line(doc, PERSON_X, tableTop, PERSON_X, y);
  const nextPage = () => {
    doc.addPage();
    drawLine(doc, title, LEFT, 40, { ...TEXT, size: 9 });
    y = 60;
  };

  startTable();
  for (const { cells, open, text } of rows) {
    const height = text + padding;
    if (y + height > BOTTOM) {
      endTable();
      nextPage();
      startTable();
    }
    for (const { x, width, weight, lines } of cells) {
      const top = y + (height - lines.length * LINE_HEIGHT) / 2 + 1;
      lines.forEach((value, i) => drawLine(doc, value, x, top + i * LINE_HEIGHT, { ...TEXT, weight, maxWidth: width, minSize: 6 }));
    }
    if (!open) line(doc, TIME_X, y, TIME_X, y + height);
    y += height;
    line(doc, LEFT, y, RIGHT, y);
  }
  endTable();

  // The signature always stands at the bottom of the last page.
  if (y + SIGNATURE_HEIGHT > BOTTOM) nextPage();
  const signature = BOTTOM - 30;
  drawLine(doc, 'I confirm that this list is correct.', LEFT + PADDING, signature - 58, TEXT);
  drawLine(doc, `Bern, ${date.format(sheet.handedOverAt)}`, LEFT + PADDING, signature - 9, TEXT);
  line(doc, PERSON_X, signature, RIGHT, signature);
  drawLine(doc, 'Signature', PERSON_X + PADDING, signature + 4, SMALL);
  drawLine(doc, sheet.handedOverBy, PERSON_X + PADDING, signature + 14, { ...TEXT, maxWidth: RIGHT - PERSON_X - PADDING, minSize: 7 });

  const pages = doc.bufferedPageRange().count;
  for (let page = 0; pages > 1 && page < pages; page++) {
    doc.switchToPage(page);
    drawLine(doc, `Page ${page + 1} of ${pages}`, RIGHT, PAGE_HEIGHT - 42, { ...SMALL, size: 8, align: 'right' });
  }
  doc.end();
  return done;
}
