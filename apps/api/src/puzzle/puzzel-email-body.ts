/**
 * Turns an email into simple blocks the ticket page renders without any
 * HTML: paragraphs, headings, lists and real data tables. The quoted earlier
 * conversation and mail-system warnings ("external sender") are split off,
 * so the page can show what the sender actually wrote first.
 */
import {
  BLOCK_TAGS,
  SKIP_TEXT_TAGS,
  attr,
  cleanText,
  findFirst,
  hasClass,
  parseHtml,
  textContent,
  type HtmlElement,
  type HtmlNode,
} from './puzzel-html';

export type EmailBlock =
  | { kind: 'text'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'table'; rows: string[][] };

export type EmailBody = {
  /** What this email says. */
  blocks: EmailBlock[];
  /** The earlier conversation quoted below it. */
  quoted: EmailBlock[];
  /** Warnings the mail system put on top, e.g. "this mail came from outside". */
  notices: string[];
};

type Marker = { kind: 'quote' };
type Raw = EmailBlock | Marker;

const MAX_BLOCKS = 400;
const MAX_CELL_CHARS = 300;
const MAX_HEADING_CHARS = 80;

const BANNER =
  /originated from outside (?:of )?(?:the |your |our )?organi[sz]ation|from an external sender|external (?:sender|e-?mail)\b|externen? (?:Absender|E-Mail)|von außerhalb (?:der|Ihrer|unserer) Organisation|provient de l'extérieur/i;
const QUOTE_INTRO =
  /^(?:On|Am|Le|El|Il|Em|Op)\s[\s\S]{3,300}?(?:wrote|schrieb|a écrit|escribió|ha scritto|escreveu|schreef)\s*:\s*$/i;
const QUOTE_RULE =
  /^-{2,}\s*(?:Original Message|Ursprüngliche Nachricht|Message d'origine|Mensaje original|Messaggio originale|Mensagem original|Forwarded message|Weitergeleitete Nachricht)\s*-{2,}/i;
const HEADER_FROM = /^(?:From|Von|De|Da|Van|Od|Kimden|Від)\s*:/i;
const HEADER_NEXT =
  /^(?:Sent|Gesendet|Date|Datum|Envoyé|Enviado|Inviato|Verzonden|Wysłano|Gönderildi|Надіслано|To|An|À|Para|Aan|Do|Kime|Кому|Subject|Betreff|Objet|Asunto|Oggetto|Assunto)\s*:/im;

/** Blocks of an email; falls back to the plain text when there is no usable HTML. */
export function emailBody(html: string | null | undefined, text: string): EmailBody {
  let raw = html?.trim() ? htmlBlocks(html) : [];
  if (!raw.some((b) => b.kind !== 'quote')) raw = textBlocks(text);
  return split(raw);
}

function split(raw: Raw[]): EmailBody {
  const notices: string[] = [];
  // Mail-system banners sit at the very top.
  let start = 0;
  while (start < raw.length && start < 3) {
    const b = raw[start];
    if ((b.kind === 'text' || b.kind === 'heading') && BANNER.test(b.text)) {
      notices.push(b.text);
      raw = [...raw.slice(0, start), ...raw.slice(start + 1)];
      continue;
    }
    start++;
  }
  const cut = quoteStart(raw);
  const own = (cut > 0 ? raw.slice(0, cut) : raw).filter(isBlock);
  const quoted = cut > 0 ? raw.slice(cut).filter(isBlock) : [];
  return { blocks: own, quoted, notices };
}

const isBlock = (b: Raw): b is EmailBlock => b.kind !== 'quote';

/** Index where the quoted conversation begins, or -1. Never 0: a mail that is only a forward stays whole. */
function quoteStart(raw: Raw[]): number {
  for (let i = 1; i < raw.length; i++) {
    if (isQuoteStart(raw, i) && raw.slice(0, i).some(isBlock)) return i;
  }
  return -1;
}

function isQuoteStart(raw: Raw[], i: number): boolean {
  const b = raw[i];
  if (b.kind === 'quote') return true;
  if (b.kind !== 'text') return false;
  const firstLine = b.text.split('\n')[0].trim();
  if (QUOTE_INTRO.test(b.text.trim()) || QUOTE_INTRO.test(firstLine) || QUOTE_RULE.test(firstLine)) return true;
  if (!HEADER_FROM.test(firstLine)) return false;
  const rest = b.text.split('\n').slice(1).join('\n');
  const next = raw[i + 1];
  return HEADER_NEXT.test(rest) || (next?.kind === 'text' && HEADER_NEXT.test(next.text));
}

function isQuoteContainer(el: HtmlElement): boolean {
  const id = attr(el, 'id') ?? '';
  if (el.tag === 'blockquote' && (attr(el, 'type') ?? '').toLowerCase() === 'cite') return true;
  return (
    hasClass(el, 'gmail_quote') ||
    hasClass(el, 'gmail_quote_container') ||
    hasClass(el, 'moz-cite-prefix') ||
    hasClass(el, 'yahoo_quoted') ||
    id === 'divRplyFwdMsg' ||
    id === 'appendonsend' ||
    id.startsWith('mail-editor-reference-message-container')
  );
}

function isBoldStyle(el: HtmlElement): boolean {
  const style = attr(el, 'style') ?? '';
  return /font-weight\s*:\s*(?:bold|[6-9]00)/i.test(style);
}

/** Lines trimmed, spaces collapsed, split into paragraphs at empty lines. */
function paragraphs(buffer: string): string[] {
  const lines = buffer
    .replace(/ /g, ' ')
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim());
  const out: string[] = [];
  let current: string[] = [];
  for (const line of lines) {
    if (line) current.push(line);
    else if (current.length) {
      out.push(current.join('\n'));
      current = [];
    }
  }
  if (current.length) out.push(current.join('\n'));
  return out;
}

function htmlBlocks(html: string): Raw[] {
  const root = parseHtml(html);
  const out: Raw[] = [];
  let buffer = '';
  let boldChars = 0;
  let plainChars = 0;

  const flush = () => {
    const parts = paragraphs(buffer);
    const allBold = boldChars > 0 && plainChars === 0;
    for (const text of parts) {
      const heading =
        allBold && parts.length === 1 && text.length <= MAX_HEADING_CHARS && !text.includes('\n') && !/[.!?,;]$/.test(text);
      out.push(heading ? { kind: 'heading', text: text.replace(/:$/, '') } : { kind: 'text', text });
    }
    buffer = '';
    boldChars = 0;
    plainChars = 0;
  };

  const walk = (node: HtmlNode, bold: boolean) => {
    if (out.length > MAX_BLOCKS) return;
    if (node.type === 'text') {
      const t = node.text.replace(/[\t\n\r\f ]+/g, ' ');
      buffer += t;
      const n = t.replace(/\s/g, '').length;
      if (bold) boldChars += n;
      else plainChars += n;
      return;
    }
    const tag = node.tag;
    if (SKIP_TEXT_TAGS.has(tag) || tag === 'img') return;
    if (tag === 'br') {
      buffer += '\n';
      return;
    }
    if (isQuoteContainer(node)) {
      flush();
      out.push({ kind: 'quote' });
    }
    if (/^h[1-6]$/.test(tag)) {
      flush();
      const text = cleanText(node);
      if (text) out.push({ kind: 'heading', text: text.replace(/:$/, '') });
      return;
    }
    if (tag === 'ul' || tag === 'ol') {
      flush();
      const items = node.children
        .filter((c): c is HtmlElement => c.type === 'element' && c.tag === 'li')
        .map((li) => cleanText(li))
        .filter(Boolean);
      if (items.length) out.push({ kind: 'list', ordered: tag === 'ol', items });
      return;
    }
    if (tag === 'pre') {
      flush();
      for (const text of paragraphs(textContent(node).replace(/\r/g, ''))) out.push({ kind: 'text', text });
      return;
    }
    if (tag === 'table') {
      flush();
      const rows = dataTable(node);
      if (rows) {
        out.push({ kind: 'table', rows });
        return;
      }
    }
    const block = BLOCK_TAGS.has(tag) || tag === 'td' || tag === 'th';
    if (block) flush();
    const childBold = bold || tag === 'b' || tag === 'strong' || isBoldStyle(node);
    for (const child of node.children) walk(child, childBold);
    if (block) flush();
  };

  walk(root, false);
  flush();

  // A mail that is bold throughout has no headings, only bold text.
  const texts = out.filter((b) => b.kind === 'text' || b.kind === 'heading');
  const headings = texts.filter((b) => b.kind === 'heading');
  if (headings.length >= 3 && headings.length > texts.length * 0.6) {
    return out.map((b) => (b.kind === 'heading' ? { kind: 'text', text: b.text } : b));
  }
  return out;
}

/** A table with real rows and columns of short values; layout tables return null. */
function dataTable(table: HtmlElement): string[][] | null {
  if (findFirst(table, (el) => el.tag === 'table')) return null;
  const rows: string[][] = [];
  const collect = (el: HtmlElement) => {
    for (const child of el.children) {
      if (child.type !== 'element') continue;
      if (child.tag === 'tr') {
        rows.push(
          child.children
            .filter((c): c is HtmlElement => c.type === 'element' && (c.tag === 'td' || c.tag === 'th'))
            .map((cell) => cleanText(cell)),
        );
      } else if (child.tag === 'thead' || child.tag === 'tbody' || child.tag === 'tfoot') {
        collect(child);
      }
    }
  };
  collect(table);
  const filled = rows.filter((r) => r.filter(Boolean).length > 0);
  if (filled.length < 2) return null;
  if (filled.filter((r) => r.filter(Boolean).length >= 2).length < 2) return null;
  if (filled.some((r) => r.some((c) => c.length > MAX_CELL_CHARS))) return null;
  const width = Math.max(...filled.map((r) => r.length));
  const padded = filled.map((r) => [...r, ...Array<string>(width - r.length).fill('')]);
  const keep = Array.from({ length: width }, (_, col) => padded.some((r) => r[col])).map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
  return padded.map((r) => keep.map((i) => r[i]));
}

/** Plain-text mail: paragraphs at empty lines; "> " lines start the quoted part. */
function textBlocks(text: string): Raw[] {
  const out: Raw[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  const quoteAt = lines.findIndex((l) => /^\s*>/.test(l));
  const own = quoteAt >= 0 ? lines.slice(0, quoteAt) : lines;
  for (const p of paragraphs(own.join('\n'))) out.push({ kind: 'text', text: p });
  if (quoteAt >= 0) {
    out.push({ kind: 'quote' });
    const quoted = lines.slice(quoteAt).map((l) => l.replace(/^\s*>+ ?/, ''));
    for (const p of paragraphs(quoted.join('\n'))) out.push({ kind: 'text', text: p });
  }
  return out;
}
