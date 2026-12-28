'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { type DirectAttachmentDto, type DirectMessageDto, directFileExtension, formatFileSize } from '@housekeeping/shared';
import { DuoFile, DuoTranslate } from '@/components/nav/duotone-icons';
import { formatClock, truncateBody } from '@/components/team-chat/chat-helpers';
import { ChatPhotoAlbum } from '@/components/team-chat/ChatPhotoAlbum';
import { MentionText } from '@/components/team-chat/MentionText';
import { useLocale } from '@/lib/locale-context';
import { Ticks } from './Ticks';

type Quoted = {
  body: string;
  deleted?: boolean;
  attachment?: { kind: DirectAttachmentDto['kind']; name: string } | null;
  attachments?: DirectAttachmentDto[];
};

/** The message that is answered, above the answer and above the message field. */
export function Quote({ of, name, className }: { of: Quoted; name: string; className?: string }) {
  const t = useTranslations('directChat');
  const tChat = useTranslations('chat');
  const file = of.attachment ?? of.attachments?.[0];
  const fallback = !file ? '' : file.kind === 'FILE' ? file.name : t(file.kind === 'VIDEO' ? 'video' : 'photo');
  return (
    <div className={clsx('ch-quote', className)}>
      <b className="truncate">{name}</b>
      <p className="truncate">{of.deleted ? tChat('deletedMessage') : truncateBody(of.body, 160) || fallback}</p>
    </div>
  );
}

function FileRow({ file }: { file: DirectAttachmentDto }) {
  const { locale } = useLocale();
  const inside = (
    <>
      <span className="ch-tile">
        <DuoFile className="fo-icon" />
      </span>
      <span className="dm-file-text">
        <b>{file.name}</b>
        <small>{[directFileExtension(file.name), formatFileSize(file.size, locale)].filter(Boolean).join(' · ')}</small>
      </span>
    </>
  );
  return file.url ? (
    <a className="dm-file" href={file.url} target="_blank" rel="noopener noreferrer" title={file.name}>
      {inside}
    </a>
  ) : (
    <span className="dm-file">{inside}</span>
  );
}

export type OpenPhotos = (photos: DirectAttachmentDto[], index: number, from: HTMLElement) => void;

/** One message with its quote, photos, files, reactions, time and ticks. */
export function DirectBubble({
  message: m,
  personName,
  read,
  sending,
  first,
  last,
  active,
  tablet,
  canReact,
  onReact,
  onOpenPhotos,
}: {
  message: DirectMessageDto;
  personName: string;
  read: boolean;
  /** Not on the server yet. */
  sending: boolean;
  /** First and last of several messages in a row by the same person. */
  first: boolean;
  last: boolean;
  /** Its menu is open. */
  active: boolean;
  tablet: boolean;
  canReact: boolean;
  onReact: (emoji: string) => void;
  onOpenPhotos: OpenPhotos;
}) {
  const t = useTranslations('directChat');
  const tChat = useTranslations('chat');
  const [showOriginal, setShowOriginal] = useState(false);
  const photos = m.attachments.filter((a) => a.kind !== 'FILE' && a.url);
  const files = m.attachments.filter((a) => a.kind === 'FILE' || !a.url);
  const text = showOriginal && m.original ? m.original : m.body;

  return (
    <div
      className={clsx(
        'relative select-none ch-bubble',
        m.mine ? 'is-mine' : 'is-other',
        m.mine ? last && 'is-tail' : first && 'is-head',
        active && 'ring-2 ring-action/35',
        sending && 'opacity-70',
      )}
    >
      {m.replyTo && <Quote of={m.replyTo} name={m.replyTo.mine ? tChat('you') : personName} />}
      {photos.length > 0 && (
        <ChatPhotoAlbum
          urls={photos.map((p) => p.url!)}
          alt={tChat('photoAlt')}
          hasText={!!text || files.length > 0}
          moreLabel={(n) => tChat('morePhotos', { count: n })}
          onOpen={(index, from) => onOpenPhotos(photos, index, from)}
        />
      )}
      {files.map((file) => (
        <FileRow key={file.id} file={file} />
      ))}
      {m.deleted ? (
        <span className="dm-deleted">{tChat('deletedMessage')}</span>
      ) : (
        text && <MentionText body={text} className={clsx('leading-snug', tablet ? 'text-[17px]' : 'text-[15px]')} />
      )}
      <div className={clsx('ch-foot', m.reactions.length > 0 && 'has-reactions')}>
        {m.reactions.map((r) => (
          <button
            key={r.emoji}
            type="button"
            className={clsx('ch-reaction', r.me && 'is-me')}
            disabled={!canReact}
            aria-label={tChat('reactedByNames', {
              emoji: r.emoji,
              names: r.count > 1 ? `${tChat('you')}, ${personName}` : r.me ? tChat('you') : personName,
            })}
            onClick={() => onReact(r.emoji)}
          >
            <span>{r.emoji}</span>
            {r.count > 1 && <span className="tabular-nums">{r.count}</span>}
          </button>
        ))}
        <span className="ch-time">
          {formatClock(m.createdAt)}
          {m.mine && !m.deleted && !sending && <Ticks read={read} />}
        </span>
      </div>
      {m.original && !m.deleted && (
        <div className="ch-translated">
          <DuoTranslate className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{showOriginal ? tChat('originalText') : tChat('aiTranslated')}</span>
          <button type="button" onClick={() => setShowOriginal((v) => !v)}>
            {showOriginal ? tChat('showTranslation') : tChat('showOriginal')}
          </button>
        </div>
      )}
      {sending && <span className="sr-only">{t('sending')}</span>}
    </div>
  );
}
