'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  morningBriefHtml,
  morningBriefPlainText,
  type MorningBrief,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { renderMorningBriefPng } from '@/lib/morning-brief-image';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';

function canWriteClipboardItems(): boolean {
  return typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function';
}

/**
 * Morning post for hotelkit: today's EMMA figures and shift plan as a card,
 * copied as a PNG (pastes as an image) or as a table with a plain-text fallback.
 */
export function MorningBriefDialog({
  open,
  onClose,
  closeLabel,
}: {
  open: boolean;
  onClose: () => void;
  /** Label of the closing button, e.g. "Zum Lauf" after starting a run. */
  closeLabel?: string;
}) {
  const t = useTranslations('reception.arrivalCheck');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlayKeyboard({ open, onClose, containerRef: panelRef });

  const query = useQuery({
    queryKey: ['arrival-check', 'morning-brief'],
    queryFn: () => api<MorningBrief>('/arrival-check/morning-brief'),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const brief = open ? query.data : undefined;

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState<'image' | 'table' | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);

  useEffect(() => {
    if (!brief) {
      setPreviewUrl(null);
      return;
    }
    let url: string | null = null;
    let cancelled = false;
    renderMorningBriefPng(brief)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      })
      .catch(() => setPreviewUrl(null));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [brief]);

  useEffect(() => {
    if (!open) {
      setCopied(null);
      setCopyFailed(false);
    }
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(null), 2500);
    return () => window.clearTimeout(id);
  }, [copied]);

  async function copyImage() {
    if (!brief) return;
    setCopyFailed(false);
    try {
      if (!canWriteClipboardItems()) throw new Error('clipboard');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': renderMorningBriefPng(brief) })]);
      setCopied('image');
    } catch {
      setCopyFailed(true);
    }
  }

  async function copyTable() {
    if (!brief) return;
    setCopyFailed(false);
    const text = morningBriefPlainText(brief);
    try {
      if (canWriteClipboardItems()) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([morningBriefHtml(brief)], { type: 'text/html' }),
            'text/plain': new Blob([text], { type: 'text/plain' }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(text);
      }
      setCopied('table');
    } catch {
      setCopyFailed(true);
    }
  }

  async function downloadImage() {
    if (!brief) return;
    const url = URL.createObjectURL(await renderMorningBriefPng(brief));
    const a = document.createElement('a');
    a.href = url;
    a.download = `Morgentext-${brief.dateIso}.png`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (!open) return null;

  const figuresTime = brief?.figuresAt
    ? new Intl.DateTimeFormat(locale, {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Zurich',
      }).format(new Date(brief.figuresAt))
    : null;
  const hasShifts = brief?.sections.some((s) => s.rows.length > 0) ?? false;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        ref={panelRef}
        className={`${APP_DARK_CARD} flex max-h-[92vh] w-full max-w-2xl flex-col shadow-lift`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="morning-brief-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-sidebar-border/60 px-6 py-4">
          <div className="min-w-0">
            <h2 id="morning-brief-title" className="text-lg font-semibold text-white">
              {t('morningBriefTitle')}
            </h2>
            <p className="mt-1 text-sm text-sidebar-muted">{t('morningBriefSubtitle')}</p>
          </div>
          {figuresTime && (
            <p className="pt-1 text-xs text-sidebar-muted">
              {t('morningBriefFiguresAt', { time: figuresTime })}
            </p>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-5">
          {query.isLoading && <p className="py-10 text-center text-sm text-sidebar-muted">{tCommon('loading')}</p>}

          {query.isError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              <span>{t('morningBriefLoadFailed')}</span>
              <button
                type="button"
                onClick={() => void query.refetch()}
                className="rounded-lg border border-rose-400/40 px-3 py-1 text-sm font-medium text-white hover:bg-white/10"
              >
                {tCommon('retry')}
              </button>
            </div>
          )}

          {brief?.figuresError && (
            <p className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
              {t('morningBriefFiguresMissing', { error: brief.figuresError })}
            </p>
          )}

          {brief && !hasShifts && (
            <p className="rounded-lg border border-sidebar-border/60 px-3 py-2 text-sm text-sidebar-muted">
              {t('morningBriefNoShifts')}
            </p>
          )}

          {brief && previewUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- local blob preview of the generated card
            <img
              src={previewUrl}
              alt={morningBriefPlainText(brief)}
              className="mx-auto block w-full max-w-[640px] rounded-xl"
            />
          )}

          {copyFailed && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              {t('morningBriefCopyFailed')}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-sidebar-border/60 px-6 py-4">
          <button
            type="button"
            onClick={() => void copyImage()}
            disabled={!brief}
            className="rounded-lg bg-action px-4 py-2 text-sm font-semibold text-white transition hover:bg-action/90 disabled:opacity-50"
          >
            {copied === 'image' ? t('morningBriefCopied') : t('morningBriefCopyImage')}
          </button>
          <button
            type="button"
            onClick={() => void copyTable()}
            disabled={!brief}
            className="rounded-lg border border-sidebar-border bg-transparent px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10 disabled:opacity-50"
          >
            {copied === 'table' ? t('morningBriefCopied') : t('morningBriefCopyTable')}
          </button>
          <button
            type="button"
            onClick={() => void downloadImage()}
            disabled={!brief}
            className="rounded-lg px-3 py-2 text-sm font-medium text-sidebar-muted transition hover:bg-white/5 hover:text-white disabled:opacity-50"
          >
            {t('morningBriefDownload')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto rounded-lg border border-sidebar-border bg-transparent px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
          >
            {closeLabel ?? tCommon('close')}
          </button>
        </div>
      </div>
    </div>
  );
}
