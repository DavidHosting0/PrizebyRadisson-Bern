'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { guideLanguageFor, type GuideDocumentDto, type GuideLanguage } from '@housekeeping/shared';
import { apiResponse } from '@/lib/api';
import { useLocale } from '@/lib/locale-context';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';

/** True when the printed guide matches the search text (title, topic, chapters, keywords). */
export function guideDocumentMatches(doc: GuideDocumentDto, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [doc.code, doc.title, doc.subtitle ?? '', doc.topicName, doc.audience ?? '', ...doc.keywords, ...doc.sections]
    .join(' ')
    .toLowerCase();
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

/**
 * Opens the PDF in a new tab, in the language listed on the card. The tab is opened right
 * away, inside the click, so the browser does not block it; the file follows once it is loaded.
 */
async function openGuidePdf(code: string, lang: GuideLanguage): Promise<void> {
  const tab = window.open('', '_blank');
  try {
    const res = await apiResponse(`/guides/documents/${encodeURIComponent(code)}/pdf?lang=${lang}`);
    const url = URL.createObjectURL(await res.blob());
    if (tab) tab.location.href = url;
    else window.location.href = url;
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    tab?.close();
    throw err;
  }
}

export function GuideDocuments({ documents }: { documents: GuideDocumentDto[] }) {
  const t = useTranslations('guides');
  const { locale } = useLocale();
  // Guides not yet translated are listed in German; say so to people who read another language.
  const readerLanguage = guideLanguageFor(locale);
  const [opening, setOpening] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const groups = new Map<string, { name: string; order: number; color: string | null; items: GuideDocumentDto[] }>();
  for (const doc of documents) {
    const group = groups.get(doc.topic) ?? { name: doc.topicName, order: doc.topicOrder, color: doc.color, items: [] };
    group.items.push(doc);
    groups.set(doc.topic, group);
  }
  const ordered = Array.from(groups.values()).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

  const open = async (code: string, lang: GuideLanguage) => {
    setFailed(null);
    setOpening(code);
    try {
      await openGuidePdf(code, lang);
    } catch {
      setFailed(code);
    } finally {
      setOpening(null);
    }
  };

  return (
    <div className="space-y-8">
      {ordered.map((group) => (
        <section key={group.name} className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: group.color ?? '#64748b' }} aria-hidden />
            {group.name}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {group.items.map((doc) => (
              <li key={doc.code}>
                <button
                  type="button"
                  onClick={() => void open(doc.code, doc.lang)}
                  disabled={opening === doc.code}
                  className={clsx(
                    APP_DARK_CARD,
                    'group flex h-full w-full flex-col p-5 text-left transition-colors hover:border-action/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-action disabled:opacity-70',
                  )}
                >
                  <span className="text-lg font-semibold text-white group-hover:text-action">{doc.title}</span>
                  {doc.subtitle && <span className="mt-2 line-clamp-3 flex-1 text-sm text-sidebar-muted">{doc.subtitle}</span>}
                  <span className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-sidebar-muted">
                    {doc.lang !== readerLanguage && (
                      <span className="rounded border border-sidebar-muted/40 px-1.5 py-0.5 font-medium">{t(doc.lang === 'en' ? 'inEnglish' : 'inGerman')}</span>
                    )}
                    {doc.audience && <span>{t('forAudience', { audience: doc.audience })}</span>}
                    {doc.audience && doc.pages > 0 && <span aria-hidden>·</span>}
                    {doc.pages > 0 && <span>{t('pages', { count: doc.pages })}</span>}
                    <span className="ml-auto font-medium text-action">
                      {opening === doc.code ? t('opening') : t('openPdf')}
                    </span>
                  </span>
                  {failed === doc.code && <span className="mt-2 text-xs text-red-300">{t('openFailed')}</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
