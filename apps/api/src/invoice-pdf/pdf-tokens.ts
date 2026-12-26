/**
 * Reads the drawing instructions ("content stream") of a PDF page. Every
 * instruction keeps its place in the stream, so single ones can be replaced
 * while everything else stays byte for byte as it was. Pure functions.
 */

export type PdfString = { kind: 'string'; bytes: Uint8Array };
export type PdfNameToken = { kind: 'name'; name: string };
export type PdfDictToken = { kind: 'dict'; entries: Map<string, Operand> };
export type Operand = number | PdfString | PdfNameToken | PdfDictToken | Operand[] | null;

export type ContentOp = {
  op: string;
  args: Operand[];
  /** Byte range in the stream, operands included. */
  start: number;
  end: number;
};

const WS = new Set([0, 9, 10, 12, 13, 32]);
const DELIM = new Set([...'()<>[]{}/%'].map((c) => c.charCodeAt(0)));
const isRegular = (b: number | undefined) => b !== undefined && !WS.has(b) && !DELIM.has(b);
const hexValue = (b: number): number => (b >= 48 && b <= 57 ? b - 48 : b >= 65 && b <= 70 ? b - 55 : b >= 97 && b <= 102 ? b - 87 : -1);

export const isString = (v: Operand | undefined): v is PdfString => !!v && typeof v === 'object' && !Array.isArray(v) && v.kind === 'string';
export const isName = (v: Operand | undefined): v is PdfNameToken => !!v && typeof v === 'object' && !Array.isArray(v) && v.kind === 'name';
export const isDict = (v: Operand | undefined): v is PdfDictToken => !!v && typeof v === 'object' && !Array.isArray(v) && v.kind === 'dict';

export function parseContent(bytes: Uint8Array): ContentOp[] {
  const ops: ContentOp[] = [];
  let pos = 0;

  const skipSpace = () => {
    for (;;) {
      while (pos < bytes.length && WS.has(bytes[pos])) pos++;
      if (bytes[pos] !== 0x25) return; // a comment runs to the end of the line
      while (pos < bytes.length && bytes[pos] !== 10 && bytes[pos] !== 13) pos++;
    }
  };

  const literalString = (): PdfString => {
    const out: number[] = [];
    let depth = 1;
    pos++;
    while (pos < bytes.length) {
      const b = bytes[pos++];
      if (b === 0x5c) {
        const n = bytes[pos++];
        if (n === undefined) break;
        if (n >= 48 && n <= 55) {
          let v = n - 48;
          for (let i = 0; i < 2 && bytes[pos] >= 48 && bytes[pos] <= 55; i++) v = v * 8 + (bytes[pos++] - 48);
          out.push(v & 0xff);
        } else if (n === 13) {
          if (bytes[pos] === 10) pos++;
        } else if (n !== 10) {
          out.push({ 0x6e: 10, 0x72: 13, 0x74: 9, 0x62: 8, 0x66: 12 }[n] ?? n);
        }
        continue;
      }
      if (b === 0x28) depth++;
      if (b === 0x29 && --depth === 0) break;
      out.push(b);
    }
    return { kind: 'string', bytes: Uint8Array.from(out) };
  };

  const hexString = (): PdfString => {
    const digits: number[] = [];
    pos++;
    while (pos < bytes.length && bytes[pos] !== 0x3e) {
      const v = hexValue(bytes[pos++]);
      if (v >= 0) digits.push(v);
    }
    pos++;
    if (digits.length % 2) digits.push(0);
    const out = new Uint8Array(digits.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = digits[2 * i] * 16 + digits[2 * i + 1];
    return { kind: 'string', bytes: out };
  };

  const word = (): string => {
    const from = pos;
    while (isRegular(bytes[pos])) pos++;
    return String.fromCharCode(...bytes.subarray(from, pos));
  };

  /** One operand, or the name of an operator as { op }. */
  const next = (): { value: Operand } | { op: string } | null => {
    skipSpace();
    if (pos >= bytes.length) return null;
    const b = bytes[pos];
    if (b === 0x28) return { value: literalString() };
    if (b === 0x2f) {
      pos++;
      return { value: { kind: 'name', name: word().replace(/#([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16))) } };
    }
    if (b === 0x3c && bytes[pos + 1] !== 0x3c) return { value: hexString() };
    if (b === 0x3c) {
      pos += 2;
      const items = list(() => bytes[pos] === 0x3e && bytes[pos + 1] === 0x3e, 2);
      const entries = new Map<string, Operand>();
      for (let i = 0; i + 1 < items.length; i += 2) {
        const key = items[i];
        if (isName(key)) entries.set(key.name, items[i + 1]);
      }
      return { value: { kind: 'dict', entries } };
    }
    if (b === 0x5b) {
      pos++;
      return { value: list(() => bytes[pos] === 0x5d, 1) };
    }
    if (!isRegular(b)) {
      pos++; // a stray bracket in a broken stream
      return next();
    }
    const w = word();
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) return { value: Number(w) };
    // Some producers write "--5" or "1.2-3"; readers take what is a number.
    if (/^[+\-.\d]+$/.test(w)) return { value: Number.parseFloat(w.replace(/^-+/, '-')) || 0 };
    if (w === 'true' || w === 'false' || w === 'null') return { value: null };
    return { op: w };
  };

  const list = (atEnd: () => boolean, closeLength: number): Operand[] => {
    const items: Operand[] = [];
    for (;;) {
      skipSpace();
      if (pos >= bytes.length) return items;
      if (atEnd()) {
        pos += closeLength;
        return items;
      }
      const item = next();
      if (!item) return items;
      items.push('value' in item ? item.value : null);
    }
  };

  /** Inline image: its data is not text and must not be read as instructions. */
  const skipInlineImage = () => {
    for (; pos < bytes.length; pos++) {
      if (bytes[pos] !== 0x49 || bytes[pos + 1] !== 0x44 || isRegular(bytes[pos - 1]) || isRegular(bytes[pos + 2])) continue;
      pos += 3;
      break;
    }
    for (; pos < bytes.length; pos++) {
      if (bytes[pos] === 0x45 && bytes[pos + 1] === 0x49 && WS.has(bytes[pos - 1]) && !isRegular(bytes[pos + 2])) {
        pos += 2;
        return;
      }
    }
  };

  let args: Operand[] = [];
  let start = -1;
  for (;;) {
    skipSpace();
    const from = pos;
    const item = next();
    if (!item) return ops;
    if (start < 0) start = from;
    if ('value' in item) {
      args.push(item.value);
      continue;
    }
    if (item.op === 'BI') skipInlineImage();
    ops.push({ op: item.op, args, start, end: pos });
    args = [];
    start = -1;
  }
}

/** The stream with some byte ranges replaced; ranges must not overlap. */
export function replaceRanges(bytes: Uint8Array, ranges: { start: number; end: number; text: string }[]): Uint8Array {
  const parts: Uint8Array[] = [];
  let at = 0;
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    parts.push(bytes.subarray(at, r.start), Buffer.from(` ${r.text} `, 'latin1'));
    at = r.end;
  }
  parts.push(bytes.subarray(at));
  return new Uint8Array(Buffer.concat(parts));
}
