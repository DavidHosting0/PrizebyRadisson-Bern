#!/usr/bin/env node
// Builds the PrizeBern guides: Markdown in docs/guides/content -> PDF in docs/guides/pdf.
// English versions: Markdown in docs/guides/content-en -> PDF in docs/guides/pdf/en.
//
//   node docs/guides/tools/build.mjs            build everything, German and English
//   node docs/guides/tools/build.mjs REZ-02     only guides whose code or file name contains "REZ-02"
//   node docs/guides/tools/build.mjs --lang=en  only one language (de or en)
//   node docs/guides/tools/build.mjs --html     also keep the intermediate HTML (docs/guides/.html)
//
// Besides the PDFs it writes docs/guides/pdf/index.json (metadata + plain text of every
// guide) for the later search and the AI assistant, and "00 Übersicht aller Anleitungen.pdf".
// The English build writes the same two files into docs/guides/pdf/en.

import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import { chromium } from 'playwright';
import { TOPICS, topicIn, topicPalette } from './topics.mjs';
import { loadIcons } from './icons.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(ROOT, '..', '..');
const OUT = path.join(ROOT, 'pdf');
const HTML_OUT = path.join(ROOT, '.html');
const CSS_FILES = [path.join(ROOT, 'template', 'guide.css'), path.join(ROOT, 'template', 'screens.css')];
const FONT_DIR = path.join(ROOT, 'template', 'fonts');
const LOGO = pathToFileURL(path.join(ROOT, 'template', 'logo-prize.png')).href;
// The sign from the logo, the same file the website shows in the header of housekeeping, technicians and kitchen.
const SIGN = pathToFileURL(path.join(REPO, 'apps', 'web', 'public', 'prize-sign.png')).href;

// Guide codes (GST-04) mean nothing to staff: in the text they become the guide's title.
// Filled in main() per language from KATALOG.md and the guides themselves.
const GUIDE_TITLES = { de: new Map(), en: new Map() };

const HOTEL = 'Prize by Radisson, Bern';
const APP_HOST = 'prizebern.com';

// Everything the build writes itself, per language. German is the main language; an
// English guide is a translation of the German guide with the same code.
const LANGS = {
  de: {
    content: path.join(ROOT, 'content'),
    out: OUT,
    htmlLang: 'de-CH',
    months: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    date: (d, month, y) => `${d}. ${month} ${y}`,
    quote: (s) => `„${s}“`,
    see: /(siehe\s+)?\b([A-Z]{3}-\d{2})\b/g,
    seeGuide: (see, title) => `${see ? `${see}Anleitung ` : ''}${title}`,
    // Audience words on the cover: "Für die Rezeption und das Housekeeping".
    audience: { Rezeption: 'die Rezeption', Reinigung: 'die Reinigung', Küche: 'die Küche', Technik: 'die Technik', Housekeeping: 'das Housekeeping', Admin: 'Admins', Supervisor: 'Supervisor' },
    and: 'und',
    for: 'Für',
    asOf: 'Stand',
    contents: 'Inhalt',
    internal: 'Interne Anleitung',
    where: 'Wo du es findest',
    seeAlso: 'Siehe auch',
    about: 'Worum es geht',
    figure: 'Abbildung',
    otherLanguage: '',
    catalog: {
      file: '00 Übersicht aller Anleitungen.pdf',
      title: 'Übersicht aller Anleitungen',
      directory: 'Verzeichnis',
      lead: (n) => `${n} Anleitungen für die PrizeBern-Website, Puzzel und die Inventur-Software. Die drei Buchstaben vor der Nummer und die Farbe zeigen das Thema.`,
      count: (n) => `${n} ${n === 1 ? 'Anleitung' : 'Anleitungen'}`,
      cols: ['Nr.', 'Titel', 'Für', 'Seiten'],
      done: (n) => `Übersicht + index.json (${n} Anleitungen)`,
    },
  },
  en: {
    content: path.join(ROOT, 'content-en'),
    out: path.join(OUT, 'en'),
    htmlLang: 'en',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    date: (d, month, y) => `${d} ${month} ${y}`,
    quote: (s) => `“${s}”`,
    see: /(see\s+)?\b([A-Z]{3}-\d{2})\b/g,
    seeGuide: (see, title) => `${see ? `${see}the guide ` : ''}${title}`,
    // Lower case in the middle of the sentence: "For room attendants and housekeeping".
    audience: {
      'Room attendants': 'room attendants',
      Housekeeping: 'housekeeping',
      'Housekeeping supervisors': 'housekeeping supervisors',
      Reception: 'reception',
      Maintenance: 'maintenance',
      Kitchen: 'the kitchen',
      'All staff': 'all staff',
    },
    and: 'and',
    for: 'For',
    asOf: 'Updated',
    contents: 'Contents',
    internal: 'Internal guide',
    where: 'Where to find it',
    seeAlso: 'See also',
    about: 'What this is about',
    figure: 'Figure',
    // Shown after the title of a guide that exists only in German.
    otherLanguage: ' (in German)',
    catalog: {
      file: '00 Overview of all guides.pdf',
      title: 'Overview of all guides',
      directory: 'Directory',
      lead: (n) => `${n} guides in English for the PrizeBern website. The three letters before the number and the colour show the topic. All other guides are available in German.`,
      count: (n) => `${n} ${n === 1 ? 'guide' : 'guides'}`,
      cols: ['No.', 'Title', 'For', 'Pages'],
      done: (n) => `Overview + index.json (${n} English guides)`,
    },
  },
};

const SWATCHES = {
  rot: '#dc2626',
  orange: '#f97316',
  gelb: '#fbbf24',
  grün: '#059669',
  gruen: '#059669',
  blau: '#3b6fa0',
  türkis: '#0d9488',
  lila: '#7c3aed',
  pink: '#db2777',
  grau: '#94a3b8',
  schwarz: '#0f172a',
  weiss: '#ffffff',
  braun: '#92400e',
  // English names for the English guides.
  red: '#dc2626',
  yellow: '#fbbf24',
  green: '#059669',
  blue: '#3b6fa0',
  teal: '#0d9488',
  purple: '#7c3aed',
  grey: '#94a3b8',
  gray: '#94a3b8',
  black: '#0f172a',
  white: '#ffffff',
  brown: '#92400e',
};
const SWATCH_NAMES = Object.keys(SWATCHES).join('|');
const SWATCH_RE = new RegExp(`\\{(${SWATCH_NAMES})\\}\\s?`, 'g');

const CALLOUTS = {
  wichtig: 'wichtig',
  achtung: 'wichtig',
  vorsicht: 'wichtig',
  tipp: 'tipp',
  merke: 'tipp',
  hinweis: 'hinweis',
  info: 'hinweis',
  beispiel: 'beispiel',
  ergebnis: 'ergebnis',
  resultat: 'ergebnis',
  // English labels
  important: 'wichtig',
  caution: 'wichtig',
  warning: 'wichtig',
  tip: 'tipp',
  note: 'hinweis',
  example: 'beispiel',
  result: 'ergebnis',
};

// "## In Kürze" and "## Bevor du startest" before the first chapter go into the overview.
const SPECIAL_SECTIONS = {
  'in kürze': 'kurz',
  'kurz gesagt': 'kurz',
  'bevor du startest': 'bevor',
  'bevor du beginnst': 'bevor',
  'voraussetzungen': 'bevor',
  'das brauchst du': 'bevor',
  'wer macht was': 'rollen',
  'wer was macht': 'rollen',
  // English headings
  'in short': 'kurz',
  'at a glance': 'kurz',
  'before you start': 'bevor',
  'what you need': 'bevor',
  'who does what': 'rollen',
};
const FAQ_RE = /^(häufige fragen|frequently asked questions|common questions)/i;

const DEVICE_WIDTH = { desktop: 1040, tablet: 900, phone: 390, panel: 400, bare: 640 };

// ------------------------------------------------------------------ helpers

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cssString(s) {
  return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

function formatDate(iso, lang = 'de') {
  const [y, m, d] = String(iso).split('-').map(Number);
  if (!y || !m || !d) return String(iso);
  return LANGS[lang].date(d, LANGS[lang].months[m - 1], y);
}

function formatDateShort(iso, lang = 'de') {
  const [y, m, d] = String(iso).split('-');
  if (!y || !m || !d) return String(iso);
  // English: "13 Dec 2026", so nobody reads 03.12. as March 12th.
  if (lang === 'en') return `${Number(d)} ${LANGS.en.months[Number(m) - 1].slice(0, 3)} ${y}`;
  return `${d}.${m}.${y}`;
}

/**
 * Title of another guide in this language. A guide that exists only in German keeps its
 * German title, and `note` says so (" (in German)").
 */
function guideTitle(code, lang) {
  const own = GUIDE_TITLES[lang].get(code);
  if (own) return { title: own, note: '' };
  const de = GUIDE_TITLES.de.get(code);
  return de ? { title: de, note: LANGS[lang].otherLanguage } : null;
}

function parseFrontmatter(src, file) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) throw new Error(`${file}: missing frontmatter (--- … ---)`);
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const key = line.slice(0, i).trim();
    let value = line.slice(i + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    meta[key] = value;
  }
  for (const req of ['code', 'title', 'topic']) {
    if (!meta[req]) throw new Error(`${file}: frontmatter needs "${req}"`);
  }
  const list = (v) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : []);
  meta.keywords = list(meta.keywords);
  meta.related = list(meta.related);
  return { meta, body: src.slice(m[0].length) };
}

function toText(node) {
  if (!node) return '';
  if (node.type === 'text' || node.type === 'inlineCode') return node.value;
  if (node.children) return node.children.map(toText).join('');
  return '';
}

// Text: escape, then «UI labels», path separators and {colour} swatches.
function renderTextValue(value, lang = 'de') {
  const L = LANGS[lang];
  let s = esc(value);
  s = s.replace(SWATCH_RE, (_, c) => `<span class="sw" style="background:${SWATCHES[c]}"></span>`);
  s = s.replace(/\{(#[0-9a-fA-F]{6})\}\s?/g, (_, hex) => `<span class="sw" style="background:${hex}"></span>`);
  s = s.replace(/„([^“”"\n]*)(?:”|&quot;)/g, '„$1“');
  s = s.replace(/«([^»]+)»/g, (_, label) => `<span class="ui">${label}</span>`);
  s = s.replace(/(<\/span>)\s*›\s*(<span class="ui">)/g, '$1<span class="path-sep">›</span>$2');
  s = s.replace(L.see, (whole, see, code) => {
    const found = guideTitle(code, lang);
    if (!found) return whole;
    return L.seeGuide(see, L.quote(esc(found.title)) + esc(found.note));
  });
  // "(A)" in the text points at pin A in the screen next to it.
  s = s.replace(/\(([A-F])\)/g, '<span class="pin-i">$1</span>');
  return s;
}

const inlineParser = unified().use(remarkParse).use(remarkGfm);

// Pins in screens are letters (A, B, C), so they never mix up with step numbers.
function pinLetter(n) {
  return /^\d+$/.test(n) ? String.fromCharCode(64 + Number(n)) : n.toUpperCase();
}

// ```screen blocks: header lines, ---, HTML, ---, legend lines "1: …".
export function parseScreen(value, file) {
  const lines = value.split(/\r?\n/);
  const meta = {};
  let i = 0;
  for (; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim() === '---') {
      i++;
      break;
    }
    const m = l.match(/^([a-z]+):\s*(.*)$/i);
    if (m) meta[m[1].toLowerCase()] = m[2].trim();
    else if (l.trim()) throw new Error(`${file}: screen block must start with "key: value" lines and "---" (got "${l.trim()}")`);
  }
  const rest = lines.slice(i);
  let sep = -1;
  for (let j = rest.length - 1; j >= 0; j--) {
    if (rest[j].trim() === '---') {
      sep = j;
      break;
    }
  }
  let html = rest;
  let legend = [];
  if (sep >= 0) {
    const after = rest.slice(sep + 1).filter((l) => l.trim());
    if (after.every((l) => /^\s*(\d+|[A-Za-z])\s*[:.)]/.test(l))) {
      html = rest.slice(0, sep);
      legend = after.map((l) => {
        const m = l.match(/^\s*(\d+|[A-Za-z])\s*[:.)]\s*(.*)$/);
        return { n: pinLetter(m[1]), text: m[2] };
      });
    }
  }
  return { meta, html: html.join('\n').replace(/data-pin="(\d+|[A-Za-z])"/g, (_, n) => `data-pin="${pinLetter(n)}"`), legend };
}

// ----------------------------------------------------------- mdast -> html

class Renderer {
  constructor(file, icons, lang = 'de') {
    this.file = file;
    this.lang = lang;
    this.iconMap = icons;
    this.figures = 0;
    this.sections = [];
    this.coverScreen = null;
  }

  icon(name, cls = '') {
    const svg = this.iconMap.get(name);
    if (!svg) {
      console.warn(`! ${path.basename(this.file)}: unknown icon "${name}"`);
      return `<span class="ic ${cls}"></span>`;
    }
    return `<span class="ic ${cls}">${svg}</span>`;
  }

  // <i data-i="IconRooms" class="s22"></i> -> inline SVG
  icons(html) {
    return html.replace(/<i\s([^>]*?)\s*>\s*<\/i>/g, (whole, attrs) => {
      const name = attrs.match(/data-i="([^"]+)"/);
      if (!name) return whole;
      const cls = attrs.match(/class="([^"]*)"/);
      return this.icon(name[1], cls ? cls[1] : '');
    });
  }

  inlineMarkdown(str) {
    const tree = inlineParser.parse(str);
    const p = tree.children[0];
    return p && p.type === 'paragraph' ? this.inline(p.children) : renderTextValue(str, this.lang);
  }

  inline(nodes) {
    return (nodes || []).map((n) => this.inlineNode(n)).join('');
  }

  inlineNode(n) {
    switch (n.type) {
      case 'text':
        return renderTextValue(n.value, this.lang);
      case 'strong':
        return `<strong${n.data && n.data.stepTitle ? ' class="st"' : ''}>${this.inline(n.children)}</strong>`;
      case 'emphasis':
        return `<em>${this.inline(n.children)}</em>`;
      case 'delete':
        return `<del>${this.inline(n.children)}</del>`;
      case 'inlineCode':
        return `<code>${esc(n.value)}</code>`;
      case 'break':
        return '<br>';
      case 'link': {
        const text = this.inline(n.children);
        const plain = toText(n);
        const href = n.url || '';
        if (href.startsWith('#')) return `<span>${text}</span>`;
        const showUrl = /^https?:/.test(href) && !plain.includes(href.replace(/^https?:\/\//, '').replace(/\/$/, ''));
        return `<a href="${esc(href)}">${text}</a>${showUrl ? ` <span class="url">${esc(href.replace(/^https?:\/\//, ''))}</span>` : ''}`;
      }
      case 'image':
        return this.figure(n);
      case 'html':
        return n.value;
      default:
        return n.children ? this.inline(n.children) : '';
    }
  }

  figure(n) {
    this.figures += 1;
    const src = /^(https?:|data:|file:)/.test(n.url) ? n.url : pathToFileURL(path.resolve(path.dirname(this.file), n.url)).href;
    const cap = n.alt ? `<figcaption>${renderTextValue(n.alt, this.lang)}</figcaption>` : '';
    return `<figure><img src="${esc(src)}" alt="${esc(n.alt || '')}">${cap}</figure>`;
  }

  screenFrame(s, { forCover = false } = {}) {
    const device = (s.meta.device || 'desktop').toLowerCase();
    const vw = Number(s.meta.width) || DEVICE_WIDTH[device] || DEVICE_WIDTH.desktop;
    let vh = s.meta.height ? Number(s.meta.height) : device === 'phone' ? 760 : null;
    if (forCover) vh = device === 'phone' ? Math.max(vh || 0, 800) : null;
    const theme = s.meta.theme === 'light' ? ' light' : '';
    const minH = forCover && device !== 'phone' ? 'min-height:760px;' : '';
    const statusBar = device === 'phone' ? '<div class="ph-sb"><span>9:41</span><i></i></div>' : '';
    const vp = `<div class="scr-vp${theme}" data-vw="${vw}" style="width:${vw}px;${vh ? `height:${vh}px;` : ''}${minH}">${statusBar}${this.icons(s.html)}</div>`;
    if (device === 'desktop') {
      const url = s.meta.url ? (s.meta.url.startsWith('/') ? APP_HOST + s.meta.url : s.meta.url) : APP_HOST;
      return `<div class="scr-frame"><div class="scr-bar"><i></i><i></i><i></i><div class="scr-url">${this.iconMap.get('lock')}${esc(url)}</div></div>${vp}</div>`;
    }
    if (device === 'phone' || device === 'tablet') return `<div class="scr-frame"><div class="scr-screen">${vp}</div></div>`;
    return `<div class="scr-frame">${vp}</div>`;
  }

  screen(node) {
    const s = parseScreen(node.value, path.basename(this.file));
    const device = (s.meta.device || 'desktop').toLowerCase();
    if (!DEVICE_WIDTH[device]) throw new Error(`${path.basename(this.file)}: unknown screen device "${device}"`);
    this.figures += 1;
    const wantCover = (s.meta.cover || '').toLowerCase();
    if (wantCover === 'ja' || wantCover === 'yes' || (!this.coverScreen && wantCover !== 'nein' && wantCover !== 'no' && device !== 'bare')) {
      if (!this.coverScreen || wantCover === 'ja' || wantCover === 'yes') this.coverScreen = s;
    }
    const legend = s.legend.length
      ? `<ol class="scr-legend">${s.legend.map((l) => `<li><span class="pin-l">${esc(l.n)}</span><span>${this.inlineMarkdown(l.text)}</span></li>`).join('')}</ol>`
      : '';
    if (s.legend.length > 5) console.warn(`! ${path.basename(this.file)}: screen "${s.meta.title || ''}" has ${s.legend.length} pins (keep it to 5 or fewer)`);
    const cap = s.meta.title ? `<figcaption>${renderTextValue(s.meta.title, this.lang)}</figcaption>` : '';
    const stage = `<div class="scr-stage">${this.screenFrame(s)}</div>`;
    if (device === 'phone' || device === 'panel') {
      return `<figure class="scr ${device}"><div class="scr-row">${stage}<div>${cap}${legend}</div></div></figure>`;
    }
    return `<figure class="scr ${device}">${stage}${cap}${legend}</figure>`;
  }

  blocks(nodes, ctx = {}) {
    return (nodes || [])
      .map((n, i) => {
        const next = nodes[i + 1];
        const leadsIn = n.type === 'paragraph' && next && (next.type === 'list' || next.type === 'table' || (next.type === 'code' && (next.lang || '') === 'screen'));
        return this.block(n, leadsIn ? { ...ctx, keep: true } : ctx);
      })
      .join('\n');
  }

  // A chapter is cut into blocks at every h3, so a sub-topic never starts at the foot of a page.
  chapterBody(nodes) {
    const groups = [[]];
    for (const n of nodes) {
      if (n.type === 'heading' && n.depth === 3 && groups[groups.length - 1].length) groups.push([]);
      groups[groups.length - 1].push(n);
    }
    return groups
      .filter((g) => g.length)
      .map((g) => (g[0].type === 'heading' ? `<div class="blk">${this.blocks(g)}</div>` : this.blocks(g)))
      .join('\n');
  }

  block(n, ctx) {
    switch (n.type) {
      case 'heading':
        return this.heading(n);
      case 'paragraph': {
        if (n.children.length === 1 && n.children[0].type === 'image') return this.figure(n.children[0]);
        const cls = [ctx.lead ? 'lead' : '', ctx.keep ? 'kwn' : ''].filter(Boolean).join(' ');
        return `<p${cls ? ` class="${cls}"` : ''}>${this.inline(n.children)}</p>`;
      }
      case 'list':
        return this.list(n, ctx);
      case 'blockquote':
        return this.blockquote(n);
      case 'table':
        return this.table(n);
      case 'code':
        if ((n.lang || '').toLowerCase() === 'screen') return this.screen(n);
        return `<pre><code>${esc(n.value)}</code></pre>`;
      case 'thematicBreak':
        return '<hr class="pagebreak">';
      case 'html':
        return this.icons(n.value);
      default:
        return '';
    }
  }

  heading(n) {
    const text = this.inline(n.children);
    if (n.depth <= 2) return `<h3>${text}</h3>`; // h2 are handled by the section logic
    if (n.depth === 3) return `<h3>${text}</h3>`;
    return `<h4>${text}</h4>`;
  }

  list(n, ctx) {
    const isTask = n.children.some((c) => typeof c.checked === 'boolean');
    if (n.ordered && !ctx.nested && !ctx.inList) {
      const start = n.start || 1;
      for (const item of n.children) {
        const p = item.children[0];
        const s = p && p.type === 'paragraph' ? p.children[0] : null;
        if (s && s.type === 'strong' && /[.:?!]$/.test(toText(s).trim())) s.data = { ...(s.data || {}), stepTitle: true };
      }
      const items = n.children
        .map((item, i) => `<li><span class="n">${start + i}</span><div class="b">${this.blocks(item.children, { nested: true, inList: true })}</div></li>`)
        .join('\n');
      return `<ol class="steps">${items}</ol>`;
    }
    if (n.ordered) {
      const items = n.children.map((item) => `<li>${this.blocks(item.children, { nested: true, inList: true })}</li>`).join('');
      return `<ol class="plain"${n.start && n.start !== 1 ? ` start="${n.start}"` : ''}>${items}</ol>`;
    }
    const items = n.children
      .map((item) => {
        const cls = typeof item.checked === 'boolean' ? ` class="${item.checked ? 'done' : 'open'}"` : '';
        return `<li${cls}>${this.blocks(item.children, { nested: true, inList: true })}</li>`;
      })
      .join('');
    return `<ul${isTask ? ' class="checklist"' : ''}>${items}</ul>`;
  }

  blockquote(n) {
    const first = n.children[0];
    if (first && first.type === 'paragraph' && first.children[0] && first.children[0].type === 'strong') {
      const labelRaw = toText(first.children[0]).trim();
      const key = labelRaw.replace(/[:.!]+$/, '').toLowerCase();
      if (CALLOUTS[key]) {
        const kind = CALLOUTS[key];
        const rest = first.children.slice(1);
        if (rest[0] && rest[0].type === 'text') rest[0] = { ...rest[0], value: rest[0].value.replace(/^\s+/, '') };
        const firstHtml = rest.length ? `<p>${this.inline(rest)}</p>` : '';
        const label = labelRaw.replace(/[:.!]+$/, '');
        return `<div class="callout ${kind}">${this.icon(kind)}<span class="label">${esc(label)}</span>${firstHtml}${this.blocks(n.children.slice(1), { nested: true })}</div>`;
      }
    }
    return `<blockquote class="quote">${this.blocks(n.children, { nested: true })}</blockquote>`;
  }

  table(n) {
    const align = n.align || [];
    const [head, ...rows] = n.children;
    const cell = (c, i, tag) => {
      const a = align[i] && align[i] !== 'left' ? ` align="${align[i]}"` : '';
      return `<${tag}${a}>${this.inline(c.children)}</${tag}>`;
    };
    const thead = `<thead><tr>${head.children.map((c, i) => cell(c, i, 'th')).join('')}</tr></thead>`;
    const tbody = `<tbody>${rows.map((r) => `<tr>${r.children.map((c, i) => cell(c, i, 'td')).join('')}</tr>`).join('')}</tbody>`;
    return `<table>${thead}${tbody}</table>`;
  }

  // Splits the document into intro, overview boxes and numbered chapters.
  document(tree) {
    const intro = [];
    const boxes = [];
    const chapters = [];
    let cur = null;
    for (const n of tree.children) {
      if (n.type === 'heading' && n.depth === 1) continue;
      if (n.type === 'heading' && n.depth === 2) {
        const title = toText(n).trim();
        const special = SPECIAL_SECTIONS[title.toLowerCase().replace(/[:.]$/, '')];
        if (special && chapters.length === 0) {
          cur = { special, title, nodes: [] };
          boxes.push(cur);
        } else {
          cur = { heading: n, title, nodes: [], faq: FAQ_RE.test(title) };
          chapters.push(cur);
        }
        continue;
      }
      (cur ? cur.nodes : intro).push(n);
    }
    this.sections = chapters.map((c) => c.title);

    const introHtml = intro.map((n, i) => this.block(n, { lead: i === 0 && n.type === 'paragraph' })).join('\n');
    const boxesHtml = boxes
      .map((b) => `<div class="ov-box ${b.special}"><h5>${this.icon(b.special)}${esc(b.title)}</h5>${this.blocks(b.nodes, { nested: true })}</div>`)
      .join('\n');
    const chaptersHtml = chapters
      .map((c) => `<section class="sec${c.faq ? ' faq' : ''}"><h2>${this.inline(c.heading.children)}</h2>\n${this.chapterBody(c.nodes)}</section>`)
      .join('\n');
    return { introHtml, boxesHtml, chaptersHtml };
  }
}

function plainText(tree, lang = 'de') {
  const out = [];
  const walk = (n) => {
    if (n.type === 'code' && (n.lang || '').toLowerCase() === 'screen') {
      try {
        const s = parseScreen(n.value, '');
        out.push(`${LANGS[lang].figure}: ${s.meta.title || ''}\n`);
        for (const l of s.legend) out.push(`${l.n}: ${l.text}\n`);
      } catch {
        /* ignore */
      }
      return;
    }
    if (n.type === 'text' || n.type === 'inlineCode' || n.type === 'code') out.push(n.value);
    if (n.children) n.children.forEach(walk);
    if (['paragraph', 'heading', 'listItem', 'tableRow', 'code'].includes(n.type)) out.push('\n');
  };
  walk(tree);
  return out
    .join(' ')
    .replace(/[«»]/g, '"')
    .replace(SWATCH_RE, '')
    .replace(/\{#[0-9a-fA-F]{6}\}\s?/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

// ---------------------------------------------------------- page assembly

function fontFaces() {
  const latin = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
  const latinExt = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF';
  const faces = [];
  const add = (weight, style) => {
    for (const [subset, range] of [['latin', latin], ['latin-ext', latinExt]]) {
      const file = pathToFileURL(path.join(FONT_DIR, `inter-${subset}-${weight}-${style}.woff2`)).href;
      faces.push(`@font-face{font-family:'Inter';font-style:${style};font-weight:${weight};src:url('${file}') format('woff2');unicode-range:${range};}`);
    }
  };
  for (const w of [400, 500, 600, 700, 800]) add(w, 'normal');
  for (const w of [400, 500]) add(w, 'italic');
  return faces.join('\n');
}

function paletteVars(topicKey) {
  const p = topicPalette(topicKey);
  return `--c:${p.c};--c-dark:${p.dark};--c-tint:${p.tint};--c-tint2:${p.tint2};--c-soft:${p.soft};`;
}

function readingMinutes(text) {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(2, Math.round(words / 160));
}

function coverHtml(meta, topic, sections, minutes, renderer, lang = 'de') {
  const L = LANGS[lang];
  const shot = renderer.coverScreen;
  const device = shot ? (shot.meta.device || 'desktop').toLowerCase() : null;
  const who = (meta.audience || '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => L.audience[x] || x);
  const whoText = who.length > 1 ? `${who.slice(0, -1).join(', ')} ${L.and} ${who[who.length - 1]}` : who[0] || '';
  const metaLine = [whoText ? `${L.for} ${whoText}` : '', meta.updated ? `${L.asOf} ${formatDate(meta.updated, lang)}` : ''].filter(Boolean).join('<span class="cv-dot">·</span>');
  const lower = shot
    ? `<div class="cv-shot scr ${device}">${renderer.screenFrame(shot, { forCover: true })}</div>`
    : `<div class="cv-toc"><h4>${L.contents}</h4><ol>${sections.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>
       <div class="cv-foot"><span>${L.internal} · ${esc(HOTEL)}</span></div>`;
  return `
<section class="cover${shot ? ` shot-${device === 'phone' ? 'phone' : 'wide'}` : ' no-shot'}">
  <div class="cv-top">
    <img class="cv-logo" src="${LOGO}" alt="Prize by Radisson">
  </div>
  <div class="cv-head">
    <div class="cv-topic">${esc(topic.name)}</div>
    <h1>${esc(meta.title)}</h1>
    ${meta.subtitle ? `<p class="cv-sub">${renderTextValue(meta.subtitle, lang)}</p>` : ''}
    ${metaLine ? `<p class="cv-meta">${metaLine}</p>` : ''}
  </div>
  ${lower}
</section>`;
}

function overviewHtml(meta, sections, minutes, byCode, parts, lang = 'de') {
  const L = LANGS[lang];
  const where = meta.where ? `<h6>${L.where}</h6><p class="ov-where">${renderTextValue(meta.where, lang)}</p>` : '';
  const toc = `<h6>${L.contents}</h6><ol class="toc">${sections.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`;
  // Only guides that exist; the warning in main() lists the missing ones. An English guide
  // may point to a German-only guide.
  const related = meta.related
    .map((code) => (byCode.has(code) ? { title: byCode.get(code).title, note: '' } : lang !== 'de' ? guideTitle(code, lang) : null))
    .filter(Boolean);
  const rel = related.length
    ? `<h6>${L.seeAlso}</h6><ol class="rel">${related.map((r) => `<li>${esc(r.title)}${esc(r.note)}</li>`).join('')}</ol>`
    : '';
  return `<section class="overview">
  <div class="ov-main"><div class="ov-eyebrow">${L.about}</div>${parts.introHtml}${parts.boxesHtml}</div>
  <aside class="ov-side">${toc}${where}${rel}</aside>
</section>`;
}

function documentHtml({ meta, topic, cover, body, css, lang = 'de' }) {
  const L = LANGS[lang];
  const header = meta.title;
  const footer = `${HOTEL} · ${L.asOf} ${formatDateShort(meta.updated, lang)} · Version ${meta.version || '1.0'}`;
  return `<!doctype html>
<html lang="${L.htmlLang}">
<head>
<meta charset="utf-8">
<title>${esc(meta.code)} ${esc(meta.title)}</title>
<style>${fontFaces()}:root{--logo:url('${LOGO}');--sign:url('${SIGN}')}</style>
<style>${css}</style>
<style>
  :root { ${paletteVars(meta.topic)} }
  @page {
    @top-left { content: ${cssString(header)}; }
    @top-right { content: ${cssString(topic.name)}; color: ${topic.color}; }
    @bottom-left { content: ${cssString(footer)}; }
  }
</style>
</head>
<body>
${cover}
<main class="doc">
${body}
</main>
</body>
</html>`;
}

// ------------------------------------------------------------------ catalog

function catalogHtml(guides, css, lang = 'de') {
  const L = LANGS[lang];
  const C = L.catalog;
  const groups = new Map();
  for (const g of guides) {
    if (g.meta.topic === 'vorlage') continue;
    if (!groups.has(g.meta.topic)) groups.set(g.meta.topic, []);
    groups.get(g.meta.topic).push(g);
  }
  const ordered = [...groups.entries()].sort((a, b) => TOPICS[a[0]].order - TOPICS[b[0]].order);
  const total = ordered.reduce((n, [, list]) => n + list.length, 0);
  const updated = guides.map((g) => g.meta.updated).sort().at(-1);
  const sections = ordered
    .map(([key, list]) => {
      const t = topicIn(key, lang);
      const rows = list
        .sort((a, b) => a.meta.code.localeCompare(b.meta.code))
        .map(
          (g) => `<tr><td class="cat-code" style="color:${t.color}">${esc(g.meta.code)}</td><td>${esc(g.meta.title)}${g.meta.subtitle ? `<div class="cat-sub">${renderTextValue(g.meta.subtitle, lang)}</div>` : ''}</td><td class="cat-aud">${esc(g.meta.audience || '')}</td><td align="right" class="cat-pages">${g.pages ?? ''}</td></tr>`,
        )
        .join('');
      return `<section class="cat-group">
  <h2 class="cat-h"><span class="cat-chip" style="background:${t.color}">${esc(t.code)}</span>${esc(t.name)}<span class="cat-count">${C.count(list.length)}</span></h2>
  <table><thead><tr><th style="width:17mm">${C.cols[0]}</th><th>${C.cols[1]}</th><th style="width:38mm">${C.cols[2]}</th><th align="right" style="width:13mm">${C.cols[3]}</th></tr></thead><tbody>${rows}</tbody></table>
</section>`;
    })
    .join('\n');
  const swatches = ordered
    .map(([key]) => `<span class="cat-legend"><i style="background:${TOPICS[key].color}"></i>${esc(topicIn(key, lang).name)}</span>`)
    .join('');
  return `<!doctype html><html lang="${L.htmlLang}"><head><meta charset="utf-8"><title>${C.title}</title>
<style>${fontFaces()}</style>
<style>${css}</style>
<style>
  :root { ${paletteVars('grundlagen')} }
  @page { @top-left { content: ${cssString(C.title)}; } @top-right { content: ${cssString(C.directory)}; color: ${TOPICS.grundlagen.color}; }
          @bottom-left { content: ${cssString(`${HOTEL} · ${L.asOf} ${formatDateShort(updated, lang)}`)}; } }
</style></head><body>
<main>
  <div class="cat-head">
    <h1 class="cat-title">${C.title}</h1>
    <p class="cat-lead">${C.lead(total)}</p>
    <div class="cat-legends">${swatches}</div>
  </div>
  ${sections}
</main></body></html>`;
}

// --------------------------------------------------------------------- main

async function findMarkdown(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await findMarkdown(p)));
    else if (entry.name.endsWith('.md') && !entry.name.startsWith('_')) out.push(p);
  }
  return out.sort();
}

function safeFileName(s) {
  return s.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
}

// Runs in the page before printing: scale every screen to its frame, keep the cover tidy.
function preparePage() {
  for (const vp of document.querySelectorAll('.scr-vp')) {
    const vw = Number(vp.dataset.vw);
    const host = vp.parentElement;
    if (vw && host) vp.style.zoom = String(host.clientWidth / vw);
  }
  const warnings = [];
  const head = document.querySelector('.cv-head');
  const shot = document.querySelector('.cv-shot');
  if (head && shot) {
    const mm = 96 / 25.4;
    const headBottom = head.getBoundingClientRect().bottom - document.querySelector('.cover').getBoundingClientRect().top;
    if (shot.closest('.shot-phone')) {
      if (shot.offsetTop < headBottom + 8 * mm && head.offsetWidth > 120 * mm) shot.style.top = `${headBottom + 8 * mm}px`;
    } else {
      // The screen starts 14 mm under the title block, but not above 112 mm.
      shot.style.top = `${Math.max(headBottom + 14 * mm, 112 * mm)}px`;
    }
  }
  const toc = document.querySelector('.cv-toc');
  if (head && toc && toc.getBoundingClientRect().top - head.getBoundingClientRect().bottom < 20) warnings.push('Deckblatt zu voll: Titel oder Untertitel kürzen');
  return warnings;
}

async function loadGuides(lang, parser) {
  const dir = LANGS[lang].content;
  if (!existsSync(dir)) return [];
  const guides = [];
  for (const file of await findMarkdown(dir)) {
    const src = await readFile(file, 'utf8');
    const { meta, body } = parseFrontmatter(src, path.relative(ROOT, file));
    if (!TOPICS[meta.topic]) throw new Error(`${file}: unknown topic "${meta.topic}"`);
    meta.updated = meta.updated || new Date().toISOString().slice(0, 10);
    guides.push({ file, meta, lang, tree: parser.parse(body) });
  }
  const codes = new Set();
  for (const g of guides) {
    if (codes.has(g.meta.code)) throw new Error(`Duplicate guide code ${g.meta.code} (${lang})`);
    codes.add(g.meta.code);
  }
  return guides;
}

async function buildLanguage({ lang, guides, filters, keepHtml, browser, css, icons }) {
  const L = LANGS[lang];
  const out = L.out;
  const byCode = new Map(guides.map((g) => [g.meta.code, g.meta]));
  for (const g of guides) {
    for (const r of g.meta.related) {
      if (byCode.has(r)) continue;
      if (lang !== 'de' && GUIDE_TITLES.de.has(r)) continue; // links to the German guide
      console.warn(`! ${g.meta.code}${lang === 'de' ? '' : ` (${lang})`}: related guide ${r} does not exist`);
    }
  }

  const selected = filters.length
    ? guides.filter((g) => filters.some((f) => g.meta.code.includes(f) || path.basename(g.file).includes(f)))
    : guides;

  await mkdir(out, { recursive: true });
  for (const g of selected) {
    const topic = topicIn(g.meta.topic, lang);
    const r = new Renderer(g.file, icons, lang);
    const parts = r.document(g.tree);
    g.text = plainText(g.tree, lang);
    g.sections = r.sections;
    const minutes = Number(g.meta.minutes) || readingMinutes(g.text);
    const html = documentHtml({
      meta: g.meta,
      topic,
      cover: coverHtml(g.meta, topic, r.sections, minutes, r, lang),
      body: overviewHtml(g.meta, r.sections, minutes, byCode, parts, lang) + '\n' + parts.chaptersHtml,
      css,
      lang,
    });
    const folder = path.join(out, topic.folder);
    await mkdir(folder, { recursive: true });
    g.pdf = path.join(folder, `${g.meta.code} ${safeFileName(g.meta.title)}.pdf`);

    const htmlFile = path.join(keepHtml ? HTML_OUT : out, `${g.meta.code}${lang === 'de' ? '' : `.${lang}`}.html`);
    await writeFile(htmlFile, html, 'utf8');
    // Lay the page out at the printed text width (A4 minus 2 x 19 mm) so screens scale correctly.
    const page = await browser.newPage({ viewport: { width: 650, height: 1000 } });
    await page.emulateMedia({ media: 'print' });
    await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const warnings = await page.evaluate(preparePage);
    for (const w of warnings) console.warn(`! ${g.meta.code}: ${w}`);
    const pdf = await page.pdf({ path: g.pdf, preferCSSPageSize: true, printBackground: true, tagged: true, outline: true });
    g.pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    await page.close();
    if (!keepHtml) await rm(htmlFile);
    console.log(`✓ ${g.meta.code.padEnd(7)} ${String(g.pages).padStart(2)} S.  ${path.relative(ROOT, g.pdf)}`);
  }

  if (filters.length) return;
  const catFile = path.join(out, '_catalog.html');
  await writeFile(catFile, catalogHtml(guides, css, lang), 'utf8');
  const page = await browser.newPage();
  await page.goto(pathToFileURL(catFile).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: path.join(out, L.catalog.file), preferCSSPageSize: true, printBackground: true });
  await page.close();
  await rm(catFile);

  const index = guides
    .filter((g) => g.meta.topic !== 'vorlage')
    .map((g) => {
      const topic = topicIn(g.meta.topic, lang);
      return {
        code: g.meta.code,
        lang,
        title: g.meta.title,
        subtitle: g.meta.subtitle || null,
        topic: g.meta.topic,
        topicName: topic.name,
        color: topic.color,
        topicOrder: topic.order,
        audience: g.meta.audience || null,
        where: g.meta.where ? g.meta.where.replace(/[«»]/g, '') : null,
        permission: g.meta.permission ? g.meta.permission.replace(/[«»]/g, '') : null,
        keywords: g.meta.keywords,
        related: g.meta.related,
        version: g.meta.version || '1.0',
        updated: g.meta.updated,
        sections: g.sections,
        pages: g.pages,
        source: path.relative(ROOT, g.file).replace(/\\/g, '/'),
        // Always relative to docs/guides, also for pdf/en.
        pdf: path.relative(ROOT, g.pdf).replace(/\\/g, '/'),
        text: g.text,
      };
    });
  // Every topic's name in this language, also for topics without a guide in it, so a list
  // that mixes in German guides can still name their topic in this language.
  const topics = Object.fromEntries(Object.keys(TOPICS).filter((k) => k !== 'vorlage').map((k) => [k, topicIn(k, lang).name]));
  await writeFile(path.join(out, 'index.json'), JSON.stringify({ generated: new Date().toISOString(), lang, topics, guides: index }, null, 2), 'utf8');
  console.log(`✓ ${L.catalog.done(index.length)}`);
}

async function main() {
  const args = process.argv.slice(2);
  const keepHtml = args.includes('--html');
  const langArg = args.find((a) => a.startsWith('--lang='));
  const langs = langArg ? [langArg.slice('--lang='.length)] : Object.keys(LANGS);
  for (const l of langs) if (!LANGS[l]) throw new Error(`Unknown language "${l}". Known: ${Object.keys(LANGS).join(', ')}`);
  const filters = args.filter((a) => !a.startsWith('--'));

  const css = (await Promise.all(CSS_FILES.map((f) => readFile(f, 'utf8')))).join('\n');
  const icons = await loadIcons(REPO);
  const parser = unified().use(remarkParse).use(remarkGfm);

  // Titles of all guides in both languages, so a text can name any guide.
  const all = {};
  for (const lang of Object.keys(LANGS)) all[lang] = await loadGuides(lang, parser);
  try {
    const katalog = await readFile(path.join(ROOT, 'KATALOG.md'), 'utf8');
    for (const m of katalog.matchAll(/^\|\s*([A-Z]{3}-\d{2})\s*\|\s*([^|]+?)\s*\|/gm)) GUIDE_TITLES.de.set(m[1], m[2].replace(/\s*\(.*\)$/, ''));
  } catch {
    /* no catalogue */
  }
  for (const lang of Object.keys(LANGS)) for (const g of all[lang]) GUIDE_TITLES[lang].set(g.meta.code, g.meta.title);
  const germanCodes = new Set(all.de.map((g) => g.meta.code));
  for (const lang of Object.keys(LANGS)) {
    if (lang === 'de') continue;
    for (const g of all[lang]) if (!germanCodes.has(g.meta.code)) console.warn(`! ${g.meta.code} (${lang}): there is no German guide with this code`);
  }

  await mkdir(OUT, { recursive: true });
  if (keepHtml) await mkdir(HTML_OUT, { recursive: true });

  // GUIDES_CHROMIUM_PATH: a Chromium of your own, when Playwright's own download is missing.
  const browser = await chromium.launch(process.env.GUIDES_CHROMIUM_PATH ? { executablePath: process.env.GUIDES_CHROMIUM_PATH } : undefined);
  try {
    for (const lang of langs) {
      if (!all[lang].length) continue;
      await buildLanguage({ lang, guides: all[lang], filters, keepHtml, browser, css, icons });
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
