import { type FormEvent, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { DIRECT_CHAT_MAX_ATTACHMENTS, DIRECT_CHAT_MAX_TEXT, directFileExtension, formatFileSize } from '@housekeeping/shared';
import { CHAT_PHOTO_ACCEPT } from '@/components/team-chat/ChatCreate';
import { Icon, SendButton } from '@/components/ui/panel-ui';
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
      className="shrink-0 border-t border-[#243044] px-2.5 pb-2.5 pt-2"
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
        <div className="mb-2 flex items-start gap-2">
          <div className="min-w-0 flex-1 border-l-2 border-action pl-2 text-[11.5px] leading-4">
            <p className="truncate font-medium text-sky-300">
              {interpolate(m.direct.replyingToName, { name: replyName })}
            </p>
            <p className="truncate text-sidebar-muted">{quoteText(draft.replyTo)}</p>
          </div>
          <button
            type="button"
            onClick={() => onChange({ replyTo: null })}
            aria-label={m.common.cancel}
            title={m.common.cancel}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-sidebar-muted hover:bg-white/10 hover:text-white"
          >
            <Icon name="x" size={13} />
          </button>
        </div>
      )}
      {draft.files.length > 0 && (
        <div className="mb-2 flex max-h-[112px] flex-wrap gap-1.5 overflow-y-auto">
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
      <div className="flex items-end gap-1.5">
        <button
          type="button"
          onClick={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            // Two entries stand above the button.
            setPlus({ x: box.left, y: box.top - 78 });
          }}
          disabled={draft.files.length >= DIRECT_CHAT_MAX_ATTACHMENTS}
          aria-label={m.direct.addFile}
          title={m.direct.addFile}
          aria-haspopup="menu"
          aria-expanded={!!plus}
          className={clsx(
            'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-40',
            plus ? 'bg-[#22344A] text-white' : 'text-sidebar-muted hover:bg-white/[0.06] hover:text-white',
          )}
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
          className="block max-h-[92px] min-h-[36px] min-w-0 flex-1 resize-none rounded-[18px] border border-white/[0.1] bg-white/[0.05] px-3.5 py-[8px] text-[12px] leading-[18px] text-white [field-sizing:content] placeholder:text-sidebar-muted/80 focus:border-sky-400/45 focus:outline-none focus:ring-1 focus:ring-sky-400/25"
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
        'relative h-[50px] overflow-hidden rounded-[10px] border border-sidebar-border bg-white/[0.05]',
        file.preview ? 'w-[50px]' : 'flex w-full items-center gap-2.5 pl-2 pr-8',
      )}
    >
      {file.preview ? (
        <img src={file.preview} alt="" className="h-full w-full object-cover" />
      ) : (
        <>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#22344A] text-[#9CC3E6]">
            <Icon name="file" size={15} />
          </span>
          <span className="min-w-0 leading-4">
            <span className="block truncate text-[12px] font-medium text-[#E8EDF4]">{name}</span>
            <span className="block text-[10.5px] text-sidebar-muted">
              {[directFileExtension(name), formatFileSize(size, intl)].filter(Boolean).join(' · ')}
            </span>
          </span>
        </>
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={interpolate(m.direct.removeFile, { name })}
        className="absolute right-1 top-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-black/65 text-white hover:bg-black"
      >
        <Icon name="x" size={10} />
      </button>
    </div>
  );
}
