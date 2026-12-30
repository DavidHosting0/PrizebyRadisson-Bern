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
  /** Everyone who worked in the shift. Each of them gets a line to sign. */
  signedBy: string[];
  tasks: { label: string; completed: boolean; completedBy: string | null; completedAt: Date | null }[];
  /** What was special about the shift. */
  notes: { text: string; writtenBy: string; writtenAt: Date }[];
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
/** With more, a note runs on without its line breaks. A row has to fit on one page. */
const MAX_LINES = 30;
/** From the top of a line of text to the middle of its capitals. */
const TEXT_MIDDLE = 7;
const HEAD_HEIGHT = 25;
/** Rows get higher while there is room, so that a short list fills the sheet too. */
const ROW_MIN = 21;
/** Lower rows are fine when that saves a second sheet. */
const ROW_TIGHT = 16;
const ROW_MAX = 35;
/** Below each table, and above the signature. */
const ROOMY = { gap: 18, signature: 62 };
/** Also only to save a second sheet. */
const TIGHT = { gap: 11, signature: 36 };
/** From one row of signatures to the next: the name below the line, then room to sign. */
const NEXT_SIGNATURES = LINE_HEIGHT + 5;
const SIGNATURE_GAP = 24;
/** Rows that come along when the signature needs a new page. It never stands there alone. */
const WITH_SIGNATURE = 3;
/** Where the pages after the first begin. */
const NEXT_PAGE_TOP = 62;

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

/** What the people sign, sentence by sentence. */
export function handoverConfirmation(sheet: HandoverSheet): string[] {
  const from = SHIFTS[sheet.fromShift].toLowerCase();
  const to = SHIFTS[sheet.toShift].toLowerCase();
  const open = sheet.tasks.filter((task) => !task.completed).length;
  const confirmed = `${sheet.signedBy.length > 1 ? 'We' : 'I'} confirm that this sheet shows correctly which tasks were completed during the ${from} of ${daysOf(sheet).replace(/ /g, '\u00a0')}, by whom and at what time.`;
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

/** Side by side, as evenly as possible: three in a row, but four as two and two. */
export function signatureRows(names: string[]): string[][] {
  const columns = names.length === 4 ? 2 : Math.min(3, names.length);
  return Array.from({ length: Math.ceil(names.length / columns) }, (_, i) => names.slice(i * columns, (i + 1) * columns));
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

type Cell = { x: number; width: number; style: Omit<typeof TEXT, 'weight' | 'color'> & { weight: 400 | 700; color: string }; lines: string[] };
type Row = { cells: Cell[]; /** Tinted: the task is not done. */ open: boolean; text: number };
type Table = { fill: string; color: string; head: [label: string, x: number][]; rows: Row[] };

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
  const cell = (value: string, x: number, end: number, style: typeof TEXT | typeof BOLD = TEXT, color: string = INK): Cell => {
    const width = end - x - 2 * PADDING;
    const wrap = (text: string) => wrapText(doc, text.replace(/\u00a0/g, ' '), { ...style, maxWidth: width });
    const lines = value.split('\n').flatMap(wrap);
    return { x: x + PADDING, width, style: { ...style, color }, lines: lines.length > MAX_LINES ? wrap(value) : lines };
  };
  const row = (cells: Cell[], open = false): Row => ({ cells, open, text: Math.max(1, ...cells.map(({ lines }) => lines.length)) * LINE_HEIGHT });
  const tasks: Table = {
    fill: PINK,
    color: '#ffffff',
    head: [['No.', LEFT], ['Task', TASK_X], ['Done by', PERSON_X], ['Time', TIME_X]],
    rows: inOrder(sheet.tasks).map((task, i) =>
      row(
        [
          cell(`${i + 1}`, LEFT, TASK_X + PADDING, TEXT, GREY),
          cell(task.label, TASK_X, PERSON_X, task.completed ? TEXT : BOLD),
          ...(task.completed
            ? [cell(task.completedBy ?? '–', PERSON_X, TIME_X), cell(task.completedAt ? clock(task.completedAt) : '–', TIME_X, RIGHT + PADDING)]
            : [cell('Not done', PERSON_X, RIGHT, BOLD, PINK_TEXT)]),
        ],
        !task.completed,
      ),
    ),
  };
  const notes: Table = {
    fill: PINK_TINT,
    color: PINK_TEXT,
    head: [['Notable events', LEFT], ['Noted by', PERSON_X], ['Time', TIME_X]],
    rows: sheet.notes.map((note) =>
      row([cell(note.text, LEFT, PERSON_X), cell(note.writtenBy, PERSON_X, TIME_X), cell(clock(note.writtenAt), TIME_X, RIGHT + PADDING)]),
    ),
  };
  const tables = notes.rows.length ? [tasks, notes] : [tasks];
  const confirmation = handoverConfirmation(sheet).flatMap((sentence) => wrapText(doc, sentence, { ...TEXT, maxWidth: RIGHT - LEFT - 2 * PADDING - 6 }));
  const signatures = signatureRows(sheet.signedBy);
  const several = sheet.signedBy.length > 1;
  /** Above the lines of several people stands one date for all of them. */
  const dateHeight = several ? LINE_HEIGHT + 4 : 0;
  const boxHeight = (room: number) =>
    14 + confirmation.length * LINE_HEIGHT + dateHeight + signatures.length * room + (signatures.length - 1) * NEXT_SIGNATURES + 28;

  const rows = tables.flatMap((table) => table.rows);
  const wrapped = rows.reduce((sum, { text }) => sum + text - LINE_HEIGHT, 0);
  const top = y;
  const fitting = ({ gap, signature }: typeof ROOMY) =>
    (SINGLE_BOTTOM - boxHeight(signature) - top - tables.length * (HEAD_HEIGHT + gap) - wrapped) / Math.max(1, rows.length);
  const single = [ROOMY, TIGHT].find((spacing) => fitting(spacing) >= ROW_TIGHT);
  const { gap, signature } = single ?? ROOMY;
  const padding = (single ? Math.min(ROW_MAX, fitting(single)) : ROW_MIN) - LINE_HEIGHT;
  // Rounding must not push the last row off a sheet that was measured to fit.
  const bottom = single ? SINGLE_BOTTOM + 1 : BOTTOM;

  const nextPage = () => {
    doc.addPage();
    drawLine(doc, title, LEFT, 40, { ...TEXT, size: 9.5, color: GREY });
    y = NEXT_PAGE_TOP;
  };
  const drawTable = ({ fill, color, head, rows }: Table, after: number) => {
    let from = y;
    const start = () => {
      from = y;
      doc.rect(LEFT, y, RIGHT - LEFT, HEAD_HEIGHT).fill(fill);
      for (const [label, x] of head) drawLine(doc, label, x + PADDING, y + HEAD_HEIGHT / 2 - TEXT_MIDDLE, { ...BOLD, color });
      y += HEAD_HEIGHT;
    };
    /** What has to fit on the page for row i to stand there: the row, or the last rows with what follows. */
    const needed = (i: number) => {
      const height = (rows[i]?.text ?? 0) + padding;
      if (!after || i !== Math.max(0, rows.length - WITH_SIGNATURE)) return height;
      const rest = rows.slice(i).reduce((sum, { text }) => sum + text + padding, 0) + after;
      return NEXT_PAGE_TOP + HEAD_HEIGHT + rest <= bottom ? rest : height;
    };
    if (y + HEAD_HEIGHT + needed(0) > bottom) nextPage();
    start();
    rows.forEach(({ cells, open, text }, i) => {
      const height = text + padding;
      if (i && y + needed(i) > bottom) {
        frame(doc, from, y);
        nextPage();
        start();
      }
      if (open) doc.rect(LEFT, y, RIGHT - LEFT, height).fill(TINT);
      if (y > from + HEAD_HEIGHT) rule(doc, y);
      for (const { x, width, style, lines } of cells) {
        const first = y + height / 2 - TEXT_MIDDLE - ((lines.length - 1) * LINE_HEIGHT) / 2;
        lines.forEach((value, n) => drawLine(doc, value, x, first + n * LINE_HEIGHT, { ...style, maxWidth: width, minSize: 6 }));
      }
      y += height;
    });
    frame(doc, from, y);
    y += gap;
  };
  tables.forEach((table, i) => drawTable(table, i === tables.length - 1 ? gap + boxHeight(signature) : 0));

  if (y + boxHeight(signature) > bottom) nextPage();
  frame(doc, y, y + boxHeight(signature));
  confirmation.forEach((value, i) => drawLine(doc, value, LEFT + PADDING, y + 12 + i * LINE_HEIGHT, TEXT));
  y += 14 + confirmation.length * LINE_HEIGHT;
  const place = `Bern, ${date.format(sheet.handedOverAt)}`;
  const sign = (name: string, from: number, to: number) => {
    rule(doc, y, from, to, INK);
    drawLine(doc, name, from, y + 5, { ...TEXT, maxWidth: to - from, minSize: 7 });
  };
  if (several) {
    drawLine(doc, place, LEFT + PADDING, y + 3, TEXT);
    y += dateHeight;
    const columns = signatures[0].length;
    const width = (RIGHT - LEFT - 2 * PADDING - (columns - 1) * SIGNATURE_GAP) / columns;
    signatures.forEach((names, i) => {
      y += signature + (i ? NEXT_SIGNATURES : 0);
      names.forEach((name, n) => sign(name, LEFT + PADDING + n * (width + SIGNATURE_GAP), LEFT + PADDING + n * (width + SIGNATURE_GAP) + width));
    });
  } else {
    const signatureX = LEFT + 190;
    y += signature;
    sign(place, LEFT + PADDING, signatureX - 28);
    sign(sheet.signedBy[0], signatureX, RIGHT - PADDING);
  }

  const pages = doc.bufferedPageRange().count;
  for (let page = 0; pages > 1 && page < pages; page++) {
    doc.switchToPage(page);
    drawLine(doc, `Page ${page + 1} of ${pages}`, RIGHT, PAGE_HEIGHT - 42, { ...TEXT, size: 9.5, color: GREY, align: 'right' });
  }
  doc.end();
  return done;
}
