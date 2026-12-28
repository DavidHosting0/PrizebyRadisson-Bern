'use client';

import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import { useChatAnnouncementActions } from '@/lib/team-chat-announcements';
import { ANNOUNCEMENT_RED, IconMegaphone } from './AnnouncementParts';

const HOUR = 60 * 60 * 1000;
const DURATIONS = [
  { key: 'duration1d', ms: 24 * HOUR },
  { key: 'duration3d', ms: 3 * 24 * HOUR },
  { key: 'duration1w', ms: 7 * 24 * HOUR },
  { key: 'duration2w', ms: 14 * 24 * HOUR },
] as const;
type DurationChoice = (typeof DURATIONS)[number]['key'] | 'durationCustom';

const MAX_OPTIONS = 6;

const fieldClass =
  'block w-full rounded-[12px] border border-transparent bg-[#222E40] px-3.5 py-2.5 text-[15px] text-[#E2E8F0] placeholder:text-sidebar-muted focus:border-action/50 focus:outline-none';

/** `YYYY-MM-DDTHH:mm` in local time, for `<input type="datetime-local">`. */
function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultCustomEnd() {
  const d = new Date(Date.now() + 24 * HOUR);
  d.setMinutes(0, 0, 0);
  return toLocalInput(d);
}

/** Admin form: title, text, how long it stays in the chat, optional poll. */
export function AnnouncementComposerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('chat.announcement');
  const tCommon = useTranslations('common');
  const { create } = useChatAnnouncementActions();
  const panelRef = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [duration, setDuration] = useState<DurationChoice>('duration3d');
  const [customEnd, setCustomEnd] = useState(defaultCustomEnd);
  const [pollOn, setPollOn] = useState(false);
  const [options, setOptions] = useState<string[]>(['', '']);
  const [pollMultiple, setPollMultiple] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setBody('');
    setDuration('duration3d');
    setCustomEnd(defaultCustomEnd());
    setPollOn(false);
    setOptions(['', '']);
    setPollMultiple(false);
    setError(null);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useOverlayKeyboard({ open, onClose, containerRef: panelRef });

  if (!open || typeof document === 'undefined') return null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError(t('errorTitle'));
      return;
    }
    const pollOptions = pollOn ? options.map((o) => o.trim()).filter(Boolean) : [];
    if (pollOn && pollOptions.length < 2) {
      setError(t('errorPoll'));
      return;
    }
    let expiresAt: Date;
    if (duration === 'durationCustom') {
      expiresAt = new Date(customEnd);
      if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() < Date.now() + 5 * 60 * 1000) {
        setError(t('errorUntil'));
        return;
      }
    } else {
      expiresAt = new Date(Date.now() + DURATIONS.find((d) => d.key === duration)!.ms);
    }
    setError(null);
    create.mutate(
      {
        title: cleanTitle,
        body: body.trim(),
        expiresAt: expiresAt.toISOString(),
        ...(pollOptions.length ? { pollOptions, pollMultiple } : {}),
      },
      {
        onSuccess: onClose,
        onError: () => setError(t('errorGeneric')),
      },
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/65 p-3 sm:items-center sm:p-4">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="announcement-new-title"
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-[18px] border border-sidebar-border bg-[#1E2836] light:bg-white shadow-lift"
      >
        <div className="flex items-center gap-2.5 border-b border-sidebar-border px-4 py-3">
          <span className={clsx('flex h-8 w-8 items-center justify-center rounded-full text-[#FFE4E6]', ANNOUNCEMENT_RED)}>
            <IconMegaphone size={17} />
          </span>
          <h2 id="announcement-new-title" className="text-[17px] font-semibold text-white">
            {t('newTitle')}
          </h2>
        </div>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-sidebar-muted">{t('titleLabel')}</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder={t('titlePlaceholder')}
                className={fieldClass}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-sidebar-muted">{t('bodyLabel')}</span>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={2000}
                rows={4}
                placeholder={t('bodyPlaceholder')}
                className={clsx(fieldClass, 'max-h-56 min-h-[96px] resize-y')}
              />
            </label>

            <div>
              <span className="mb-1.5 block text-[13px] font-medium text-sidebar-muted">{t('durationLabel')}</span>
              <div className="flex flex-wrap gap-2">
                {[...DURATIONS.map((d) => d.key), 'durationCustom' as const].map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDuration(key)}
                    aria-pressed={duration === key}
                    className={clsx(
                      'min-h-[38px] rounded-full px-3.5 text-[14px] transition-colors',
                      duration === key
                        ? 'bg-action text-white'
                        : 'bg-[#222E40] text-[#E2E8F0] hover:bg-[#2A3850]',
                    )}
                  >
                    {t(key)}
                  </button>
                ))}
              </div>
              {duration === 'durationCustom' && (
                <label className="mt-2.5 block">
                  <span className="sr-only">{t('untilLabel')}</span>
                  <input
                    type="datetime-local"
                    value={customEnd}
                    min={toLocalInput(new Date(Date.now() + 5 * 60 * 1000))}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className={clsx(fieldClass, '[color-scheme:dark]')}
                  />
                </label>
              )}
            </div>

            <div className="rounded-[14px] border border-sidebar-border p-3">
              {!pollOn ? (
                <button
                  type="button"
                  onClick={() => setPollOn(true)}
                  className="flex min-h-[40px] w-full items-center gap-2 text-left text-[15px] font-medium text-[#85B7EB]"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path d="M5 19V11M12 19V5M19 19v-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  {t('pollAdd')}
                </button>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-medium text-sidebar-muted">{t('pollLabel')}</span>
                    <button
                      type="button"
                      onClick={() => setPollOn(false)}
                      className="text-[13px] text-sidebar-muted hover:text-white"
                    >
                      {t('pollRemove')}
                    </button>
                  </div>
                  {options.map((value, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        value={value}
                        onChange={(e) =>
                          setOptions((list) => list.map((o, j) => (j === i ? e.target.value : o)))
                        }
                        maxLength={120}
                        placeholder={t('pollOption', { n: i + 1 })}
                        className={fieldClass}
                      />
                      {options.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setOptions((list) => list.filter((_, j) => j !== i))}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sidebar-muted hover:bg-white/5 hover:text-white"
                          aria-label={t('pollRemoveOption')}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                          </svg>
                        </button>
                      )}
                    </div>
                  ))}
                  {options.length < MAX_OPTIONS && (
                    <button
                      type="button"
                      onClick={() => setOptions((list) => [...list, ''])}
                      className="min-h-[36px] text-[14px] font-medium text-[#85B7EB]"
                    >
                      + {t('pollAddOption')}
                    </button>
                  )}
                  <label className="flex min-h-[40px] items-center gap-2.5 text-[14px] text-[#E2E8F0]">
                    <input
                      type="checkbox"
                      checked={pollMultiple}
                      onChange={(e) => setPollMultiple(e.target.checked)}
                      className="h-[18px] w-[18px] accent-[#3B6FA0]"
                    />
                    {t('pollMultiple')}
                  </label>
                </div>
              )}
            </div>

            <p className="text-[13px] leading-snug text-sidebar-muted">{t('hint')}</p>
            {error && (
              <p role="alert" className="text-[13px] text-rose-300">
                {error}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-sidebar-border px-4 py-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-[10px] px-4 text-[15px] text-sidebar-muted hover:bg-white/5 hover:text-white"
            >
              {tCommon('cancel')}
            </button>
            <button
              type="submit"
              disabled={create.isPending}
              className="min-h-[44px] rounded-[10px] bg-action px-5 text-[15px] font-semibold text-white hover:bg-action/90 disabled:opacity-70"
            >
              {create.isPending ? t('publishing') : t('publish')}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
