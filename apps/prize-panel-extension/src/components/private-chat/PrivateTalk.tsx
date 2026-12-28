import { useQueryClient } from '@tanstack/react-query';
import { type DragEvent, useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import {
  DIRECT_CHAT_MAX_ATTACHMENTS,
  type DirectAttachmentDto,
  type DirectFileReject,
  type DirectMessageDto,
  rejectDirectChatFile,
} from '@housekeeping/shared';
import { Avatar } from '@/components/Avatar';
import { titleLabel } from '@/components/team-chat/ChatFeed';
import { ConfirmDelete } from '@/components/team-chat/ConfirmDelete';
import { MessageMenu } from '@/components/team-chat/MessageMenu';
import { AreaHeader, HeaderButton, Icon, Notice } from '@/components/ui/panel-ui';
import { usePermission } from '@/lib/auth-context';
import { copyText } from '@/lib/bt-code-cache';
import { chatUi, dayLabel } from '@/lib/chat-ui';
import {
  deleteDirectMessage,
  isDirectPhoto,
  reactToDirectMessage,
  sendDirectMessage,
  useDirectChats,
  useDirectMessages,
  useReadDirectChat,
} from '@/lib/direct-chats';
import { usePanelSeen } from '@/lib/panel-seen';
import { interpolate, useI18n } from '@/i18n';
import { DirectChatMenu, type DirectMenuAt } from './DirectChatMenu';
import { type Draft, draftFile, drafts, EMPTY_DRAFT } from './drafts';
import { MediaView } from './MediaView';
import { PrivateBubble } from './PrivateBubble';
import { PrivateComposer } from './PrivateComposer';

const LOAD_OLDER_PX = 300;
/** Messages in a row belong together when they are at most this far apart. */
const TOGETHER_MS = 5 * 60_000;
const NOTICE_MS = 4_000;

const sameDay = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString();

/** The private chat with one person. */
export function PrivateTalk({ personId, onBack }: { personId: string; onBack: () => void }) {
  const { m, locale } = useI18n();
  const ui = chatUi(locale);
  const qc = useQueryClient();
  const seen = usePanelSeen();
  const canPost = usePermission('TEAM_CHAT_POST');
  const { data: chats } = useDirectChats('chat');
  const chat = chats?.find((c) => c.person.id === personId);
  const name = chat?.person.name ?? '';
  const canWrite = canPost && !!chat?.canWrite;
  const { data, isPending, isError, refetch, loadOlder, loadingOlder } = useDirectMessages(personId, seen);
  const messages = data?.messages ?? [];
  const otherReadAt = data?.otherReadAt ?? '';

  const [draft, setDraftState] = useState<Draft>(() => drafts.get(personId) ?? EMPTY_DRAFT);
  const updateDraft = useCallback(
    (update: (old: Draft) => Draft) => {
      const next = update(drafts.get(personId) ?? EMPTY_DRAFT);
      drafts.set(personId, next);
      setDraftState(next);
    },
    [personId],
  );
  const setDraft = (change: Partial<Draft>) => updateDraft((old) => ({ ...old, ...change }));

  /** Own messages on their way to the server. */
  const [outbox, setOutbox] = useState<DirectMessageDto[]>([]);
  const [menu, setMenu] = useState<{ message: DirectMessageDto; x: number; y: number } | null>(null);
  const [chatMenu, setChatMenu] = useState<DirectMenuAt | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; busy: boolean } | null>(null);
  const [media, setMedia] = useState<{ photos: DirectAttachmentDto[]; index: number } | null>(null);
  const [dropping, setDropping] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(id);
  }, [notice]);

  /* Reading: what is open in front of the person counts as read. */
  const markRead = useReadDirectChat();
  const newestId = messages[messages.length - 1]?.id;
  useEffect(() => {
    if (seen && newestId) void markRead(personId, newestId);
  }, [seen, newestId, personId, markRead]);

  /* Scrolling: the list is laid out from the bottom, so 0 is the newest message. */
  const scroller = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const [unseen, setUnseen] = useState(false);
  const toLatest = (behavior: ScrollBehavior = 'auto') => scroller.current?.scrollTo({ top: 0, behavior });
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const isAway = el.scrollTop < -80;
    setAway(isAway);
    if (!isAway) setUnseen(false);
    if (el.scrollHeight - el.clientHeight + el.scrollTop < LOAD_OLDER_PX) void loadOlder();
  };
  const previousNewest = useRef<string>();
  useEffect(() => {
    const before = previousNewest.current;
    previousNewest.current = newestId;
    if (before && newestId && before !== newestId && (scroller.current?.scrollTop ?? 0) < -80) setUnseen(true);
  }, [newestId]);

  const rejected = (reason: DirectFileReject) =>
    reason === 'tooLarge'
      ? m.direct.fileTooLarge
      : reason === 'empty'
        ? m.direct.fileEmpty
        : m.direct.fileNotAllowed;

  const addFiles = (files: File[]) => {
    const room = DIRECT_CHAT_MAX_ATTACHMENTS - draft.files.length;
    let reason: string | null = null;
    const accepted = files.filter((file) => {
      // Photos get smaller before they are sent.
      const reject = isDirectPhoto(file) ? null : rejectDirectChatFile(file);
      if (reject) reason = rejected(reject);
      return !reject;
    });
    if (accepted.length > room) reason = interpolate(m.direct.tooManyFiles, { max: DIRECT_CHAT_MAX_ATTACHMENTS });
    if (reason) setNotice(reason);
    if (accepted.length > 0) setDraft({ files: [...draft.files, ...accepted.slice(0, room).map(draftFile)] });
  };

  const send = async () => {
    const { text, files, replyTo } = draft;
    const body = text.trim();
    const temp: DirectMessageDto = {
      id: `temp-${Date.now()}`,
      mine: true,
      body,
      original: null,
      createdAt: new Date().toISOString(),
      deleted: false,
      attachments: files.map(({ id, file, preview }) => ({
        id,
        kind: preview ? 'IMAGE' : 'FILE',
        name: file.name,
        size: file.size,
        url: preview,
      })),
      replyTo: replyTo && {
        id: replyTo.id,
        mine: replyTo.mine,
        body: replyTo.body,
        deleted: false,
        attachment: replyTo.attachments[0] ?? null,
      },
      reactions: [],
    };
    updateDraft(() => EMPTY_DRAFT);
    setOutbox((old) => [...old, temp]);
    toLatest();
    try {
      await sendDirectMessage(
        qc,
        personId,
        { body, replyToId: replyTo?.id, files: files.map((f) => f.file) },
        { rejected, failed: m.direct.uploadFailed },
      );
      for (const { preview } of files) if (preview) URL.revokeObjectURL(preview);
    } catch (e) {
      // Nothing is lost: it stands in the message field again, before what was typed since.
      updateDraft((now) => ({
        text: [text, now.text].filter(Boolean).join('\n'),
        files: [...files, ...now.files],
        replyTo: now.replyTo ?? replyTo,
      }));
      // Answers of the server are not meant for people.
      const own = e instanceof Error && [m.direct.uploadFailed, m.direct.fileTooLarge].includes(e.message);
      setNotice(own ? e.message : m.direct.sendFailed);
    }
    setOutbox((old) => old.filter((msg) => msg !== temp));
  };

  const react = async (messageId: string, emoji: string) => {
    setMenu(null);
    try {
      await reactToDirectMessage(personId, messageId, emoji);
      void refetch();
    } catch {
      setNotice(m.direct.notDone);
    }
  };
  const remove = async () => {
    if (!deleting) return;
    setDeleting({ ...deleting, busy: true });
    try {
      await deleteDirectMessage(personId, deleting.id);
      void refetch();
    } catch {
      setNotice(m.direct.deleteFailed);
    }
    setDeleting(null);
  };

  const onDrag = (e: DragEvent) => {
    if (!canWrite || !e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    if (e.type === 'dragover') setDropping(true);
    else if (e.type === 'drop') {
      setDropping(false);
      addFiles(Array.from(e.dataTransfer.files));
    } else if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
  };

  const all = [...messages, ...outbox];
  const together = (a?: DirectMessageDto, b?: DirectMessageDto) =>
    !!a &&
    !!b &&
    a.mine === b.mine &&
    sameDay(a.createdAt, b.createdAt) &&
    Date.parse(b.createdAt) - Date.parse(a.createdAt) < TOGETHER_MS;

  return (
    <section
      aria-label={name}
      className="absolute inset-0 z-10 flex flex-col bg-sidebar"
      onDragOver={onDrag}
      onDragLeave={onDrag}
      onDrop={onDrag}
    >
      <AreaHeader
        title={name}
        sub={chat && titleLabel(chat.person.titlePrefix)}
        lead={chat && <Avatar name={name} url={chat.person.avatarUrl} size={28} />}
        onBack={onBack}
        actions={
          chat && (
            <HeaderButton
              label={m.direct.options}
              onClick={() => setChatMenu({ chat, x: window.innerWidth, y: 42 })}
            >
              <Icon name="more" size={16} />
            </HeaderButton>
          )
        }
      />

      <div
        ref={scroller}
        onScroll={onScroll}
        className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-2.5 py-2"
      >
        <div>
          {isPending && <p className="py-4 text-center text-[11px] text-sidebar-muted">{ui.loading}</p>}
          {isError && !data && <p className="py-4 text-center text-[11px] text-sidebar-muted">{m.direct.loadError}</p>}
          {data && all.length === 0 && (
            <div className="space-y-1 px-4 py-8 text-center text-[12px] text-sidebar-muted">
              <p>{m.direct.noMessages}</p>
              {name && <p>{interpolate(m.direct.onlyYouTwo, { name })}</p>}
            </div>
          )}
          {loadingOlder && <p className="pb-1 text-center text-[10.5px] text-sidebar-muted">{ui.loading}</p>}
          <ul>
            {all.map((msg, i) => {
              const newDay = i === 0 || !sameDay(all[i - 1]!.createdAt, msg.createdAt);
              const first = !together(all[i - 1], msg);
              const sending = msg.id.startsWith('temp-');
              return (
                <li key={msg.id} data-message={msg.id}>
                  {newDay && (
                    <div className="flex items-center gap-2.5 py-2 text-[10.5px] text-sidebar-muted before:h-px before:flex-1 before:bg-sidebar-border after:h-px after:flex-1 after:bg-sidebar-border">
                      {dayLabel(msg.createdAt, locale)}
                    </div>
                  )}
                  <div
                    className={clsx('flex', msg.mine && 'justify-end', !newDay && (first ? 'mt-2.5' : 'mt-[3px]'))}
                    onContextMenu={(e) => {
                      if (msg.deleted || sending || (e.target as Element).closest('a')) return;
                      e.preventDefault();
                      setMenu({ message: msg, x: e.clientX, y: e.clientY });
                    }}
                    onClick={(e) => {
                      // As in the team chat a click opens the menu, but not while text is marked.
                      if (msg.deleted || sending || (e.target as Element).closest('a,button')) return;
                      if (e.target === e.currentTarget || window.getSelection()?.toString()) return;
                      setMenu({ message: msg, x: e.clientX, y: e.clientY });
                    }}
                  >
                    <PrivateBubble
                      message={msg}
                      personName={name}
                      read={otherReadAt >= msg.createdAt}
                      sending={sending}
                      first={first}
                      last={!together(msg, all[i + 1])}
                      active={menu?.message.id === msg.id}
                      canReact={canWrite}
                      onReact={(emoji) => void react(msg.id, emoji)}
                      onOpenPhoto={(photos, index) => setMedia({ photos, index })}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="relative shrink-0">
        {away && (
          <button
            type="button"
            onClick={() => toLatest('smooth')}
            className="absolute bottom-full left-1/2 mb-2 inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#3A4A62] bg-[#28364B] px-3 py-1 text-[11px] font-medium text-white shadow-lift hover:bg-[#304058]"
          >
            <Icon name="chevronDown" size={12} />
            {unseen ? m.direct.newMessages : m.direct.jumpToLatest}
          </button>
        )}
        {notice && <Notice kind="warning" raised>{notice}</Notice>}
        {canWrite ? (
          <PrivateComposer
            draft={draft}
            replyName={draft.replyTo?.mine ? m.direct.you : name}
            onChange={setDraft}
            onAddFiles={addFiles}
            onSend={() => void send()}
          />
        ) : (
          chat &&
          canPost && (
            <p className="border-t border-[#243044] px-4 py-3 text-center text-[11.5px] text-sidebar-muted">
              {interpolate(m.direct.noAccount, { name })}
            </p>
          )
        )}
      </div>

      {dropping && (
        <div className="pointer-events-none absolute inset-x-2 bottom-2 top-[54px] z-20 flex items-center justify-center rounded-xl border-2 border-dashed border-[#4A7FB2] bg-[#1A2332]/90 text-[12px] font-medium text-[#CFE0F1]">
          {m.direct.dropHere}
        </div>
      )}
      {chatMenu && <DirectChatMenu at={chatMenu} onClose={() => setChatMenu(null)} onMarked={onBack} />}
      <MessageMenu
        open={!!menu}
        x={menu?.x ?? 0}
        y={menu?.y ?? 0}
        canReact={canWrite}
        canDelete={canPost && !!menu?.message.mine}
        ui={ui}
        onReact={(emoji) => menu && void react(menu.message.id, emoji)}
        onReply={
          canWrite
            ? () => {
                if (menu) setDraft({ replyTo: menu.message });
                setMenu(null);
              }
            : undefined
        }
        copy={
          menu?.message.body
            ? {
                label: m.direct.copy,
                onCopy: () => {
                  copyText(menu.message.body);
                  setMenu(null);
                },
              }
            : undefined
        }
        onDelete={() => {
          if (menu) setDeleting({ id: menu.message.id, busy: false });
          setMenu(null);
        }}
        onClose={() => setMenu(null)}
      />
      {deleting && (
        <ConfirmDelete
          text={`${ui.deleteConfirm} ${m.direct.deleteForBoth}`}
          ui={ui}
          busy={deleting.busy}
          onCancel={() => setDeleting(null)}
          onDelete={() => void remove()}
        />
      )}
      {media && <MediaView {...media} onClose={() => setMedia(null)} />}
    </section>
  );
}
