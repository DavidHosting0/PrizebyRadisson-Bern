'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { GuideDocumentDto, GuideListItemDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { useLocale } from '@/lib/locale-context';
import { APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { GuideDocuments, guideDocumentMatches } from './GuideDocuments';

function formatRelativeDate(
  iso: string,
  t: ReturnType<typeof useTranslations<'guides'>>,
  locale: string,
): string {
  const date = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return t('updatedToday');
  if (diffDays === 1) return t('updatedYesterday');
  if (diffDays < 7) return t('updatedDaysAgo', { count: diffDays });
  return t('updatedOn', { date: date.toLocaleDateString(locale) });
}

export function GuidesBrowser() {
  const t = useTranslations('guides');
  const tCommon = useTranslations('common');
  const { locale } = useLocale();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | null>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: ['guides'],
    queryFn: () => api<GuideListItemDto[]>('/guides'),
  });

  // The language of the page picks the version of each printed guide (English where one exists).
  const { data: documents = [], isLoading: documentsLoading } = useQuery({
    queryKey: ['guides', 'documents', locale],
    queryFn: () => api<GuideDocumentDto[]>(`/guides/documents?lang=${encodeURIComponent(locale)}`),
  });

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const d of documents) set.add(d.topicName);
    for (const g of data) {
      if (g.category) set.add(g.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data, documents]);

  const filteredDocuments = useMemo(
    () => documents.filter((d) => (!category || d.topicName === category) && guideDocumentMatches(d, search)),
    [documents, search, category],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((g) => {
      if (category && g.category !== category) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        (g.summary?.toLowerCase().includes(q) ?? false) ||
        (g.category?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [data, search, category]);

  return (
    <div className="space-y-8 p-4 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-white md:text-3xl">{t('title')}</h1>
        <p className="mt-1 text-sm text-sidebar-muted">{t('subtitle')}</p>
      </header>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          placeholder={t('search')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={clsx(APP_DARK_INPUT, 'min-h-[44px] w-full max-w-md')}
        />
        {categories.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCategory(null)}
              className={clsx(
                'rounded-full px-3 py-1.5 text-sm font-medium transition-colors',
                category === null
                  ? 'bg-action text-white'
                  : 'bg-white/5 text-sidebar-muted hover:bg-white/10 hover:text-white',
              )}
            >
              {tCommon('all')}
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={clsx(
                  'rounded-full px-3 py-1.5 text-sm font-medium transition-colors',
                  category === cat
                    ? 'bg-action text-white'
                    : 'bg-white/5 text-sidebar-muted hover:bg-white/10 hover:text-white',
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {(isLoading || documentsLoading) && <p className="text-sm text-sidebar-muted">{tCommon('loading')}</p>}

      {!isLoading && !documentsLoading && filtered.length === 0 && filteredDocuments.length === 0 && (
        <div className={clsx(APP_DARK_CARD, 'py-12 text-center')}>
          <p className="text-sm font-medium text-white">{t('noGuides')}</p>
          <p className="mt-1 text-sm text-sidebar-muted">
            {data.length === 0 && documents.length === 0 ? t('emptyPublished') : t('emptyFiltered')}
          </p>
        </div>
      )}

      {filteredDocuments.length > 0 && <GuideDocuments documents={filteredDocuments} />}

      {filteredDocuments.length > 0 && filtered.length > 0 && (
        <h2 className="pt-2 text-sm font-semibold text-white">{t('moreGuides')}</h2>
      )}

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((guide) => (
          <li key={guide.id}>
            <Link href={`/r/guides/${guide.id}`} className="group block h-full">
              <div className={clsx(APP_DARK_CARD, 'flex h-full flex-col p-5 transition-colors group-hover:border-action/40')}>
                {guide.category && (
                  <span className="mb-3 inline-flex w-fit rounded-full bg-action/15 px-2.5 py-0.5 text-xs font-medium text-action">
                    {guide.category}
                  </span>
                )}
                <h2 className="text-lg font-semibold text-white group-hover:text-action">{guide.title}</h2>
                {guide.summary && (
                  <p className="mt-2 line-clamp-3 flex-1 text-sm text-sidebar-muted">{guide.summary}</p>
                )}
                <p className="mt-4 text-xs text-sidebar-muted">
                  {formatRelativeDate(guide.updatedAt, t, locale)}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
