'use client';

import { useQueryClient } from '@tanstack/react-query';
import { type DragEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import {
  DIRECT_CHAT_MAX_ATTACHMENTS,
  type DirectFileReject,
  type DirectMessageDto,
  rejectDirectChatFile,
} from '@housekeeping/shared';
import { DuoBellOff, IconBack, IconMore } from '@/components/nav/duotone-icons';
import { ChatPhotoLightbox } from '@/components/team-chat/ChatPhotoAlbum';
import {
  distanceFromOldest,
  formatClock,
  formatDayLabel,
  hasTouchKeyboard,
  isNearLatest,
  isOnMarkedText,
  sameDay,
} from '@/components/team-chat/chat-helpers';
import { MessageContextMenu, MessageMenuScrim } from '@/components/team-chat/MessageContextMenu';
import { useMessageTouch } from '@/components/team-chat/useMessageTouch';
import { useToast } from '@/components/toast/ToastProvider';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { usePermission } from '@/lib/auth-context';
import {
  deleteDirectMessage,
  isDirectMedia,
  reactToDirectMessage,
  sendDirectMessage,
  useDirectChats,
  useDirectMessages,
  useReadDirectChat,
} from '@/lib/direct-chats';
import { useVisualViewportBox } from '@/lib/hooks/useVisualViewportBox';
import { userTitlePrefixLabel } from '@/lib/userTitlePrefix';
import { DirectBubble, type OpenPhotos } from './DirectBubble';
import { DirectChatMenu, type DirectMenuAt } from './DirectChatMenu';
import { DirectComposer } from './DirectComposer';
import { type Draft, draftFile, drafts, EMPTY_DRAFT } from './drafts';

const LOAD_OLDER_PX = 480;
/** Messages in a row belong together when they are at most this far apart. */
const TOGETHER_MS = 5 * 60_000;

type Lightbox = { photos: Parameters<OpenPhotos>[0]; index: number; from: HTMLElement; message: DirectMessageDto };

/** Whether the page is in front of the person. */
function usePageVisible() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const sync = () => setVisible(document.visibilityState === 'visible');
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  return visible;
}

/** The private chat with one person. */
export function DirectChatView({
  personId,
  over,
  tablet,
  onClose,
}: {
  personId: string;
  /** Covers the list and has a way back; otherwise it stands beside the list. */
  over: boolean;
  tablet: boolean;
  onClose: () => void;
}) {
  const t = useTranslations('directChat');
  const tChat = useTranslations('chat');
  const tCommon = useTranslations('common');
  const toast = useToast();
  const qc = useQueryClient();
  const canPost = usePermission('TEAM_CHAT_POST');
  const { data: chats } = useDirectChats();
  const chat = chats?.find((c) => c.person.id === personId);
  const name = chat?.person.name ?? '';
  const canWrite = canPost && !!chat?.canWrite;
  const messagesQuery = useDirectMessages(personId);
  const { data, hasNextPage, isFetchingNextPage, fetchNextPage } = messagesQuery;
  const messages = useMemo(() => [...(data?.pages ?? [])].reverse().flatMap((page) => page.messages), [data]);
  const otherReadAt = data?.pages[0]?.otherReadAt ?? '';

  const [draft, setDraftState] = useState<Draft>(() => drafts.get(personId) ?? EMPTY_DRAFT);
  const setDraft = useCallback(
    (change: Partial<Draft>) =>
      setDraftState((old) => {
        const next = { ...old, ...change };
        drafts.set(personId, next);
        return next;
      }),
    [personId],
  );
  /** Own messages on their way to the server. */
  const [outbox, setOutbox] = useState<DirectMessageDto[]>([]);
  const [menu, setMenu] = useState<{ message: DirectMessageDto; x: number; y: number } | null>(null);
  const [chatMenu, setChatMenu] = useState<DirectMenuAt | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; busy: boolean } | null>(null);
  const [lightbox, setLightbox] = useState<Lightbox | null>(null);
  const [dropping, setDropping] = useState(false);
  const [composing, setComposing] = useState(false);

  /* Keyboard of phones and tablets */
  const keyboard = composing && hasTouchKeyboard();
  const free = useVisualViewportBox(keyboard && over);
  useEffect(() => {
    if (!keyboard) return;
    document.documentElement.dataset.chatKeyboard = '1';
    return () => {
      delete document.documentElement.dataset.chatKeyboard;
    };
  }, [keyboard]);

  /* Reading: what is open in front of the person counts as read. */
  const visible = usePageVisible();
  const markRead = useReadDirectChat();
  const newestId = messages[messages.length - 1]?.id;
  useEffect(() => {
    if (visible && newestId) void markRead(personId, newestId);
  }, [visible, newestId, personId, markRead]);

  /* Scrolling: flex-col-reverse, so 0 is the newest message. */
  const scroller = useRef<HTMLDivElement>(null);
  const nearLatest = useRef(true);
  const [away, setAway] = useState(false);
  const [unseen, setUnseen] = useState(false);
  const toLatest = useCallback((behavior: ScrollBehavior = 'auto') => {
    scroller.current?.scrollTo({ top: 0, behavior });
    nearLatest.current = true;
    setAway(false);
    setUnseen(false);
  }, []);
  const loadOlder = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const near = isNearLatest(el);
    nearLatest.current = near;
    setAway(!near);
    if (near) setUnseen(false);
    if (distanceFromOldest(el) < LOAD_OLDER_PX) loadOlder();
  };
  const previousNewest = useRef<string>();
  useEffect(() => {
    const before = previousNewest.current;
    previousNewest.current = newestId;
    if (!before || !newestId || before === newestId) return;
    if (nearLatest.current) toLatest();
    else setUnseen(true);
  }, [newestId, toLatest]);

  /* Files */
  const rejected = useCallback(
    (reason: DirectFileReject) =>
      t(reason === 'tooLarge' ? 'fileTooLarge' : reason === 'empty' ? 'fileEmpty' : 'fileNotAllowed'),
    [t],
  );
  const addFiles = (files: File[]) => {
    const room = DIRECT_CHAT_MAX_ATTACHMENTS - draft.files.length;
    const reasons = new Set<string>();
    const accepted = files.filter((file) => {
      // Photos and videos get smaller before they are sent.
      const reason = isDirectMedia(file) ? null : rejectDirectChatFile(file);
      if (reason) reasons.add(rejected(reason));
      return !reason;
    });
    if (accepted.length > room) reasons.add(t('tooManyFiles', { max: DIRECT_CHAT_MAX_ATTACHMENTS }));
    for (const reason of reasons) toast.push(reason, 'warning');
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
        // Only for the short time until the message is saved; the album plays videos by their address.
        kind: preview && file.type.startsWith('image/') ? 'IMAGE' : 'FILE',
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
    setDraft(EMPTY_DRAFT);
    setOutbox((old) => [...old, temp]);
    toLatest();
    try {
      await sendDirectMessage(
        qc,
        personId,
        { body, replyToId: replyTo?.id, files: files.map((f) => f.file) },
        { media: tChat, rejected, failed: t('uploadFailed') },
      );
      for (const { preview } of files) if (preview) URL.revokeObjectURL(preview);
    } catch (e) {
      // Nothing is lost: it stands in the message field again, before what was typed since.
      setDraftState((now) => {
        const back = {
          text: [text, now.text].filter(Boolean).join('\n'),
          files: [...files, ...now.files],
          replyTo: now.replyTo ?? replyTo,
        };
        drafts.set(personId, back);
        return back;
      });
      const reason = e instanceof Error && !e.message.startsWith('{') ? e.message : '';
      toast.push(reason || tChat('sendFailed'), 'warning');
    }
    setOutbox((old) => old.filter((m) => m !== temp));
  };

  const react = async (messageId: string, emoji: string) => {
    try {
      await reactToDirectMessage(personId, messageId, emoji);
      void messagesQuery.refetch();
    } catch {
      toast.push(t('notDone'), 'warning');
    }
  };
  const remove = async () => {
    if (!deleting) return;
    setDeleting({ ...deleting, busy: true });
    try {
      await deleteDirectMessage(personId, deleting.id);
      void messagesQuery.refetch();
    } catch {
      toast.push(tChat('deleteFailed'), 'warning');
    }
    setDeleting(null);
  };

  const openMenu = (message: DirectMessageDto, x: number, y: number) => {
    if (!message.deleted && !message.id.startsWith('temp-')) setMenu({ message, x, y });
  };
  const reply = (message: DirectMessageDto) => {
    if (canWrite && !message.deleted && !message.id.startsWith('temp-')) setDraft({ replyTo: message });
  };
  const touch = useMessageTouch<DirectMessageDto>({ onHold: openMenu, onSwipeRight: reply });
  const closeMenu = useCallback(() => setMenu(null), []);
  const closeChatMenu = useCallback(() => setChatMenu(null), []);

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
  const near = (a?: DirectMessageDto, b?: DirectMessageDto) =>
    !!a &&
    !!b &&
    a.mine === b.mine &&
    sameDay(new Date(a.createdAt), new Date(b.createdAt)) &&
    Date.parse(b.createdAt) - Date.parse(a.createdAt) < TOGETHER_MS;

  return (
    <section
      className={clsx('dm-talk ch', over && 'is-over', tablet && 'is-tablet')}
      style={free ? { top: free.top, height: free.height, bottom: 'auto' } : undefined}
      aria-label={name}
      onDragOver={onDrag}
      onDragLeave={onDrag}
      onDrop={onDrag}
    >
      <header className="dm-top">
        {over && (
          <button type="button" className="fo-tool" onClick={onClose} aria-label={t('back')} title={t('back')}>
            <IconBack />
          </button>
        )}
        {chat && (
          <>
            <Avatar name={name} url={chat.person.avatarUrl} size={42} className="dm-avatar" />
            <div className="dm-who">
              <b>
                <span>{name}</span>
                {chat.muted && <DuoBellOff />}
              </b>
              <small>{userTitlePrefixLabel(chat.person.titlePrefix)}</small>
            </div>
            <button
              type="button"
              className="fo-tool"
              aria-haspopup="menu"
              aria-label={t('options')}
              title={t('options')}
              onClick={(e) => {
                const box = e.currentTarget.getBoundingClientRect();
                setChatMenu({ chat, x: box.right, y: box.bottom });
              }}
            >
              <IconMore />
            </button>
          </>
        )}
      </header>

      <div className="dm-msgs" ref={scroller} onScroll={onScroll}>
        <div>
          {messagesQuery.isPending && <p className="dm-none">{tChat('loading')}</p>}
          {messagesQuery.isError && !data && <p className="dm-none">{tChat('loadError')}</p>}
          {data && all.length === 0 && (
            <div className="dm-none">
              <p>{tChat('noMessages')}</p>
              {name && <p>{t('onlyYouTwo', { name })}</p>}
            </div>
          )}
          {isFetchingNextPage && <p className="dm-none is-small">{tChat('loading')}</p>}
          <ul>
            {all.map((m, i) => {
              const day = new Date(m.createdAt);
              const newDay = i === 0 || !sameDay(new Date(all[i - 1]!.createdAt), day);
              const first = !near(all[i - 1], m);
              return (
                <li key={m.id} data-message={m.id}>
                  {newDay && <div className="ch-day">{formatDayLabel(m.createdAt, tChat)}</div>}
                  <div
                    className={clsx('dm-line', m.mine && 'is-right', first && 'is-first')}
                    onContextMenu={(e) => {
                      if ((e.target as Element).closest('a') || isOnMarkedText(e)) return;
                      e.preventDefault();
                      openMenu(m, e.clientX, e.clientY);
                    }}
                    {...touch(m)}
                  >
                    <DirectBubble
                      message={m}
                      personName={name}
                      read={otherReadAt >= m.createdAt}
                      sending={m.id.startsWith('temp-')}
                      first={first}
                      last={!near(m, all[i + 1])}
                      active={menu?.message.id === m.id}
                      tablet={tablet}
                      canReact={canWrite}
                      onReact={(emoji) => void react(m.id, emoji)}
                      onOpenPhotos={(photos, index, from) => setLightbox({ photos, index, from, message: m })}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {away && (
        <div className="ch-jump-wrap">
          <button type="button" className="ch-jump" onClick={() => toLatest('smooth')} aria-label={tChat('jumpToLatest')}>
            <span aria-hidden>↓</span>
            {unseen ? tChat('newMessages') : tChat('jumpToLatest')}
          </button>
        </div>
      )}

      {canWrite ? (
        <DirectComposer
          draft={draft}
          replyName={draft.replyTo?.mine ? tChat('you') : name}
          tablet={tablet}
          onChange={setDraft}
          onAddFiles={addFiles}
          onSend={() => void send()}
          onFocusChange={setComposing}
        />
      ) : (
        chat && canPost && <p className="dm-closed">{t('noAccount', { name })}</p>
      )}
      {dropping && <div className="dm-drop">{t('dropHere')}</div>}

      <DirectChatMenu at={chatMenu} onClose={closeChatMenu} onMarked={onClose} />
      <MessageMenuScrim open={!!menu} />
      <MessageContextMenu
        open={!!menu}
        x={menu?.x ?? 0}
        y={menu?.y ?? 0}
        canReact={canWrite}
        canReply={canWrite}
        canDelete={canPost && !!menu?.message.mine}
        labels={{
          reply: tChat('reply'),
          delete: tChat('delete'),
          react: tChat('react'),
          moreEmojis: tChat('moreEmojis'),
          close: tCommon('close'),
          copy: t('copy'),
        }}
        onClose={closeMenu}
        onReply={() => {
          if (menu) reply(menu.message);
          closeMenu();
        }}
        onCopy={
          menu?.message.body
            ? () => {
                void navigator.clipboard?.writeText(menu.message.body).then(() => toast.push(t('copied'), 'success'));
                closeMenu();
              }
            : undefined
        }
        onReact={(emoji) => {
          if (menu) void react(menu.message.id, emoji);
          closeMenu();
        }}
        onDelete={() => {
          if (menu) setDeleting({ id: menu.message.id, busy: false });
          closeMenu();
        }}
      />
      {deleting && (
        <div className="dm-ask" role="presentation" onClick={() => !deleting.busy && setDeleting(null)}>
          <div role="dialog" aria-modal aria-labelledby="dm-delete" className="ch-pop" onClick={(e) => e.stopPropagation()}>
            <h3 id="dm-delete">{tChat('deleteConfirm')}</h3>
            <p>{t('deleteForBoth')}</p>
            <div>
              <Button type="button" variant="secondary" disabled={deleting.busy} onClick={() => setDeleting(null)}>
                {tCommon('cancel')}
              </Button>
              <Button type="button" variant="danger" disabled={deleting.busy} onClick={() => void remove()}>
                {tChat('delete')}
              </Button>
            </div>
          </div>
        </div>
      )}
      {lightbox && (
        <ChatPhotoLightbox
          urls={lightbox.photos.map((p) => p.url!)}
          videoFlags={lightbox.photos.map((p) => p.kind === 'VIDEO')}
          index={lightbox.index}
          from={lightbox.from}
          title={lightbox.message.mine ? tChat('you') : name}
          sub={`${formatDayLabel(lightbox.message.createdAt, tChat)} · ${formatClock(lightbox.message.createdAt)}`}
          badge={
            !lightbox.message.mine && chat ? (
              <Avatar name={name} url={chat.person.avatarUrl} size={36} className="ch-avatar" />
            ) : undefined
          }
          alt={tChat('photoAlt')}
          closeLabel={tCommon('close')}
          prevLabel={tChat('prevPhoto')}
          nextLabel={tChat('nextPhoto')}
          onClose={() => setLightbox(null)}
        />
      )}
    </section>
  );
}
