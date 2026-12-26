import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  StandardFontEmbedder,
  decodePDFRawStream,
  type PDFContext,
  type PDFObject,
} from 'pdf-lib';
import { isString, parseContent, type Operand } from './pdf-tokens';

/** Turns the character codes of a PDF font into text and widths. */

export type Glyph = {
  /** U+FFFD where the font does not say which letter it is. */
  text: string;
  /** In thousandths of the font size. */
  width: number;
  /** A one-byte code 32: word spacing applies. */
  wordSpace: boolean;
};

export type FontReader = {
  name: string;
  bold: boolean;
  decode(bytes: Uint8Array): Glyph[];
  /**
   * The codes this font can write, by letter, with their widths. Only for the
   * built-in fonts every PDF program has (Helvetica and the like): a font
   * inside the file may lack the letters the file does not use.
   */
  letters: Map<string, { code: number; width: number }>;
};

const UNKNOWN = '\uFFFD';

// Glyph names of the Latin letters, in the order of their code points.
const ASCII_NAMES =
  'space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at';
const LATIN1_NAMES =
  'exclamdown cent sterling currency yen brokenbar section dieresis copyright ordfeminine guillemotleft logicalnot softhyphen registered macron degree plusminus twosuperior threesuperior acute mu paragraph periodcentered cedilla onesuperior ordmasculine guillemotright onequarter onehalf threequarters questiondown Agrave Aacute Acircumflex Atilde Adieresis Aring AE Ccedilla Egrave Eacute Ecircumflex Edieresis Igrave Iacute Icircumflex Idieresis Eth Ntilde Ograve Oacute Ocircumflex Otilde Odieresis multiply Oslash Ugrave Uacute Ucircumflex Udieresis Yacute Thorn germandbls agrave aacute acircumflex atilde adieresis aring ae ccedilla egrave eacute ecircumflex edieresis igrave iacute icircumflex idieresis eth ntilde ograve oacute ocircumflex otilde odieresis divide oslash ugrave uacute ucircumflex udieresis yacute thorn ydieresis';
const OTHER_NAMES: Record<string, string> = {
  bracketleft: '[', backslash: '\\', bracketright: ']', asciicircum: '^', underscore: '_', grave: '`', braceleft: '{', bar: '|', braceright: '}', asciitilde: '~',
  OE: 'Œ', oe: 'œ', Scaron: 'Š', scaron: 'š', Zcaron: 'Ž', zcaron: 'ž', Ydieresis: 'Ÿ', florin: 'ƒ', circumflex: 'ˆ', tilde: '˜',
  endash: '–', emdash: '—', quoteleft: '‘', quoteright: '’', quotesinglbase: '‚', quotedblleft: '“', quotedblright: '”', quotedblbase: '„',
  dagger: '†', daggerdbl: '‡', bullet: '•', ellipsis: '…', perthousand: '‰', guilsinglleft: '‹', guilsinglright: '›', Euro: '€', trademark: '™',
  fi: 'fi', fl: 'fl', ff: 'ff', ffi: 'ffi', ffl: 'ffl', nbspace: ' ', nonbreakingspace: ' ', minus: '−', dotlessi: 'ı',
  Lslash: 'Ł', lslash: 'ł', Aogonek: 'Ą', aogonek: 'ą', Eogonek: 'Ę', eogonek: 'ę', Cacute: 'Ć', cacute: 'ć', Nacute: 'Ń', nacute: 'ń', Sacute: 'Ś', sacute: 'ś',
  Zacute: 'Ź', zacute: 'ź', Zdotaccent: 'Ż', zdotaccent: 'ż', Ccaron: 'Č', ccaron: 'č', Ecaron: 'Ě', ecaron: 'ě', Rcaron: 'Ř', rcaron: 'ř', Gbreve: 'Ğ', gbreve: 'ğ',
  Idotaccent: 'İ', Scedilla: 'Ş', scedilla: 'ş', Ohungarumlaut: 'Ő', ohungarumlaut: 'ő', Uhungarumlaut: 'Ű', uhungarumlaut: 'ű',
};
const GLYPHS = new Map<string, string>([
  ...ASCII_NAMES.split(' ').map((n, i): [string, string] => [n, String.fromCharCode(0x20 + i)]),
  ...LATIN1_NAMES.split(' ').map((n, i): [string, string] => [n, String.fromCharCode(0xa1 + i)]),
  ...Object.entries(OTHER_NAMES),
]);

function glyphText(name: string): string | null {
  if (/^[A-Za-z]$/.test(name)) return name;
  const known = GLYPHS.get(name);
  if (known) return known;
  const uni = /^uni([0-9A-F]{4})$/i.exec(name) ?? /^u([0-9A-F]{4,6})$/i.exec(name);
  return uni ? String.fromCodePoint(parseInt(uni[1], 16)) : null;
}

const decodeByte = (label: string) => {
  const decoder = new TextDecoder(label);
  return (code: number) => decoder.decode(Uint8Array.of(code));
};
const winAnsi = decodeByte('windows-1252');
const macRoman = decodeByte('macintosh');

const nameOf = (o: PDFObject | undefined): string | null => (o instanceof PDFName ? o.decodeText() : null);
const numberOf = (o: PDFObject | undefined): number | null => (o instanceof PDFNumber ? o.asNumber() : null);

function lookup(context: PDFContext, o: PDFObject | undefined): PDFObject | undefined {
  return o instanceof PDFRef ? context.lookup(o) : o;
}
const get = (context: PDFContext, dict: PDFDict | undefined, key: string) => lookup(context, dict?.get(PDFName.of(key)));

export function streamBytes(stream: PDFObject | undefined): Uint8Array | null {
  return stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : null;
}

type CMap = { map: Map<number, string>; codeBytes: number };

const beNumber = (b: Uint8Array) => b.reduce((n, x) => n * 256 + x, 0);
const beText = (b: Uint8Array) => Buffer.from(b.length % 2 ? [0, ...b] : b).swap16().toString('utf16le');

/** The font's own table from codes to text (/ToUnicode). */
function parseToUnicode(bytes: Uint8Array): CMap {
  const map = new Map<number, string>();
  let codeBytes = 1;
  for (const { op, args } of parseContent(bytes)) {
    if (op === 'endcodespacerange' && isString(args[0])) codeBytes = args[0].bytes.length;
    if (op === 'endbfchar') {
      for (let i = 0; i + 1 < args.length; i += 2) {
        const [from, to] = [args[i], args[i + 1]];
        if (isString(from) && isString(to)) map.set(beNumber(from.bytes), beText(to.bytes));
      }
    }
    if (op === 'endbfrange') {
      for (let i = 0; i + 2 < args.length; i += 3) {
        const [from, to, value]: (Operand | undefined)[] = [args[i], args[i + 1], args[i + 2]];
        if (!isString(from) || !isString(to)) continue;
        const first = beNumber(from.bytes);
        const last = Math.min(beNumber(to.bytes), first + 0xffff);
        for (let code = first; code <= last; code++) {
          if (Array.isArray(value)) {
            const v = value[code - first];
            if (isString(v)) map.set(code, beText(v.bytes));
          } else if (isString(value)) {
            const target = Uint8Array.from(value.bytes);
            let carry = code - first;
            for (let k = target.length - 1; k >= 0 && carry; k--) {
              carry += target[k];
              target[k] = carry & 0xff;
              carry >>= 8;
            }
            map.set(code, beText(target));
          }
        }
      }
    }
  }
  return { map, codeBytes };
}

/** Widths of a font for two-byte codes: [ first [w w w] first last w ... ]. */
function cidWidths(context: PDFContext, w: PDFObject | undefined): Map<number, number> {
  const out = new Map<number, number>();
  if (!(w instanceof PDFArray)) return out;
  for (let i = 0; i < w.size(); ) {
    const first = numberOf(lookup(context, w.get(i))) ?? 0;
    const second = lookup(context, w.get(i + 1));
    if (second instanceof PDFArray) {
      for (let k = 0; k < second.size(); k++) out.set(first + k, numberOf(lookup(context, second.get(k))) ?? 0);
      i += 2;
    } else {
      const last = Math.min(numberOf(second) ?? first, first + 0xffff);
      const width = numberOf(lookup(context, w.get(i + 2))) ?? 0;
      for (let cid = first; cid <= last; cid++) out.set(cid, width);
      i += 3;
    }
  }
  return out;
}

const STANDARD: [RegExp, string][] = [
  [/courier/i, 'Courier'],
  [/times|serif(?!.*sans)/i, 'Times-Roman'],
  [/./, 'Helvetica'],
];
const STANDARD_BOLD: Record<string, string> = { Courier: 'Courier-Bold', 'Times-Roman': 'Times-Bold', Helvetica: 'Helvetica-Bold' };

/** The 14 built-in fonts carry no widths of their own. */
function standardWidth(baseFont: string, bold: boolean): (text: string) => number {
  const family = STANDARD.find(([re]) => re.test(baseFont))![1];
  const embedder = StandardFontEmbedder.for((bold ? STANDARD_BOLD[family] : family) as Parameters<typeof StandardFontEmbedder.for>[0]);
  return (text) => {
    try {
      return embedder.widthOfTextAtSize(text, 1000);
    } catch {
      return 500;
    }
  };
}

export function readFont(context: PDFContext, font: PDFDict): FontReader {
  const name = (nameOf(get(context, font, 'BaseFont')) ?? nameOf(get(context, font, 'Name')) ?? '').replace(/^[A-Z]{6}\+/, '');
  const unicodeStream = streamBytes(get(context, font, 'ToUnicode'));
  const unicode = unicodeStream ? parseToUnicode(unicodeStream) : null;

  if (nameOf(get(context, font, 'Subtype')) === 'Type0') {
    const descendants = get(context, font, 'DescendantFonts');
    const cidFont = descendants instanceof PDFArray ? lookup(context, descendants.get(0)) : undefined;
    const dict = cidFont instanceof PDFDict ? cidFont : undefined;
    const widths = cidWidths(context, get(context, dict, 'W'));
    const defaultWidth = numberOf(get(context, dict, 'DW')) ?? 1000;
    return {
      name,
      bold: isBold(context, name, dict),
      letters: new Map(),
      decode(bytes) {
        const out: Glyph[] = [];
        for (let i = 0; i + 1 < bytes.length; i += 2) {
          const code = bytes[i] * 256 + bytes[i + 1];
          out.push({ text: unicode?.map.get(code) ?? UNKNOWN, width: widths.get(code) ?? defaultWidth, wordSpace: false });
        }
        return out;
      },
    };
  }

  const bold = isBold(context, name, font);
  const encoding = get(context, font, 'Encoding');
  const base = encoding instanceof PDFDict ? nameOf(get(context, encoding, 'BaseEncoding')) : nameOf(encoding);
  const fromBase = base === 'MacRomanEncoding' ? macRoman : winAnsi;
  const differences = new Map<number, string>();
  const diff = encoding instanceof PDFDict ? get(context, encoding, 'Differences') : undefined;
  if (diff instanceof PDFArray) {
    let code = 0;
    for (let i = 0; i < diff.size(); i++) {
      const item = lookup(context, diff.get(i));
      const n = numberOf(item);
      if (n !== null) code = n;
      else differences.set(code++, glyphText(nameOf(item) ?? '') ?? UNKNOWN);
    }
  }
  const widthArray = get(context, font, 'Widths');
  const firstChar = numberOf(get(context, font, 'FirstChar')) ?? 0;
  const missing = numberOf(get(context, get(context, font, 'FontDescriptor') as PDFDict | undefined, 'MissingWidth')) ?? 0;
  const standard = widthArray instanceof PDFArray ? null : standardWidth(name, bold);
  // Type 3 fonts measure in their own units.
  const matrix = get(context, font, 'FontMatrix');
  const unit = matrix instanceof PDFArray ? (numberOf(lookup(context, matrix.get(0))) ?? 0.001) * 1000 : 1;

  const glyph = (code: number): Glyph => {
    const text = unicode?.map.get(code) ?? differences.get(code) ?? fromBase(code);
    const width = standard
      ? standard(text)
      : (numberOf(lookup(context, (widthArray as PDFArray).size() > code - firstChar && code >= firstChar ? (widthArray as PDFArray).get(code - firstChar) : undefined)) ?? missing) * unit;
    return { text, width, wordSpace: code === 32 };
  };
  const descriptor = get(context, font, 'FontDescriptor');
  const inFile = descriptor instanceof PDFDict && ['FontFile', 'FontFile2', 'FontFile3'].some((k) => descriptor.has(PDFName.of(k)));
  const letters: FontReader['letters'] = new Map();
  if (!inFile && nameOf(get(context, font, 'Subtype')) !== 'Type3') {
    // Codes 127 to 160 are control characters in EMMA's own code page; their widths are placeholders.
    for (let code = 32; code < 256; code++) {
      const { text, width } = glyph(code);
      if ((code < 127 || code > 160) && width > 0 && text !== UNKNOWN && !letters.has(text)) letters.set(text, { code, width });
    }
  }
  return { name, bold, letters, decode: (bytes) => Array.from(bytes, glyph) };
}

function isBold(context: PDFContext, name: string, font: PDFDict | undefined): boolean {
  if (/bold|black|heavy|semibold|[-,]bd/i.test(name)) return true;
  const descriptor = get(context, font, 'FontDescriptor');
  if (!(descriptor instanceof PDFDict)) return false;
  return (numberOf(get(context, descriptor, 'FontWeight')) ?? 400) >= 600 || ((numberOf(get(context, descriptor, 'Flags')) ?? 0) & 0x40000) !== 0;
}
