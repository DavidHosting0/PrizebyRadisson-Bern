/**
 * Minimal, dependency-free HTML reader for the snippets Puzzel returns
 * (ticket list cells, the `/activity` timeline, rendered email bodies).
 *
 * It is lenient rather than spec-complete: unknown closing tags are ignored,
 * mismatched ones close up to the nearest open element with that name.
 * Only the queries this module needs are provided.
 */

export type HtmlText = { type: 'text'; text: string; parent: HtmlElement | null };
export type HtmlElement = {
  type: 'element';
  tag: string;
  attrs: Record<string, string>;
  children: HtmlNode[];
  parent: HtmlElement | null;
};
export type HtmlNode = HtmlElement | HtmlText;

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);
const RAW_TEXT_TAGS = new Set(['script', 'style', 'textarea', 'title']);
export const SKIP_TEXT_TAGS = new Set(['script', 'style', 'head', 'title', 'template', 'noscript']);
export const BLOCK_TAGS = new Set([
  'address', 'article', 'aside', 'blockquote', 'body', 'center', 'dd', 'div', 'dl', 'dt', 'fieldset', 'figcaption',
  'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'html', 'li', 'main', 'nav', 'ol',
  'p', 'pre', 'section', 'table', 'tbody', 'tfoot', 'thead', 'tr', 'ul',
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '­',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß',
  aacute: 'á', agrave: 'à', acirc: 'â', eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë',
  iacute: 'í', igrave: 'ì', icirc: 'î', iuml: 'ï', oacute: 'ó', ograve: 'ò', ocirc: 'ô',
  uacute: 'ú', ugrave: 'ù', ucirc: 'û', ccedil: 'ç', Ccedil: 'Ç', ntilde: 'ñ', Eacute: 'É',
  euro: '€', pound: '£', copy: '©', reg: '®', trade: '™', deg: '°', middot: '·', bull: '•',
  ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’',
  ldquo: '“', rdquo: '”', sbquo: '‚', bdquo: '„', times: '×', zwnj: '‌', zwj: '‍',
};

export function decodeEntities(input: string): string {
  if (!input.includes('&')) return input;
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]*);/g, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return whole;
      try {
        return String.fromCodePoint(code);
      } catch {
        return whole;
      }
    }
    return NAMED_ENTITIES[body] ?? whole;
  });
}

export function parseHtml(html: string): HtmlElement {
  const root: HtmlElement = { type: 'element', tag: '#root', attrs: {}, children: [], parent: null };
  let current = root;
  let i = 0;
  const n = html.length;

  const pushText = (raw: string) => {
    if (raw) current.children.push({ type: 'text', text: decodeEntities(raw), parent: current });
  };
  const close = (tag: string) => {
    let el: HtmlElement | null = current;
    while (el && el.tag !== tag) el = el.parent;
    if (el && el.parent) current = el.parent;
  };

  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      pushText(html.slice(i));
      break;
    }
    if (lt > i) pushText(html.slice(i, lt));

    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end === -1 ? n : end + 3;
      continue;
    }
    const next = html[lt + 1];
    if (next === '!' || next === '?') {
      const end = html.indexOf('>', lt);
      i = end === -1 ? n : end + 1;
      continue;
    }
    if (next === '/') {
      const end = html.indexOf('>', lt);
      const name = html.slice(lt + 2, end === -1 ? n : end).trim().toLowerCase();
      i = end === -1 ? n : end + 1;
      if (name) close(name);
      continue;
    }

    const nameMatch = /^<([a-zA-Z][a-zA-Z0-9:-]*)/.exec(html.slice(lt, lt + 80));
    if (!nameMatch) {
      pushText('<');
      i = lt + 1;
      continue;
    }

    const tag = nameMatch[1].toLowerCase();
    const attrs: Record<string, string> = {};
    let selfClosing = false;
    let j = lt + nameMatch[0].length;
    while (j < n) {
      while (j < n && /\s/.test(html[j])) j++;
      if (j >= n) break;
      if (html[j] === '>') {
        j++;
        break;
      }
      if (html[j] === '/') {
        if (html[j + 1] === '>') {
          selfClosing = true;
          j += 2;
          break;
        }
        j++;
        continue;
      }
      const attrName = /^[^\s=>/]+/.exec(html.slice(j, j + 256));
      if (!attrName) {
        j++;
        continue;
      }
      const key = attrName[0].toLowerCase();
      j += attrName[0].length;
      while (j < n && /\s/.test(html[j])) j++;
      let value = '';
      if (html[j] === '=') {
        j++;
        while (j < n && /\s/.test(html[j])) j++;
        const quote = html[j];
        if (quote === '"' || quote === "'") {
          const end = html.indexOf(quote, j + 1);
          value = html.slice(j + 1, end === -1 ? n : end);
          j = end === -1 ? n : end + 1;
        } else {
          const unquoted = /^[^\s>]*/.exec(html.slice(j, j + 4096));
          value = unquoted ? unquoted[0] : '';
          j += value.length;
        }
      }
      if (!(key in attrs)) attrs[key] = decodeEntities(value);
    }
    i = j;

    const el: HtmlElement = { type: 'element', tag, attrs, children: [], parent: current };
    current.children.push(el);

    if (RAW_TEXT_TAGS.has(tag) && !selfClosing) {
      const rest = html.slice(i);
      const closing = new RegExp(`</${tag}\\s*>`, 'i').exec(rest);
      const raw = closing ? rest.slice(0, closing.index) : rest;
      if (raw) {
        const text = tag === 'title' || tag === 'textarea' ? decodeEntities(raw) : raw;
        el.children.push({ type: 'text', text, parent: el });
      }
      i = closing ? i + closing.index + closing[0].length : n;
      continue;
    }
    if (!VOID_TAGS.has(tag) && !selfClosing) current = el;
  }

  return root;
}

export function isElement(node: HtmlNode | null | undefined): node is HtmlElement {
  return !!node && node.type === 'element';
}

export function attr(el: HtmlElement | null | undefined, name: string): string | null {
  if (!el) return null;
  const v = el.attrs[name.toLowerCase()];
  return v === undefined ? null : v;
}

export function hasClass(el: HtmlElement, className: string): boolean {
  const cls = el.attrs.class;
  if (!cls) return false;
  return cls.split(/\s+/).includes(className);
}

/** Depth-first list of descendant elements (not including `root`) that match. */
export function findAll(root: HtmlElement, match: (el: HtmlElement) => boolean): HtmlElement[] {
  const out: HtmlElement[] = [];
  const stack: HtmlNode[] = [...root.children].reverse();
  while (stack.length) {
    const node = stack.pop()!;
    if (node.type !== 'element') continue;
    if (match(node)) out.push(node);
    for (let k = node.children.length - 1; k >= 0; k--) stack.push(node.children[k]);
  }
  return out;
}

export function findFirst(root: HtmlElement, match: (el: HtmlElement) => boolean): HtmlElement | null {
  const stack: HtmlNode[] = [...root.children].reverse();
  while (stack.length) {
    const node = stack.pop()!;
    if (node.type !== 'element') continue;
    if (match(node)) return node;
    for (let k = node.children.length - 1; k >= 0; k--) stack.push(node.children[k]);
  }
  return null;
}

export const byTag = (tag: string) => (el: HtmlElement) => el.tag === tag;
export const byClass = (className: string) => (el: HtmlElement) => hasClass(el, className);
export const byAttr = (name: string, value?: string) => (el: HtmlElement) =>
  value === undefined ? name in el.attrs : el.attrs[name] === value;

/** Raw concatenated text of a node, skipping script/style/head content. */
export function textContent(node: HtmlNode | null | undefined): string {
  if (!node) return '';
  if (node.type === 'text') return node.text;
  if (SKIP_TEXT_TAGS.has(node.tag)) return '';
  let out = '';
  for (const child of node.children) out += textContent(child);
  return out;
}

/** Text with whitespace collapsed to single spaces and trimmed. */
export function cleanText(node: HtmlNode | null | undefined): string {
  return textContent(node).replace(/[\s ]+/g, ' ').trim();
}

/** Plain text of an HTML fragment, collapsed to one line. */
export function htmlFragmentText(html: string): string {
  return cleanText(parseHtml(html));
}

/**
 * Readable multi-line text, roughly like a browser's `innerText`:
 * block elements and `<br>` start new lines, table cells are separated by
 * spaces, scripts and styles are dropped.
 */
export function htmlToText(input: string | HtmlElement): string {
  const root = typeof input === 'string' ? parseHtml(input) : input;
  const parts: string[] = [];
  const walk = (node: HtmlNode) => {
    if (node.type === 'text') {
      parts.push(node.text.replace(/[\t\n\r\f ]+/g, ' '));
      return;
    }
    if (SKIP_TEXT_TAGS.has(node.tag)) return;
    if (node.tag === 'br') {
      parts.push('\n');
      return;
    }
    const block = BLOCK_TAGS.has(node.tag);
    if (block) parts.push('\n');
    if (node.tag === 'td' || node.tag === 'th') parts.push(' ');
    for (const child of node.children) walk(child);
    if (block) parts.push('\n');
  };
  walk(root);
  return parts
    .join('')
    .replace(/ /g, ' ')
    .split('\n')
    .map((line) => line.replace(/ {2,}/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
