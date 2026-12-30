'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useLocale, useTranslations } from 'next-intl';
import {
  applyMorningBriefEdits,
  hasMorningBriefEdits,
  morningBriefHtml,
  morningBriefMissingRows,
  morningBriefPlainText,
  type MorningBrief,
  type MorningBriefEdits,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { loadMorningBriefEdits, saveMorningBriefEdits } from '@/lib/morning-brief-edits';
import { renderMorningBriefPng } from '@/lib/morning-brief-image';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { MorningBriefEditor } from './MorningBriefEditor';

/** Typing waits this long before the preview is drawn again. */
const PREVIEW_DELAY_MS = 120;

function canWriteClipboardItems(): boolean {
  return typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function';
}

/**
 * Morning post for hotelkit: today's EMMA figures and shift plan as a card,
 * copied as a PNG (pastes as an image) or as a table with a plain-text fallback.
 * Everything on the card can be changed by hand before it is copied.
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

  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState<MorningBriefEdits>({});
  const edited = hasMorningBriefEdits(edits);
  const dateIso = brief?.dateIso;
  useEffect(() => {
    if (dateIso) setEdits(loadMorningBriefEdits(dateIso));
  }, [dateIso]);
  const card = useMemo(() => (brief ? applyMorningBriefEdits(brief, edits) : undefined), [brief, edits]);

  function changeEdits(next: MorningBriefEdits) {
    if (!dateIso) return;
    setEdits(next);
    saveMorningBriefEdits(dateIso, hasMorningBriefEdits(next) ? next : null);
  }

  useEffect(() => {
    if (!card) {
      setPreviewUrl(null);
      return;
    }
    let cancelled = false;
    const id = window.setTimeout(() => {
      renderMorningBriefPng(card)
        .then((blob) => {
          if (!cancelled) setPreviewUrl(URL.createObjectURL(blob));
        })
        .catch(() => {
          if (!cancelled) setPreviewUrl(null);
        });
    }, PREVIEW_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [card]);

  // The old preview stays visible until the next one is there.
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  useEffect(() => {
    if (!open) {
      setCopied(null);
      setCopyFailed(false);
      setEditing(false);
    }
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(null), 2500);
    return () => window.clearTimeout(id);
  }, [copied]);

  async function copyImage() {
    if (!card) return;
    setCopyFailed(false);
    try {
      if (!canWriteClipboardItems()) throw new Error('clipboard');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': renderMorningBriefPng(card) })]);
      setCopied('image');
    } catch {
      setCopyFailed(true);
    }
  }

  async function copyTable() {
    if (!card) return;
    setCopyFailed(false);
    const text = morningBriefPlainText(card);
    try {
      if (canWriteClipboardItems()) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([morningBriefHtml(card)], { type: 'text/html' }),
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
    if (!card) return;
    const url = URL.createObjectURL(await renderMorningBriefPng(card));
    const a = document.createElement('a');
    a.href = url;
    a.download = `Morgentext-${card.dateIso}.png`;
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
  const hasShifts = card?.sections.some((s) => s.rows.length > 0) ?? false;
  const missingRows = card ? morningBriefMissingRows(card) : [];
  const toCheck = [
    ...(missingRows.includes('NIGHT') ? [t('morningBriefNoNight')] : []),
    ...(missingRows.includes('HOUSEKEEPING') ? [t('morningBriefNoHousekeeping')] : []),
    ...(brief?.openNotes ?? []).map((n) => t('morningBriefOpenNote', { name: n.name, note: n.note })),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        ref={panelRef}
        className={clsx(
          APP_DARK_CARD,
          'flex max-h-[92vh] w-full flex-col shadow-lift',
          editing ? 'max-w-6xl' : 'max-w-2xl',
        )}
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
          <div className="flex items-center gap-3">
            {figuresTime && (
              <p className="text-xs text-sidebar-muted">{t('morningBriefFiguresAt', { time: figuresTime })}</p>
            )}
            {brief && (
              <button
                type="button"
                onClick={() => setEditing((on) => !on)}
                aria-pressed={editing}
                className="rounded-lg border border-sidebar-border bg-transparent px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
              >
                {editing ? t('morningBriefEditDone') : t('morningBriefEdit')}
              </button>
            )}
          </div>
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

          {toCheck.length > 0 && (
            <ul className="space-y-1 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
              {toCheck.map((line) => (
                <li key={line} className="break-words">
                  {line}
                </li>
              ))}
            </ul>
          )}

          {edited && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-sidebar-border/60 px-3 py-2 text-sm text-sidebar-muted">
              <span>{t('morningBriefEdited')}</span>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(t('morningBriefResetConfirm'))) changeEdits({});
                }}
                className="font-medium text-white underline-offset-4 hover:underline"
              >
                {t('morningBriefReset')}
              </button>
            </div>
          )}

          <div className={clsx(editing && 'grid items-start gap-6 lg:grid-cols-2')}>
            {brief && editing && <MorningBriefEditor brief={brief} edits={edits} onChange={changeEdits} />}
            {card && previewUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- local blob preview of the generated card
              <img
                src={previewUrl}
                alt={morningBriefPlainText(card)}
                className={clsx(
                  'mx-auto block w-full max-w-[640px] rounded-xl',
                  editing && 'lg:sticky lg:top-0',
                )}
              />
            )}
          </div>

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
            disabled={!card}
            className="rounded-lg bg-action px-4 py-2 text-sm font-semibold text-white transition hover:bg-action/90 disabled:opacity-50"
          >
            {copied === 'image' ? t('morningBriefCopied') : t('morningBriefCopyImage')}
          </button>
          <button
            type="button"
            onClick={() => void copyTable()}
            disabled={!card}
            className="rounded-lg border border-sidebar-border bg-transparent px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10 disabled:opacity-50"
          >
            {copied === 'table' ? t('morningBriefCopied') : t('morningBriefCopyTable')}
          </button>
          <button
            type="button"
            onClick={() => void downloadImage()}
            disabled={!card}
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
