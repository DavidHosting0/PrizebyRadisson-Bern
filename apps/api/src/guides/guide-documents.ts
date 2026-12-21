import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { GUIDE_LANGUAGES, type GuideDocumentDto, type GuideLanguage } from '@housekeeping/shared';

/**
 * The printed guides live in docs/guides (Markdown sources, PDFs and pdf/index.json,
 * written by docs/guides/tools/build.mjs). The API serves the PDFs from there, so a
 * new guide only needs a commit and a deploy, no database change.
 *
 * German is the main language: pdf/index.json lists the German guides. Translations have
 * their own index (pdf/en/index.json). Each reader gets every guide once, in their language
 * where it exists, otherwise in the other one (a guide written only in English is listed
 * for German readers too).
 */

export const GUIDE_CODE = /^[A-Z]{3}-\d{2}$/;

type IndexEntry = {
  code?: unknown;
  title?: unknown;
  subtitle?: unknown;
  topic?: unknown;
  topicName?: unknown;
  color?: unknown;
  topicOrder?: unknown;
  audience?: unknown;
  keywords?: unknown;
  sections?: unknown;
  pages?: unknown;
  updated?: unknown;
  pdf?: unknown;
};

export type GuideDocumentEntry = GuideDocumentDto & { pdfPath: string };

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean) : [];
const sectionTitle = (v: unknown): string | null =>
  typeof v === 'string' ? str(v) : v && typeof v === 'object' ? str((v as { title?: unknown }).title) : null;

/** Candidate folders for docs/guides, first match wins. */
export function guideRootCandidates(dirname: string, cwd: string, env?: string): string[] {
  const list = [
    env,
    // apps/api/dist/guides or apps/api/src/guides → repo root
    path.resolve(dirname, '..', '..', '..', '..', 'docs', 'guides'),
    path.resolve(cwd, 'docs', 'guides'),
    path.resolve(cwd, '..', '..', 'docs', 'guides'),
  ];
  return list.filter((p): p is string => !!p);
}

/**
 * Turns pdf/index.json into the list for the guides page. Entries without a valid code,
 * title or PDF inside `<root>/pdf` are dropped.
 */
export function parseGuideIndex(raw: string, root: string, lang: GuideLanguage = 'de'): GuideDocumentEntry[] {
  const data = JSON.parse(raw) as { guides?: IndexEntry[] };
  const pdfRoot = path.resolve(root, 'pdf');
  const out: GuideDocumentEntry[] = [];
  for (const g of Array.isArray(data.guides) ? data.guides : []) {
    const code = str(g.code);
    const title = str(g.title);
    const pdf = str(g.pdf);
    if (!code || !GUIDE_CODE.test(code) || !title || !pdf) continue;
    const pdfPath = path.resolve(root, pdf);
    if (!pdfPath.startsWith(pdfRoot + path.sep) || !pdfPath.toLowerCase().endsWith('.pdf')) continue;
    out.push({
      code,
      lang,
      title,
      subtitle: str(g.subtitle),
      topic: str(g.topic) ?? 'grundlagen',
      topicName: str(g.topicName) ?? 'Allgemein',
      color: str(g.color),
      topicOrder: typeof g.topicOrder === 'number' ? g.topicOrder : 99,
      audience: str(g.audience),
      keywords: strList(g.keywords),
      sections: (Array.isArray(g.sections) ? g.sections : []).map(sectionTitle).filter((s): s is string => !!s),
      pages: typeof g.pages === 'number' && g.pages > 0 ? g.pages : 0,
      updated: str(g.updated),
      pdfPath,
    });
  }
  return out.sort((a, b) => a.code.localeCompare(b.code));
}

/** Topic names from an index ({ topics: { zimmer: "Rooms & Cleaning" } }). */
export function parseGuideTopicNames(raw: string): Map<string, string> {
  const data = JSON.parse(raw) as { topics?: unknown };
  const out = new Map<string, string>();
  if (data.topics && typeof data.topics === 'object') {
    for (const [key, name] of Object.entries(data.topics as Record<string, unknown>)) {
      const n = str(name);
      if (n) out.set(key, n);
    }
  }
  return out;
}

/**
 * Adds the guides of another language to a reader's list: only codes the list does not
 * have yet, with the topic name in the reader's language where it is known.
 */
export function addOtherLanguage(
  own: GuideDocumentEntry[],
  other: GuideDocumentEntry[],
  topicNames: Map<string, string>,
): GuideDocumentEntry[] {
  const codes = new Set(own.map((e) => e.code));
  const rest = other
    .filter((e) => !codes.has(e.code))
    .map((doc) => ({ ...doc, topicName: topicNames.get(doc.topic) ?? doc.topicName }));
  return [...own, ...rest].sort((a, b) => a.code.localeCompare(b.code));
}

/** File name for the download header, with an ASCII fallback. */
export function guidePdfDisposition(code: string, title: string): string {
  const name = `${code} ${title}.pdf`.replace(/[\\/:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  const ascii = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7e]/g, '_');
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

type CachedIndex = { file: string; mtime: number; entries: GuideDocumentEntry[]; topics: Map<string, string> };

/** Reads the indexes once and again whenever a file changes. */
export class GuideDocumentStore {
  private readonly cache = new Map<GuideLanguage, CachedIndex | null>();

  constructor(private readonly roots: string[]) {}

  /** The first root with a German index; translations are read from the same root. */
  private root(): string | null {
    for (const root of this.roots) {
      if (existsSync(path.join(root, 'pdf', 'index.json'))) return root;
    }
    return null;
  }

  private read(root: string, lang: GuideLanguage): CachedIndex | null {
    const file = lang === 'de' ? path.join(root, 'pdf', 'index.json') : path.join(root, 'pdf', lang, 'index.json');
    if (!existsSync(file)) return null;
    const mtime = statSync(file).mtimeMs;
    const cached = this.cache.get(lang);
    if (cached && cached.file === file && cached.mtime === mtime) return cached;
    const raw = readFileSync(file, 'utf8');
    const entries = parseGuideIndex(raw, root, lang).filter((e) => existsSync(e.pdfPath));
    const next = { file, mtime, entries, topics: parseGuideTopicNames(raw) };
    this.cache.set(lang, next);
    return next;
  }

  /** Every guide once: in `lang` where it exists, otherwise in another language (German first). */
  list(lang: GuideLanguage = 'de'): GuideDocumentEntry[] {
    const root = this.root();
    if (!root) return [];
    const want: GuideLanguage = (GUIDE_LANGUAGES as readonly string[]).includes(lang) ? lang : 'de';
    const own = this.read(root, want);
    const topics = own?.topics ?? new Map<string, string>();
    let out = own?.entries ?? [];
    for (const other of GUIDE_LANGUAGES) {
      if (other === want) continue;
      const index = this.read(root, other);
      if (index) out = addOtherLanguage(out, index.entries, topics);
    }
    return out;
  }

  find(code: string, lang: GuideLanguage = 'de'): GuideDocumentEntry | null {
    if (!GUIDE_CODE.test(code)) return null;
    return this.list(lang).find((e) => e.code === code) ?? null;
  }
}
