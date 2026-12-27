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

const LEFT = 50;
const RIGHT = 545;
const WIDTH = RIGHT - LEFT;
const PAGE_HEIGHT = 841.89;
const FOOTER = PAGE_HEIGHT - 38;
/** Tasks stop here, above the footer. */
const BOTTOM = PAGE_HEIGHT - 56;
const SIGNATURE_HEIGHT = 112;

const PINK = '#e62e8a';
const INK = '#16181d';
const GREY = '#5f6672';
const RULE = '#d5d8de';

const TASK_X = LEFT + 22;
const PERSON_X = 352;
const TIME_X = 482;
const TASK_SIZE = 9.5;
const LINE_HEIGHT = 12.5;

const SHIFTS = SHIFT_HANDOVER_LABELS.en;

const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: HOTEL_TIME_ZONE, ...options });
const longDate = format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = format({ day: 'numeric', month: 'short' });
const time = format({ hour: '2-digit', minute: '2-digit' });
const dateAndTime = (at: Date) => `${format({ day: 'numeric', month: 'long', year: 'numeric' }).format(at)}, ${time.format(at)}`;
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

/** A night shift ends on the next day; then the time alone would not be clear. */
function completedAt(at: Date, forDate: string): string {
  const day = shortDate.format(at);
  return day === shortDate.format(noon(forDate)) ? time.format(at) : `${time.format(at)} (${day})`;
}

function rule(doc: PDFKit.PDFDocument, y: number, color = RULE, width = 0.6): void {
  doc.moveTo(LEFT, y).lineTo(RIGHT, y).lineWidth(width).strokeColor(color).stroke();
}

function drawBox(doc: PDFKit.PDFDocument, y: number, checked: boolean): void {
  doc.roundedRect(LEFT, y, 10, 10, 2).lineWidth(0.9).strokeColor(checked ? INK : GREY).stroke();
  if (checked) doc.moveTo(LEFT + 2.4, y + 5.2).lineTo(LEFT + 4.4, y + 7.4).lineTo(LEFT + 7.8, y + 2.9).lineWidth(1.3).strokeColor(INK).stroke();
}

export function renderHandoverSheetPdf(sheet: HandoverSheet, now = new Date()): Promise<Buffer> {
  const title = `Shift handover – ${SHIFTS[sheet.fromShift]}, ${longDate.format(noon(sheet.forDate))}`;
  // Everything is placed by hand; without margins pdfkit never starts a page itself.
  const doc = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true, info: { Title: title } });
  registerPrintFonts(doc);
  const done = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const completed = sheet.tasks.filter((task) => task.completed);
  const open = sheet.tasks.filter((task) => !task.completed);

  doc.image(printAsset('prize-logo.png'), RIGHT - 92, 40, { width: 92 });
  drawLine(doc, 'Shift handover', LEFT, 42, { size: 22, weight: 700, color: INK });
  drawLine(doc, 'Reception to-do list', LEFT, 72, { size: 11, color: GREY });
  doc.rect(LEFT, 98, 36, 2.5).fill(PINK);

  const facts: [string, string][][] = [
    [
      ['Shift', SHIFTS[sheet.fromShift]],
      ['Date', longDate.format(noon(sheet.forDate))],
    ],
    [
      ['Handed over by', sheet.handedOverBy],
      ['Handed over on', dateAndTime(sheet.handedOverAt)],
    ],
    [
      ['Next shift', SHIFTS[sheet.toShift]],
      ['Tasks', `${completed.length} of ${sheet.tasks.length} completed`],
    ],
  ];
  let y = 118;
  for (const row of facts) {
    row.forEach(([label, value], i) => {
      const x = LEFT + i * (WIDTH / 2);
      drawLine(doc, label, x, y, { size: 9.5, color: GREY });
      drawLine(doc, value, x + 84, y, { size: 9.5, weight: 700, color: INK, maxWidth: WIDTH / 2 - 92, minSize: 7 });
    });
    y += 17;
  }
  y += 14;

  const nextPage = (needed: number, onNewPage?: () => void) => {
    if (y + needed <= BOTTOM) return;
    doc.addPage();
    y = 48;
    onNewPage?.();
  };

  const section = (name: string, tasks: HandoverSheet['tasks'], withPeople: boolean) => {
    const head = (heading: string) => {
      drawLine(doc, heading, LEFT, y, { size: 11.5, weight: 700, color: INK });
      if (withPeople) {
        drawLine(doc, 'Completed by', PERSON_X, y + 3, { size: 8, color: GREY });
        drawLine(doc, 'Time', TIME_X, y + 3, { size: 8, color: GREY });
      }
      y += 19;
      rule(doc, y, INK, 0.8);
    };
    nextPage(60);
    head(`${name} (${tasks.length})`);
    if (!tasks.length) {
      drawLine(doc, 'None', TASK_X, y + 7, { size: TASK_SIZE, color: GREY });
      y += 26;
    }
    for (const task of tasks) {
      const column = (value: string, x: number, right: number) => ({ x, width: right - x, lines: wrapText(doc, value, { size: TASK_SIZE, maxWidth: right - x }) });
      const columns = withPeople
        ? [
            column(task.label, TASK_X, PERSON_X - 14),
            column(task.completedBy ?? '–', PERSON_X, TIME_X - 10),
            column(task.completedAt ? completedAt(task.completedAt, sheet.forDate) : '–', TIME_X, RIGHT + 4),
          ]
        : [column(task.label, TASK_X, RIGHT)];
      const height = Math.max(1, ...columns.map(({ lines }) => lines.length)) * LINE_HEIGHT + 10;
      nextPage(height, () => head(`${name} (continued)`));
      drawBox(doc, y + 6.3, task.completed);
      for (const { x, width, lines } of columns) {
        lines.forEach((line, i) => drawLine(doc, line, x, y + 5.5 + i * LINE_HEIGHT, { size: TASK_SIZE, color: INK, maxWidth: width, minSize: 6 }));
      }
      y += height;
      rule(doc, y);
    }
    y += 22;
  };

  section('Completed', completed, true);
  section('Not completed', open, false);

  // The signature always stands at the bottom of the last page.
  nextPage(SIGNATURE_HEIGHT);
  y = BOTTOM - SIGNATURE_HEIGHT + 8;
  drawLine(doc, 'I confirm that this list shows correctly which tasks were completed during the shift.', LEFT, y, { size: 9.5, color: INK });
  const line = y + 68;
  const fields = [
    { label: 'Name', value: sheet.handedOverBy, x: LEFT, width: 170 },
    { label: 'Date', value: format({ day: '2-digit', month: '2-digit', year: 'numeric' }).format(sheet.handedOverAt), x: LEFT + 190, width: 85 },
    { label: 'Signature', value: '', x: LEFT + 295, width: WIDTH - 295 },
  ];
  for (const { label, value, x, width } of fields) {
    if (value) drawLine(doc, value, x, line - 15, { size: 10, color: INK, maxWidth: width, minSize: 7 });
    doc.moveTo(x, line).lineTo(x + width, line).lineWidth(0.8).strokeColor(INK).stroke();
    drawLine(doc, label, x, line + 5, { size: 8, color: GREY });
  }

  const pages = doc.bufferedPageRange().count;
  for (let page = 0; page < pages; page++) {
    doc.switchToPage(page);
    drawLine(doc, `Prize by Radisson, Bern City · Printed on ${dateAndTime(now)}`, LEFT, FOOTER, { size: 7.5, color: GREY });
    drawLine(doc, `Page ${page + 1} of ${pages}`, RIGHT - 42, FOOTER, { size: 7.5, color: GREY });
  }
  doc.end();
  return done;
}
