import { PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream, PDFRef, type PDFContext, type PDFDocument, type PDFObject, type PDFPage } from 'pdf-lib';
import { readFont, streamBytes, type FontReader } from './pdf-fonts';
import { isDict, isName, isString, parseContent, type ContentOp, type Operand } from './pdf-tokens';

/**
 * Reads where which text stands on the pages of a PDF: first every single
 * piece of text as the file draws it ("run"), then the lines a person sees.
 * Coordinates are in points from the lower left corner of the page.
 */

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
];

export type Color = [number, number, number];

/** One stream of drawing instructions: a page's own, or a part it places ("form"). */
export type ContentStream = {
  key: string;
  /** Null for the content of a page, else the form it is. */
  form: PDFRef | null;
  bytes: Uint8Array;
  ops: ContentOp[];
};

export type TextRun = {
  page: number;
  stream: ContentStream;
  op: ContentOp;
  text: string;
  x: number;
  y: number;
  endX: number;
  size: number;
  bold: boolean;
  font: string;
  color: Color;
  /** Level text from left to right that can be seen. */
  plain: boolean;
  /** Name of the font on this page, e.g. "F1". */
  fontKey: string;
  /** Where the instruction starts writing, spaces included. */
  at: [number, number];
  /**
   * The one "x y Td" that puts this text where it is, when nothing else has a
   * say in it (no scaling, no extra spacing): then it can be moved or written
   * anew with the same font. Else null.
   */
  place: ContentOp | null;
  /** Instruction with the same effect on what follows, but without the text. */
  blank: string;
  /** Marked with a copy of the text for screen readers; it has to go with the text. */
  marks: ContentOp[];
};

/** A horizontal line or the edge of a box; new text must not run over it. */
export type Rule = { page: number; y: number; x1: number; x2: number };

export type PageText = {
  runs: TextRun[];
  rules: Rule[];
  /** All fonts the page knows, by their name on it. */
  fonts: Map<string, FontReader>;
};

export type TextLine = {
  id: string;
  page: number;
  text: string;
  x: number;
  y: number;
  endX: number;
  size: number;
  bold: boolean;
  runs: TextRun[];
};

type State = {
  ctm: Matrix;
  color: Color;
  font: FontReader | null;
  fontKey: string;
  size: number;
  charSpace: number;
  wordSpace: number;
  scale: number;
  leading: number;
  rise: number;
  invisible: boolean;
};

const nums = (args: Operand[]): number[] => args.map((a) => (typeof a === 'number' ? a : 0));
const fixed = (n: number) => (Number.isFinite(n) ? Number(n.toFixed(4)).toString() : '0');
const clamp = (n: number) => Math.min(1, Math.max(0, n));

function colorOf(components: number[]): Color | null {
  if (components.length === 1) return [clamp(components[0]), clamp(components[0]), clamp(components[0])];
  if (components.length === 3) return components.map(clamp) as Color;
  if (components.length === 4) {
    const [c, m, y, k] = components.map(clamp);
    return [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)];
  }
  return null;
}

export class PageReader {
  private readonly fonts = new Map<PDFDict, FontReader>();
  private readonly context: PDFContext;

  constructor(doc: PDFDocument) {
    this.context = doc.context;
  }

  private lookup(o: PDFObject | undefined): PDFObject | undefined {
    return o instanceof PDFRef ? this.context.lookup(o) : o;
  }

  private dict(parent: PDFDict | undefined, key: string): PDFDict | undefined {
    const o = this.lookup(parent?.get(PDFName.of(key)));
    return o instanceof PDFDict ? o : o instanceof PDFRawStream ? o.dict : undefined;
  }

  /** The page's own drawing instructions; several streams count as one. */
  static contentBytes(page: PDFPage): Uint8Array {
    const contents = page.node.Contents();
    const streams = contents instanceof PDFArray ? contents.asArray().map((o) => (o instanceof PDFRef ? page.doc.context.lookup(o) : o)) : [contents];
    const parts = streams.map((s) => streamBytes(s) ?? new Uint8Array());
    return new Uint8Array(Buffer.concat(parts.flatMap((p) => [p, Buffer.from('\n')])));
  }

  read(page: PDFPage, index: number): PageText {
    const bytes = PageReader.contentBytes(page);
    const resources = page.node.Resources();
    const names = this.dict(resources, 'Font')?.keys() ?? [];
    const fonts = new Map(names.flatMap((k) => { const f = this.fontOf(resources, k.decodeText()); return f ? [[k.decodeText(), f] as const] : []; }));
    const out: PageText = { runs: [], rules: [], fonts };
    const stream: ContentStream = { key: `page:${index}`, form: null, bytes, ops: parseContent(bytes) };
    this.run(stream, resources, IDENTITY, index, out, 0);
    return out;
  }

  private fontOf(resources: PDFDict | undefined, name: string): FontReader | null {
    const dict = this.dict(this.dict(resources, 'Font'), name);
    if (!dict) return null;
    const known = this.fonts.get(dict) ?? readFont(this.context, dict);
    this.fonts.set(dict, known);
    return known;
  }

  private run(stream: ContentStream, resources: PDFDict | undefined, start: Matrix, page: number, out: PageText, depth: number, inherited?: State) {
    let s: State = {
      ...(inherited ?? { color: [0, 0, 0], font: null, fontKey: '', size: 0, charSpace: 0, wordSpace: 0, scale: 1, leading: 0, rise: 0, invisible: false }),
      ctm: start,
    };
    const stack: State[] = [];
    let tm: Matrix = IDENTITY;
    let tlm: Matrix = IDENTITY;
    // How the text of the current BT ... ET came to its place.
    let moves: ContentOp[] = [];
    const marks: (ContentOp | null)[] = [];
    let path: Rule[] = [];
    let at: [number, number] = [0, 0];

    const point = (x: number, y: number): [number, number] => {
      const p = multiply([1, 0, 0, 1, x, y], s.ctm);
      return [p[4], p[5]];
    };
    const edge = (from: [number, number], to: [number, number]) => {
      if (Math.abs(from[1] - to[1]) < 1 && Math.abs(from[0] - to[0]) > 10) {
        path.push({ page, y: from[1], x1: Math.min(from[0], to[0]), x2: Math.max(from[0], to[0]) });
      }
    };
    const move = (x: number, y: number) => {
      tlm = multiply([1, 0, 0, 1, x, y], tlm);
      tm = tlm;
    };

    const show = (op: ContentOp, pieces: Operand[], before = '') => {
      const from = tm;
      let text = '';
      let advance = 0;
      // Where the visible letters start and end; some programs pad with spaces.
      let ink: [number, number] | null = null;
      const go = (tx: number) => {
        advance += tx;
        tm = multiply([1, 0, 0, 1, tx, 0], tm);
      };
      for (const piece of pieces) {
        if (typeof piece === 'number') {
          const tx = (-piece / 1000) * s.size * s.scale;
          // A big gap inside one instruction is a space (or a column) to the eye.
          if (-piece > 200 && text && !text.endsWith(' ')) text += ' ';
          go(tx);
        } else if (isString(piece)) {
          for (const g of s.font?.decode(piece.bytes) ?? []) {
            text += g.text;
            const inkFrom = advance;
            go(((g.width / 1000) * s.size + s.charSpace + (g.wordSpace ? s.wordSpace : 0)) * s.scale);
            if (g.text.trim()) ink = [ink ? ink[0] : inkFrom, advance];
          }
        }
      }
      const [inkStart, inkEnd] = ink ?? [0, advance];
      const placed = multiply(from, s.ctm);
      const user = multiply([1, 0, 0, 1, inkStart, s.rise], placed);
      const end = multiply([1, 0, 0, 1, inkEnd, s.rise], placed);
      const size = Math.abs(s.size) * Math.hypot(user[2], user[3]);
      const kern = s.size && s.scale ? (-advance * 1000) / (s.size * s.scale) : 0;
      out.runs.push({
        page,
        stream,
        op,
        text,
        x: user[4],
        y: user[5],
        endX: end[4],
        size,
        bold: s.font?.bold ?? false,
        font: s.font?.name ?? '',
        fontKey: s.fontKey,
        at: [placed[4], placed[5]],
        place: moves.length === 1 && moves[0].op === 'Td' && s.ctm.every((v, i) => v === IDENTITY[i]) && !s.charSpace && !s.wordSpace && s.scale === 1 && !s.rise && s.size > 0 ? moves[0] : null,
        color: s.color,
        plain: !s.invisible && size > 0 && user[0] * s.size > 0 && Math.abs(user[1]) < 1e-3 && Math.abs(user[2]) < 1e-3 * Math.abs(user[3]) + 1e-6 && user[3] * s.size > 0,
        blank: `${before}[${fixed(kern)}] TJ`,
        marks: marks.filter((m): m is ContentOp => m !== null),
      });
    };

    for (const op of stream.ops) {
      const n = nums(op.args);
      if (['Td', 'TD', 'Tm', 'T*', "'", '"'].includes(op.op)) moves.push(op);
      switch (op.op) {
        case 'q':
          stack.push(s);
          s = { ...s };
          break;
        case 'Q':
          s = stack.pop() ?? s;
          break;
        case 'cm':
          s = { ...s, ctm: multiply(n.slice(0, 6) as Matrix, s.ctm) };
          break;
        case 'BT':
          tm = tlm = IDENTITY;
          moves = [];
          break;
        case 'Tf':
          s = { ...s, fontKey: isName(op.args[0]) ? op.args[0].name : '', font: isName(op.args[0]) ? this.fontOf(resources, op.args[0].name) : null, size: n[1] ?? 0 };
          break;
        case 'Tc':
          s = { ...s, charSpace: n[0] ?? 0 };
          break;
        case 'Tw':
          s = { ...s, wordSpace: n[0] ?? 0 };
          break;
        case 'Tz':
          s = { ...s, scale: (n[0] ?? 100) / 100 };
          break;
        case 'TL':
          s = { ...s, leading: n[0] ?? 0 };
          break;
        case 'Ts':
          s = { ...s, rise: n[0] ?? 0 };
          break;
        case 'Tr':
          s = { ...s, invisible: n[0] === 3 || n[0] === 7 };
          break;
        case 'Td':
          move(n[0], n[1]);
          break;
        case 'TD':
          s = { ...s, leading: -n[1] };
          move(n[0], n[1]);
          break;
        case 'Tm':
          tm = tlm = n.slice(0, 6) as Matrix;
          break;
        case 'T*':
          move(0, -s.leading);
          break;
        case 'Tj':
          show(op, op.args);
          break;
        case 'TJ':
          show(op, Array.isArray(op.args[0]) ? op.args[0] : []);
          break;
        case "'":
          move(0, -s.leading);
          show(op, op.args, 'T* ');
          break;
        case '"':
          s = { ...s, wordSpace: n[0] ?? 0, charSpace: n[1] ?? 0 };
          move(0, -s.leading);
          show(op, [op.args[2] ?? null], `${fixed(n[0])} Tw ${fixed(n[1])} Tc T* `);
          break;
        case 'g':
        case 'rg':
        case 'k':
        case 'sc':
        case 'scn':
          s = { ...s, color: (op.args.every((a) => typeof a === 'number') ? colorOf(n) : null) ?? [0, 0, 0] };
          break;
        case 'cs':
          s = { ...s, color: [0, 0, 0] };
          break;
        case 'BMC':
          marks.push(null);
          break;
        case 'BDC':
          marks.push(isDict(op.args[1]) && op.args[1].entries.has('ActualText') ? op : null);
          break;
        case 'EMC':
          marks.pop();
          break;
        case 'm':
          at = point(n[0], n[1]);
          break;
        case 'l': {
          const to = point(n[0], n[1]);
          edge(at, to);
          at = to;
          break;
        }
        case 're': {
          edge(point(n[0], n[1]), point(n[0] + n[2], n[1]));
          edge(point(n[0], n[1] + n[3]), point(n[0] + n[2], n[1] + n[3]));
          break;
        }
        case 'S':
        case 's':
        case 'f':
        case 'F':
        case 'f*':
        case 'B':
        case 'B*':
        case 'b':
        case 'b*':
          out.rules.push(...path);
          path = [];
          break;
        case 'n':
          path = [];
          break;
        case 'Do': {
          if (!isName(op.args[0]) || depth > 8) break;
          const objects = this.dict(resources, 'XObject');
          const ref = objects?.get(PDFName.of(op.args[0].name));
          const form = this.lookup(ref);
          if (!(form instanceof PDFRawStream) || form.dict.get(PDFName.of('Subtype')) !== PDFName.of('Form')) break;
          const bytes = streamBytes(form)!;
          const m = this.lookup(form.dict.get(PDFName.of('Matrix')));
          const matrix = m instanceof PDFArray ? (m.asArray().map((v) => (this.lookup(v) instanceof PDFNumber ? (this.lookup(v) as PDFNumber).asNumber() : 0)) as Matrix) : IDENTITY;
          this.run(
            { key: ref instanceof PDFRef ? `form:${ref.toString()}` : `${stream.key}/${op.args[0].name}`, form: ref instanceof PDFRef ? ref : null, bytes, ops: parseContent(bytes) },
            this.dict(form.dict, 'Resources') ?? resources,
            multiply(matrix, s.ctm),
            page,
            out,
            depth + 1,
            s,
          );
          break;
        }
      }
    }
  }
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The lines of one page as a person reads them: top to bottom, columns apart. */
export function linesOf(page: PageText, index: number): TextLine[] {
  const runs = page.runs.filter((r) => r.plain && r.text.trim());
  const rows: TextRun[][] = [];
  for (const r of [...runs].sort((a, b) => b.y - a.y)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0].y - r.y) <= 0.3 * Math.min(row[0].size, r.size)) row.push(r);
    else rows.push([r]);
  }
  const lines: Omit<TextLine, 'id'>[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let current: Omit<TextLine, 'id'> | null = null;
    let last: TextRun | null = null;
    for (const r of row) {
      // The same text twice with a tiny shift is how some programs print bold.
      if (current && last && last.text === r.text && Math.abs(last.x - r.x) < 1) {
        current.runs.push(r);
        continue;
      }
      const gap: number = last ? r.x - last.endX : 0;
      if (current && gap <= 1.5 * r.size) {
        current.text += (gap > 0.15 * r.size ? ' ' : '') + r.text;
        current.endX = Math.max(current.endX, r.endX);
        current.runs.push(r);
      } else {
        current = { page: index, text: r.text, x: r.x, y: r.y, endX: r.endX, size: r.size, bold: r.bold, runs: [r] };
        lines.push(current);
      }
      last = r;
    }
  }
  return lines.map((l, i) => ({ ...l, id: `${index + 1}-${i + 1}`, text: clean(l.text) }));
}
