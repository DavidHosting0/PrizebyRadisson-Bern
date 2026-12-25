import type { ContentOp } from './pdf-tokens';
import type { ContentStream, PageText, TextLine, TextRun } from './pdf-text';
import type { FontReader } from './pdf-fonts';
import { originOf, splitAddress, type EmmaForm } from './emma-form';

/**
 * Writes another address into EMMA's form the way EMMA does it: the same
 * fonts, size, letter widths and line distance, in the same instructions of
 * the page, with umlauts from the second font EMMA keeps for them.
 */

/** Replace this part of a stream. */
export type Edit = { page: number; stream: ContentStream; start: number; end: number; text: string };
/** A piece of text at its place on the page. */
export type Piece = { page: number; text: string; x: number; y: number; size: number; bold: boolean; color: [number, number, number] };

export type FormChange = {
  edits: Edit[];
  /** The new lines, to check the result. */
  lines: Piece[];
  /** Letters none of EMMA's fonts has, e.g. "Ł": to be drawn from another font. */
  foreign: Piece[];
  /** How far text that stays was moved up (+) or down (-). */
  moved: Map<TextRun, number>;
};

/** EMMA cannot print typographic quotes and dashes; it has the plain ones. */
export const plainSigns = (s: string) =>
  s
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/…/g, '...')
    .replace(/\u00a0/g, ' ');

const BASE: Record<string, string> = { ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ħ: 'h', Ħ: 'H', ı: 'i', ĸ: 'k', ŧ: 't', Ŧ: 'T', ŋ: 'n', Ŋ: 'N', œ: 'ae', Œ: 'AE' };
const n2 = (n: number) => n.toFixed(2);
const hex = (codes: number[]) => codes.map((c) => c.toString(16).toUpperCase().padStart(2, '0')).join('');
/** EMMA cuts long text into pieces of this many letters. */
const CHUNK = 50;

/** Text in the font of an existing line. The font in use afterwards is the same as before. */
function compose(text: string, like: TextRun, fonts: PageText['fonts'], otherWidth: (letter: string) => number) {
  const own = fonts.get(like.fontKey)!;
  const same = [...fonts].filter(([key, f]) => key === like.fontKey || (f.name === own.name && f.bold === own.bold)).sort(([a]) => (a === like.fontKey ? -1 : 1));
  const find = (letter: string) => {
    for (const [key, f] of same) {
      const hit = f.letters.get(letter);
      if (hit) return { key, ...hit };
    }
    return null;
  };
  const widthLike = (letter: string) => {
    const base = [...(BASE[letter] ?? letter.normalize('NFD').charAt(0))].map((b) => find(b));
    return base.every(Boolean) && base[0] && (BASE[letter] || letter.normalize('NFD').length > 1) ? base.reduce((sum, b) => sum + b!.width, 0) : otherWidth(letter) * 1000;
  };

  const out: string[] = [];
  const foreign: { letter: string; dx: number }[] = [];
  let key = like.fontKey;
  let codes: number[] = [];
  let dx = 0;
  const flush = () => {
    for (let i = 0; i < codes.length; i += CHUNK) out.push(`<${hex(codes.slice(i, i + CHUNK))}>Tj`);
    codes = [];
  };
  for (const letter of text) {
    const hit = find(letter);
    if (!hit) {
      flush();
      const width = widthLike(letter);
      foreign.push({ letter, dx });
      out.push(`[${(-width).toFixed(0)}] TJ`);
      dx += (width / 1000) * like.size;
      continue;
    }
    if (hit.key !== key) {
      flush();
      key = hit.key;
      out.push(`/${key} ${n2(like.size)} Tf`);
    }
    codes.push(hit.code);
    dx += (hit.width / 1000) * like.size;
  }
  flush();
  if (key !== like.fontKey) out.push(`/${like.fontKey} ${n2(like.size)} Tf`);
  return { ops: out.join(' '), width: dx, foreign };
}

export type FormProblem = { tooLong: string } | { tooMany: true };

/** Null when this page is not built the way EMMA does it. */
export function writeInForm(
  form: EmmaForm,
  page: PageText,
  others: TextLine[],
  wanted: string[],
  right: number,
  otherWidth: (letter: string, bold: boolean) => number,
): FormChange | FormProblem | null {
  const { address, below, heading, pitch } = form;
  const runs = [...address, ...below].flatMap((l) => l.runs);
  if (runs.some((r) => !r.place || r.stream.form)) return null;
  if (address.some((l) => !hasLetters(page.fonts.get(l.runs[0].fontKey)))) return null;

  const first = address[0];
  const [x] = originOf(first);
  // Line 0 is right below the heading. Where EMMA leaves the lines of missing numbers empty, the name keeps its line.
  const lead = Math.max(0, Math.round((heading.y - first.y) / pitch) - 1);
  const rowOf = (l: TextLine) => lead + Math.round((first.y - l.y) / pitch);
  const yOf = (row: number) => first.y + (lead - row) * pitch;
  const { numbers, rest } = splitAddress(wanted);
  const oldNumbers = splitAddress(address.map((l) => l.text)).numbers.length;
  const oldName = address[oldNumbers] ? rowOf(address[oldNumbers]) : oldNumbers;
  const nameRow = oldName > oldNumbers ? Math.max(oldName, numbers.length) : numbers.length;
  // EMMA starts the lines with the numbers with a space.
  const rows = [...numbers.map((t, i) => ({ text: ` ${t}`, y: yOf(i) })), ...rest.map((t, i) => ({ text: t, y: yOf(nameRow + i) }))];
  const up = rows.at(-1)!.y - yOf(rowOf(address.at(-1)!));

  if (up < 0) {
    const lowest = below.at(-1)!;
    const next = [...others.filter((l) => l.y < lowest.y - 1).map((l) => l.y + l.size), ...page.rules.filter((r) => r.y < lowest.y - 1).map((r) => r.y + 1)];
    if (lowest.y + up < Math.max(0, ...next) + 0.5 * lowest.size) return { tooMany: true };
  }

  const change: FormChange = { edits: [], lines: [], foreign: [], moved: new Map() };
  const edit = (r: TextRun, op: ContentOp, text: string) => change.edits.push({ page: r.page, stream: r.stream, start: op.start, end: op.end, text });

  const written = rows.map((row, i) => {
    const like = (address[i] ?? address.at(-1)!).runs[0];
    const c = compose(row.text, like, page.fonts, (letter) => otherWidth(letter, like.bold));
    const indent = row.text.startsWith(' ') ? compose(' ', like, page.fonts, () => 0).width : 0;
    change.lines.push({ page: like.page, text: row.text.trim(), x: x + indent, y: row.y, size: like.size, bold: like.bold, color: like.color });
    change.foreign.push(...c.foreign.map((f) => ({ page: like.page, text: f.letter, x: x + f.dx, y: row.y, size: like.size, bold: like.bold, color: like.color })));
    return { ...row, ...c };
  });
  const wide = written.find((w) => x + w.width > right);
  if (wide) return { tooLong: wide.text.trim() };

  address.forEach((line, i) => {
    const row = written[i];
    const [start, ...tail] = line.runs;
    // More lines than before: the last one brings the others with it, each as a text of its own.
    const extra = i === address.length - 1 ? written.slice(address.length).map((w) => `ET 0 g BT ${n2(x)} ${n2(w.y)} Td 0 Tw ${w.ops}`) : [];
    if (row) edit(start, start.place!, `${n2(x)} ${n2(row.y)} Td`);
    edit(start, start.op, [row?.ops ?? '', ...extra].join(' ').trim());
    for (const r of tail) edit(r, r.op, '');
    for (const r of line.runs) for (const m of r.marks) edit(r, m, '/Span BMC');
  });
  if (up) {
    const done = new Set<ContentOp>();
    for (const r of below.flatMap((l) => l.runs)) {
      change.moved.set(r, up);
      if (done.has(r.place!)) continue;
      done.add(r.place!);
      const [px, py] = r.place!.args as number[];
      edit(r, r.place!, `${n2(px)} ${n2(py + up)} Td`);
    }
  }
  return change;
}

const hasLetters = (font: FontReader | undefined) => !!font && font.letters.size > 60;
