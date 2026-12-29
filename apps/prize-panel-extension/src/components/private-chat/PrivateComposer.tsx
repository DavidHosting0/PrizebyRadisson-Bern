import { type FormEvent, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { DIRECT_CHAT_MAX_ATTACHMENTS, DIRECT_CHAT_MAX_TEXT, directFileExtension, formatFileSize } from '@housekeeping/shared';
import { CHAT_PHOTO_ACCEPT } from '@/components/team-chat/ChatCreate';
import { composeBox, Icon, SendButton } from '@/components/ui/panel-ui';
import { interpolate, useI18n } from '@/i18n';
import { useQuoteText } from './PrivateBubble';
import type { Draft, DraftFile } from './drafts';
import { PopMenu } from './PopMenu';

/** Message field of a private chat: text, photos and files, also pasted ones. */
export function PrivateComposer({
  draft,
  replyName,
  onChange,
  onAddFiles,
  onSend,
}: {
  draft: Draft;
  /** Who wrote the quoted message. */
  replyName: string;
  onChange: (change: Partial<Draft>) => void;
  onAddFiles: (files: File[]) => void;
  onSend: () => void;
}) {
  const { m } = useI18n();
  const quoteText = useQuoteText();
  const [plus, setPlus] = useState<{ x: number; y: number } | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const empty = !draft.text.trim() && draft.files.length === 0;

  // Whoever opens a chat, answers or adds a file wants to type at once.
  const replyId = draft.replyTo?.id;
  useEffect(() => field.current?.focus({ preventScroll: true }), [replyId, draft.files.length]);

  const submit = () => {
    if (!empty) onSend();
  };
  const pick = (input: typeof mediaInput) => () => {
    setPlus(null);
    input.current?.click();
  };

  return (
    <form
      className={composeBox}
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
      {draft.replyTo && (
        <div className="flex items-start gap-1.5 px-1 pb-1.5 pt-1">
          <div className="ch-quote !m-0 min-w-0 flex-1">
            <p className="truncate font-semibold">{interpolate(m.direct.replyingToName, { name: replyName })}</p>
            <p className="truncate">{quoteText(draft.replyTo)}</p>
          </div>
          <button
            type="button"
            onClick={() => onChange({ replyTo: null })}
            aria-label={m.common.cancel}
            title={m.common.cancel}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] text-p-muted hover:bg-p-hover hover:text-p-text"
          >
            <Icon name="x" size={13} />
          </button>
        </div>
      )}
      {draft.files.length > 0 && (
        <div className="flex max-h-[118px] px-0.5 pb-1.5 pt-0.5 flex-wrap gap-1.5 overflow-y-auto">
          {draft.files.map((file) => (
            <PendingFile
              key={file.id}
              file={file}
              onRemove={() => onChange({ files: draft.files.filter((f) => f.id !== file.id) })}
            />
          ))}
        </div>
      )}
      {[
        { ref: mediaInput, accept: `${CHAT_PHOTO_ACCEPT},video/mp4,video/webm,video/quicktime` },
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
      <div className="flex items-end gap-1">
        <button
          type="button"
          onClick={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            // Two entries stand above the button.
            setPlus({ x: box.left, y: box.top - 86 });
          }}
          disabled={draft.files.length >= DIRECT_CHAT_MAX_ATTACHMENTS}
          aria-label={m.direct.addFile}
          title={m.direct.addFile}
          aria-haspopup="menu"
          aria-expanded={!!plus}
          className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-[11px] transition disabled:opacity-40', plus ? 'bg-p-strong text-p-on-strong' : 'bg-p-tile text-[color:var(--p-icon)] hover:bg-p-hover')}
        >
          <Icon name="plus" size={15} className={clsx('transition-transform', plus && 'rotate-45')} />
        </button>
        <textarea
          ref={field}
          rows={1}
          value={draft.text}
          onChange={(e) => onChange({ text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            submit();
          }}
          placeholder={draft.replyTo ? m.direct.placeholderReply : m.direct.placeholderMessage}
          aria-label={m.direct.placeholderMessage}
          maxLength={DIRECT_CHAT_MAX_TEXT}
          autoComplete="off"
          className="ch-input min-w-0 flex-1"
        />
        <SendButton label={m.panel.send} disabled={empty} />
      </div>
      {plus && (
        <PopMenu
          x={plus.x}
          y={plus.y}
          onClose={() => setPlus(null)}
          items={[
            { icon: 'photo', label: m.direct.addMedia, onClick: pick(mediaInput) },
            { icon: 'file', label: m.direct.addFile, onClick: pick(fileInput) },
          ]}
        />
      )}
    </form>
  );
}

function PendingFile({ file, onRemove }: { file: DraftFile; onRemove: () => void }) {
  const { m, intl } = useI18n();
  const { name, size } = file.file;
  return (
    <div
      title={name}
      className={clsx(
        'relative h-[50px] overflow-hidden rounded-[12px] border border-p-line bg-p-field',
        file.preview ? 'w-[50px]' : 'flex w-full items-center gap-2.5 pl-2 pr-8',
      )}
    >
      {file.preview ? (
        <img src={file.preview} alt="" className="h-full w-full object-cover" />
      ) : (
        <>
          <span className="t-sky grid h-8 w-8 shrink-0 place-items-center rounded-[10px]">
            <Icon name="file" size={18} />
          </span>
          <span className="min-w-0 leading-4">
            <span className="block truncate text-[12px] font-medium text-p-text">{name}</span>
            <span className="block text-[10.5px] text-p-muted">
              {[directFileExtension(name), formatFileSize(size, intl)].filter(Boolean).join(' · ')}
            </span>
          </span>
        </>
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={interpolate(m.direct.removeFile, { name })}
        className="absolute right-1 top-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-black/60 text-white hover:bg-black"
      >
        <Icon name="x" size={10} />
      </button>
    </div>
  );
}
