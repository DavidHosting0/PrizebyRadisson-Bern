import { useState } from 'react';
import clsx from 'clsx';
import {
  type DirectAttachmentDto,
  type DirectMessageDto,
  directFileExtension,
  formatFileSize,
} from '@housekeeping/shared';
import { ChatPhotos } from '@/components/team-chat/ChatPhotos';
import { Icon } from '@/components/ui/panel-ui';
import { useAuth } from '@/lib/auth-context';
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

function FileLine({ file, mine }: { file: DirectAttachmentDto; mine: boolean }) {
  const { intl } = useI18n();
  const inside = (
    <>
      <span className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-[11px]', mine ? 'bg-white/20 text-white' : 't-sky')}>
        <Icon name="file" size={20} />
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 break-words text-[12.5px] font-medium leading-[17px]">{file.name}</span>
        <span className="block text-[11px] leading-[15px] opacity-80">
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
  personAvatarUrl,
  read,
  sending,
  first,
  last,
  active,
  canReact,
  onReact,
}: {
  message: DirectMessageDto;
  personName: string;
  personAvatarUrl?: string | null;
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
}) {
  const { m, locale, intl } = useI18n();
  const { user } = useAuth();
  const ui = chatUi(locale);
  const quoteText = useQuoteText();
  const [showOriginal, setShowOriginal] = useState(false);
  // A video this browser cannot play stays there as a file to open.
  const [noPicture, setNoPicture] = useState<string[]>([]);
  const isPhoto = (a: DirectAttachmentDto) => a.kind !== 'FILE' && !!a.url && !noPicture.includes(a.id);
  const photos = msg.attachments.filter(isPhoto);
  const files = msg.attachments.filter((a) => !isPhoto(a));
  const text = showOriginal && msg.original ? msg.original : msg.body;
  const time = new Date(msg.createdAt).toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' });
  const muted = msg.mine ? 'text-white/85' : 'text-p-muted';

  return (
    <div
      className={clsx(
        'ch-bubble min-w-[64px] !max-w-[84%]',
        msg.mine ? 'is-mine' : 'is-other',
        // The corner towards the person: at the first message of the other one, at the last of one's own.
        (msg.mine ? last : first) && 'is-head',
        photos.length > 0 && 'w-[212px]',
        active && 'is-open',
        sending && 'opacity-70',
      )}
    >
      {msg.replyTo && (
        <div className="ch-quote">
          <p className="truncate font-semibold">{msg.replyTo.mine ? m.direct.you : personName}</p>
          <p className="truncate">{quoteText(msg.replyTo)}</p>
        </div>
      )}
      <ChatPhotos
        urls={photos.map((p) => p.url!)}
        videos={photos.map((p) => p.kind === 'VIDEO')}
        author={msg.mine && user ? user : { name: personName, avatarUrl: personAvatarUrl }}
        time={time}
        // The time always stands below them.
        hasText
        ui={ui}
        onFailed={(i) => setNoPicture((prev) => [...prev, photos[i]!.id])}
      />
      {files.map((file) => (
        <FileLine key={file.id} file={file} mine={msg.mine} />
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
            className={clsx('ch-reaction', r.me && 'is-me')}
          >
            <span>{r.emoji}</span>
            {r.count > 1 && <span className="tabular-nums">{r.count}</span>}
          </button>
        ))}
        <span className="ch-time ml-auto flex items-center gap-1 pl-1">
          {time}
          {msg.mine && !msg.deleted && !sending && <Ticks read={read} onBlue />}
        </span>
      </span>
      {msg.original && !msg.deleted && (
        <div className="ch-translated">
          <Icon name="translate" size={15} />
          <span className="min-w-0 flex-1 truncate">{showOriginal ? m.direct.originalText : m.direct.aiTranslated}</span>
          <button type="button" className="shrink-0 font-semibold text-p-text hover:underline" onClick={() => setShowOriginal((v) => !v)}>
            {showOriginal ? ui.showTranslation : ui.showOriginal}
          </button>
        </div>
      )}
      <span className="clear-both block" />
    </div>
  );
}
