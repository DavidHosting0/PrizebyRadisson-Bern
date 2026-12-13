import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { GuideDocumentDto } from '@housekeeping/shared';

/**
 * The printed guides live in docs/guides (Markdown sources, PDFs and pdf/index.json,
 * written by docs/guides/tools/build.mjs). The API serves the PDFs from there, so a
 * new guide only needs a commit and a deploy, no database change.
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
export function parseGuideIndex(raw: string, root: string): GuideDocumentEntry[] {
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

/** File name for the download header, with an ASCII fallback. */
export function guidePdfDisposition(code: string, title: string): string {
  const name = `${code} ${title}.pdf`.replace(/[\\/:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  const ascii = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7e]/g, '_');
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/** Reads the index once and again whenever the file changes. */
export class GuideDocumentStore {
  private cache: { file: string; mtime: number; entries: GuideDocumentEntry[] } | null = null;

  constructor(private readonly roots: string[]) {}

  private indexFile(): { root: string; file: string } | null {
    for (const root of this.roots) {
      const file = path.join(root, 'pdf', 'index.json');
      if (existsSync(file)) return { root, file };
    }
    return null;
  }

  list(): GuideDocumentEntry[] {
    const found = this.indexFile();
    if (!found) return [];
    const mtime = statSync(found.file).mtimeMs;
    if (this.cache && this.cache.file === found.file && this.cache.mtime === mtime) return this.cache.entries;
    const entries = parseGuideIndex(readFileSync(found.file, 'utf8'), found.root).filter((e) => existsSync(e.pdfPath));
    this.cache = { file: found.file, mtime, entries };
    return entries;
  }

  find(code: string): GuideDocumentEntry | null {
    if (!GUIDE_CODE.test(code)) return null;
    return this.list().find((e) => e.code === code) ?? null;
  }
}
