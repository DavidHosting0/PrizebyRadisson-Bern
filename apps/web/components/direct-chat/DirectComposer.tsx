'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import {
  DIRECT_CHAT_MAX_ATTACHMENTS,
  DIRECT_CHAT_MAX_TEXT,
  directFileExtension,
  formatFileSize,
  isTeamChatVideoFile,
} from '@housekeeping/shared';
import { DuoCamera, DuoFile, DuoSend, IconPlus, IconX } from '@/components/nav/duotone-icons';
import { MentionComposer } from '@/components/team-chat/MentionComposer';
import { CHAT_MEDIA_ACCEPT } from '@/lib/chat-media';
import { useLocale } from '@/lib/locale-context';
import { Quote } from './DirectBubble';
import type { Draft, DraftFile } from './drafts';

/** Message field of a private chat: text, photos, videos and files. */
export function DirectComposer({
  draft,
  replyName,
  tablet,
  onChange,
  onAddFiles,
  onSend,
  onFocusChange,
}: {
  draft: Draft;
  /** Who wrote the quoted message. */
  replyName: string;
  tablet: boolean;
  onChange: (change: Partial<Draft>) => void;
  onAddFiles: (files: File[]) => void;
  onSend: () => void;
  onFocusChange: (focused: boolean) => void;
}) {
  const t = useTranslations('directChat');
  const tChat = useTranslations('chat');
  const tCommon = useTranslations('common');
  const [plusOpen, setPlusOpen] = useState(false);
  const plusRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const empty = !draft.text.trim() && draft.files.length === 0;

  useEffect(() => {
    if (!plusOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!plusRef.current?.contains(e.target as Node)) setPlusOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlusOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [plusOpen]);

  useEffect(
    () => () => {
      if (blurTimer.current) clearTimeout(blurTimer.current);
    },
    [],
  );

  // Whoever answers wants to type at once.
  const replyId = draft.replyTo?.id;
  useEffect(() => {
    if (replyId) formRef.current?.querySelector('textarea')?.focus();
  }, [replyId]);

  const submit = () => {
    if (!empty) onSend();
  };
  const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault();
  const pick = (input: typeof mediaInput) => () => {
    setPlusOpen(false);
    input.current?.click();
  };

  return (
    <form
      ref={formRef}
      className="ch-dock shrink-0"
      data-chat-composer-dock
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        submit();
      }}
      onPaste={(e) => {
        const files = Array.from(e.clipboardData.files);
        if (files.length === 0) return;
        e.preventDefault();
        onAddFiles(files);
      }}
    >
      <div className="ch-box">
        {draft.replyTo && (
          <div className="ch-replying">
            <Quote of={draft.replyTo} name={tChat('replyingToName', { name: replyName })} className="flex-1" />
            <button type="button" className="ch-quiet" onMouseDown={keepFocus} onClick={() => onChange({ replyTo: null })}>
              {tCommon('cancel')}
            </button>
          </div>
        )}
        {draft.files.length > 0 && (
          <div className="ch-pending">
            <div className="ch-pending-list">
              {draft.files.map((file) => (
                <PendingFile
                  key={file.id}
                  file={file}
                  onRemove={() => onChange({ files: draft.files.filter((f) => f.id !== file.id) })}
                />
              ))}
            </div>
          </div>
        )}
        {[
          { ref: mediaInput, accept: CHAT_MEDIA_ACCEPT },
          { ref: fileInput, accept: undefined },
        ].map(({ ref, accept }, i) => (
          <input
            key={i}
            ref={ref}
            type="file"
            accept={accept}
            multiple
            className="hidden"
            onChange={(e) => {
              onAddFiles(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
        ))}
        <div className="ch-row">
          <div ref={plusRef} className="relative shrink-0">
            <button
              type="button"
              className="ch-tool is-plus"
              onMouseDown={keepFocus}
              onClick={() => setPlusOpen((open) => !open)}
              aria-label={tChat('composerActions')}
              aria-haspopup="menu"
              aria-expanded={plusOpen}
              disabled={draft.files.length >= DIRECT_CHAT_MAX_ATTACHMENTS}
            >
              <IconPlus className={clsx('transition-transform duration-200 ease-out', plusOpen && 'rotate-45')} />
            </button>
            {plusOpen && (
              <div role="menu" className="ch-pop ch-plus-menu">
                <button type="button" role="menuitem" className="ch-item" onClick={pick(mediaInput)}>
                  <DuoCamera />
                  {t('addMedia')}
                </button>
                <button type="button" role="menuitem" className="ch-item" onClick={pick(fileInput)}>
                  <DuoFile />
                  {t('addFile')}
                </button>
              </div>
            )}
          </div>
          <MentionComposer
            value={draft.text}
            onChange={(text) => onChange({ text })}
            placeholder={draft.replyTo ? tChat('placeholderReply') : tChat('placeholderMessage')}
            maxLength={DIRECT_CHAT_MAX_TEXT}
            density={tablet ? 'tablet' : 'default'}
            onFocus={() => {
              if (blurTimer.current) clearTimeout(blurTimer.current);
              onFocusChange(true);
            }}
            onBlur={() => {
              blurTimer.current = setTimeout(() => onFocusChange(false), 180);
            }}
            onSubmitShortcut={submit}
          />
          <button type="submit" className="ch-send" disabled={empty} onMouseDown={keepFocus} aria-label={tChat('sendMessage')}>
            <DuoSend className="fo-icon" />
          </button>
        </div>
      </div>
    </form>
  );
}

function PendingFile({ file, onRemove }: { file: DraftFile; onRemove: () => void }) {
  const t = useTranslations('directChat');
  const { locale } = useLocale();
  const { name, size } = file.file;
  return (
    <div className={clsx('ch-pending-item', !file.preview && 'is-file')} title={name}>
      {file.preview ? (
        isTeamChatVideoFile(file.file) ? (
          <video src={file.preview} muted playsInline preload="metadata" className="h-full w-full object-cover" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- local preview
          <img src={file.preview} alt="" className="h-full w-full object-cover" />
        )
      ) : (
        <>
          <span className="ch-tile">
            <DuoFile className="fo-icon" />
          </span>
          <span className="dm-file-text">
            <b>{name}</b>
            <small>{[directFileExtension(name), formatFileSize(size, locale)].filter(Boolean).join(' · ')}</small>
          </span>
        </>
      )}
      <button type="button" className="ch-pending-off" onClick={onRemove} aria-label={t('removeFile', { name })}>
        <IconX className="h-2.5 w-2.5" />
      </button>
    </div>
  );
}
