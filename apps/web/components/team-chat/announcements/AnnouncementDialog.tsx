'use client';

import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import {
  asWritten,
  useChatAnnouncementActions,
  type ChatAnnouncement,
} from '@/lib/team-chat-announcements';
import {
  ANNOUNCEMENT_RED,
  ANNOUNCEMENT_RED_BORDER,
  AnnouncementMeta,
  AnnouncementPoll,
  AnnouncementTranslated,
  IconMegaphone,
  useRemainingLabel,
} from './AnnouncementParts';

const POPUP_LOCK_SECONDS = 5;

/**
 * `popup`: first time after opening PrizeBern; can be closed after 5 seconds and is then
 * marked as seen. `view`: opened from the red bar in the chat, closes right away.
 */
export function AnnouncementDialog({
  announcement,
  mode,
  isAdmin,
  onClose,
}: {
  announcement: ChatAnnouncement;
  mode: 'popup' | 'view';
  isAdmin: boolean;
  onClose: () => void;
}) {
  const t = useTranslations('chat.announcement');
  const tCommon = useTranslations('common');
  const { dismiss, end } = useChatAnnouncementActions();
  const remaining = useRemainingLabel(announcement.expiresAt);
  const panelRef = useRef<HTMLDivElement>(null);
  const [secondsLeft, setSecondsLeft] = useState(mode === 'popup' ? POPUP_LOCK_SECONDS : 0);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const shown = showOriginal ? asWritten(announcement) : announcement;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [secondsLeft]);

  const locked = secondsLeft > 0;
  const close = () => {
    if (locked) return;
    if (mode === 'popup') dismiss.mutate(announcement.id);
    onClose();
  };

  useOverlayKeyboard({ open: true, onClose: close, containerRef: panelRef, initialFocus: false });

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/65 p-3 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && mode === 'view') close();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`announcement-title-${announcement.id}`}
        className={clsx(
          'flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-[18px] border bg-[#1E2836] light:bg-white shadow-lift',
          ANNOUNCEMENT_RED_BORDER,
        )}
      >
        <div className={clsx('flex items-center gap-2 px-4 py-2.5 text-[#FFE4E6]', ANNOUNCEMENT_RED)}>
          <IconMegaphone size={18} />
          <span className="text-[13px] font-semibold">{t('label')}</span>
          <span className="ml-auto text-[12px] text-[#FECDD3]">{remaining}</span>
        </div>

        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-4 pt-3.5">
          <h2
            id={`announcement-title-${announcement.id}`}
            className="break-words text-[19px] font-semibold leading-snug text-white"
          >
            {shown.title}
          </h2>
          <div className="mt-1">
            <AnnouncementMeta announcement={announcement} />
            {announcement.original && (
              <AnnouncementTranslated showOriginal={showOriginal} onToggle={() => setShowOriginal((v) => !v)} />
            )}
          </div>
          {shown.body && (
            <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[#E2E8F0]">
              {shown.body}
            </p>
          )}
          <AnnouncementPoll announcement={shown} isAdmin={isAdmin} />
        </div>

        <div className="flex items-center gap-2 border-t border-sidebar-border px-4 py-3">
          {isAdmin && mode === 'view' && (
            <button
              type="button"
              disabled={end.isPending}
              onClick={() => {
                if (!confirmEnd) {
                  setConfirmEnd(true);
                  return;
                }
                end.mutate(announcement.id, { onSuccess: onClose });
              }}
              className={clsx(
                'min-h-[44px] rounded-[10px] px-3 text-[14px] font-medium transition-colors',
                confirmEnd ? 'bg-rose-500/20 text-rose-200' : 'text-rose-300 hover:bg-white/5',
              )}
            >
              {confirmEnd ? t('endConfirm') : t('end')}
            </button>
          )}
          <button
            type="button"
            data-autofocus
            disabled={locked}
            onClick={close}
            className={clsx(
              'ml-auto min-h-[44px] min-w-[132px] rounded-[10px] px-4 text-[15px] font-semibold transition-colors',
              locked
                ? 'cursor-not-allowed bg-white/[0.06] text-sidebar-muted'
                : 'bg-action text-white hover:bg-action/90',
            )}
          >
            {locked
              ? t('closeIn', { seconds: secondsLeft })
              : mode === 'popup'
                ? t('gotIt')
                : tCommon('close')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
