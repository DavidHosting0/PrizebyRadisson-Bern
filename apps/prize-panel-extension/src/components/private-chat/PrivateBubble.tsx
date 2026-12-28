import { useRef, useState } from 'react';
import clsx from 'clsx';
import {
  type DirectAttachmentDto,
  type DirectMessageDto,
  directFileExtension,
  formatFileSize,
} from '@housekeeping/shared';
import { Icon } from '@/components/ui/panel-ui';
import { chatUi } from '@/lib/chat-ui';
import { useI18n } from '@/i18n';
import { Ticks } from './Ticks';

type Quoted = {
  body: string;
  deleted?: boolean;
  attachment?: { kind: DirectAttachmentDto['kind']; name: string } | null;
  attachments?: DirectAttachmentDto[];
};

/** What stands in place of the text when a message only has files. */
export function useQuoteText() {
  const { m, locale } = useI18n();
  return (of: Quoted) => {
    if (of.deleted) return chatUi(locale).deletedMessage;
    const file = of.attachment ?? of.attachments?.[0];
    const text = of.body.replace(/\s+/g, ' ').trim();
    if (text || !file) return text;
    return file.kind === 'FILE' ? file.name : file.kind === 'VIDEO' ? m.direct.video : m.direct.photo;
  };
}

/** The links are signed anew with every request; the picture already loaded stays. */
function useStableUrl(url: string): string {
  const kept = useRef(url);
  if (kept.current.split('?')[0] !== url.split('?')[0]) kept.current = url;
  return kept.current;
}

function Photo({ file, single, onOpen }: { file: DirectAttachmentDto; single: boolean; onOpen: () => void }) {
  const { m } = useI18n();
  const src = useStableUrl(file.url!);
  const box = clsx('w-full bg-black/20 object-cover', single ? 'max-h-44 min-h-[72px]' : 'h-[84px]');
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={file.kind === 'VIDEO' ? m.direct.video : m.direct.photo}
      className="relative block w-full overflow-hidden rounded-[9px]"
    >
      {file.kind === 'VIDEO' ? (
        <>
          <video src={src} muted playsInline preload="metadata" className={clsx(box, 'block')} />
          <span className="absolute inset-0 m-auto flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white">
            <Icon name="play" size={16} />
          </span>
        </>
      ) : (
        <img src={src} alt="" loading="lazy" decoding="async" className={clsx(box, 'block')} />
      )}
    </button>
  );
}

function FileLine({ file }: { file: DirectAttachmentDto }) {
  const { intl } = useI18n();
  const inside = (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-white/[0.12] text-white">
        <Icon name="file" size={15} />
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 break-words text-[12px] font-medium leading-4">{file.name}</span>
        <span className="block text-[10.5px] leading-4 opacity-75">
          {[directFileExtension(file.name), formatFileSize(file.size, intl)].filter(Boolean).join(' · ')}
        </span>
      </span>
    </>
  );
  const look = 'flex items-center gap-2.5 py-0.5';
  return file.url ? (
    <a className={clsx(look, 'hover:underline')} href={file.url} target="_blank" rel="noopener noreferrer" title={file.name}>
      {inside}
    </a>
  ) : (
    <span className={look}>{inside}</span>
  );
}

/** One message with its quote, photos, files, reactions, time and ticks. */
export function PrivateBubble({
  message: msg,
  personName,
  read,
  sending,
  first,
  last,
  active,
  canReact,
  onReact,
  onOpenPhoto,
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
  canReact: boolean;
  onReact: (emoji: string) => void;
  onOpenPhoto: (photos: DirectAttachmentDto[], index: number) => void;
}) {
  const { m, locale, intl } = useI18n();
  const ui = chatUi(locale);
  const quoteText = useQuoteText();
  const [showOriginal, setShowOriginal] = useState(false);
  const photos = msg.attachments.filter((a) => a.kind !== 'FILE' && a.url);
  const files = msg.attachments.filter((a) => a.kind === 'FILE' || !a.url);
  const text = showOriginal && msg.original ? msg.original : msg.body;
  const muted = msg.mine ? 'text-[#CFE0F1]' : 'text-sidebar-muted';

  return (
    <div
      className={clsx(
        'min-w-[64px] max-w-[84%] rounded-[12px] px-2.5 py-[7px] text-[12.5px] leading-[17px]',
        msg.mine
          ? clsx('bg-action text-white', last && 'rounded-br-[4px]')
          : clsx('border border-sidebar-border bg-sidebar-hover text-[#E2E8F0]', first && 'rounded-tl-[4px]'),
        photos.length > 0 && 'w-[206px]',
        active && 'ring-2 ring-white/20',
        sending && 'opacity-70',
      )}
    >
      {msg.replyTo && (
        <div
          className={clsx(
            'mb-1.5 rounded-[7px] border-l-2 bg-black/20 px-2 py-1 text-[11.5px] leading-4',
            msg.mine ? 'border-white/60' : 'border-sky-400/60',
          )}
        >
          <p className="truncate font-medium">{msg.replyTo.mine ? m.direct.you : personName}</p>
          <p className={clsx('truncate', muted)}>{quoteText(msg.replyTo)}</p>
        </div>
      )}
      {photos.length > 0 && (
        <div className={clsx('-mx-1 -mt-0.5 mb-1.5 grid gap-1', photos.length > 1 && 'grid-cols-2')}>
          {photos.map((photo, i) => (
            <Photo key={photo.id} file={photo} single={photos.length === 1} onOpen={() => onOpenPhoto(photos, i)} />
          ))}
        </div>
      )}
      {files.map((file) => (
        <FileLine key={file.id} file={file} />
      ))}
      {msg.deleted ? (
        <span className={clsx('italic', muted)}>{ui.deletedMessage}</span>
      ) : (
        text && <span className="select-text whitespace-pre-wrap break-words">{text}</span>
      )}
      <span
        className={clsx(
          'flex items-center gap-1',
          // Without reactions the time moves up beside a short last line.
          msg.reactions.length > 0 ? 'mt-1' : 'float-right ml-2 mt-[3px]',
        )}
      >
        {msg.reactions.map((r) => (
          <button
            key={r.emoji}
            type="button"
            disabled={!canReact}
            title={r.count > 1 ? `${m.direct.you}, ${personName}` : r.me ? m.direct.you : personName}
            onClick={() => onReact(r.emoji)}
            className={clsx(
              'inline-flex h-[19px] items-center gap-0.5 rounded-full px-1.5 text-[11px] leading-none',
              r.me ? 'bg-white/25' : 'bg-black/20',
            )}
          >
            <span>{r.emoji}</span>
            {r.count > 1 && <span className="tabular-nums">{r.count}</span>}
          </button>
        ))}
        <span className={clsx('ml-auto flex items-center gap-1 pl-1 text-[10.5px] leading-[14px] tabular-nums', muted)}>
          {new Date(msg.createdAt).toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' })}
          {msg.mine && !msg.deleted && !sending && <Ticks read={read} onBlue />}
        </span>
      </span>
      {msg.original && !msg.deleted && (
        <div className="clear-both -mx-2.5 -mb-[7px] flex translate-y-0 items-center gap-1.5 border-t border-[#35445A] px-2.5 py-1 text-[10.5px] leading-4 text-sidebar-muted">
          <span className="min-w-0 flex-1 truncate">{showOriginal ? m.direct.originalText : m.direct.aiTranslated}</span>
          <button
            type="button"
            className="shrink-0 font-medium text-[#E2E8F0] hover:text-white"
            onClick={() => setShowOriginal((v) => !v)}
          >
            {showOriginal ? ui.showTranslation : ui.showOriginal}
          </button>
        </div>
      )}
      <span className="clear-both block" />
    </div>
  );
}
