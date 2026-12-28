'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import imageCompression from 'browser-image-compression';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { useAuth, usePermission } from '@/lib/auth-context';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { NewRequestModal } from '@/components/reception/NewRequestModal';
import { DamageReportModal } from '@/components/housekeeper/DamageReportModal';
import { ProfilePhotoSheet } from '@/components/profile/ProfilePhotoSheet';
import { useToast } from '@/components/toast/ToastProvider';
import {
  userTitlePrefixLabel,
  formatUserWithTitlePrefix,
  resolveChatTitlePrefix,
} from '@/lib/userTitlePrefix';
import { useDamageTypeLabel } from '@/lib/damageReportTypes';
import { useAskedEntry } from '@/lib/hooks/useShownEntry';
import { useRequestTypeLabel } from '@/lib/service-requests';
import { MentionText } from '@/components/team-chat/MentionText';
import { MentionComposer } from '@/components/team-chat/MentionComposer';
import { AnnouncementBanner } from '@/components/team-chat/announcements/AnnouncementBanner';
import { AnnouncementComposerModal } from '@/components/team-chat/announcements/AnnouncementComposerModal';
import {
  ChatAuthorLine,
  DamageFeedCard,
  FeedSlimLine,
  OpenItemsStrip,
  RequestFeedCard,
  damageStatusLabel,
  feedIndent,
  isDamageOpen,
  isRequestOpen,
  requestStatusLabel,
  type DamageStatus,
  type DmgRow,
  type ReqRow,
} from '@/components/team-chat/FeedCards';
import {
  MessageContextMenu,
  MessageMenuScrim,
  menuAnchorFromEvent,
} from '@/components/team-chat/MessageContextMenu';
import { useLocale } from '@/lib/locale-context';
import { useTranslations } from 'next-intl';
import {
  isTeamChatVideoFile,
  isTeamChatVideoUrl,
  rejectTeamChatMediaFile,
  TEAM_CHAT_MAX_PHOTOS_PER_MESSAGE,
} from '@housekeeping/shared';
import { compressChatVideo } from '@/lib/compress-chat-video';
import {
  fetchLatestTeamChatMessages,
  prependTeamChatMessages,
  removeTeamChatMessage,
  TEAM_CHAT_PAGE_SIZE,
  teamChatMessagesUrl,
  upsertTeamChatMessage,
  teamChatQueryOptions,
} from '@/lib/team-chat-cache';
import { joinAlbum, messageIds, messagePhotoUrls, type Album } from '@/lib/photo-albums';
import { ChatPhotoAlbum, ChatPhotoLightbox } from '@/components/team-chat/ChatPhotoAlbum';
import { useKeyboardBottomInset } from '@/lib/hooks/useVisualViewportBottomOverlap';
import { DuoCamera, DuoMegaphone, DuoSend, DuoTranslate, DuoWrench, IconPlus } from '@/components/nav/duotone-icons';
import './chat.css';

const NEAR_BOTTOM_THRESHOLD_PX = 80;
const LOAD_OLDER_THRESHOLD_PX = 480;
/** How far back the chat looks for the message of a notification. */
const SEARCH_PAGE_SIZE = 500;
const SEARCH_PAGES = 4;

/**
 * With `flex-col-reverse`, the scroll origin is the visual bottom (newest messages):
 * scrollTop is 0 there and turns negative as you scroll up (current Chrome, Safari and
 * Firefox; very old engines counted up instead). So always use the absolute value.
 * No scroll-into-view needed on open — the browser starts there.
 */
function distanceFromLatest(el: HTMLElement): number {
  return Math.abs(el.scrollTop);
}

/** Pixels left until the visual top (the oldest loaded message). */
function distanceFromOldest(el: HTMLElement): number {
  return el.scrollHeight - el.clientHeight - distanceFromLatest(el);
}

function isNearLatest(el: HTMLElement, threshold = NEAR_BOTTOM_THRESHOLD_PX): boolean {
  return distanceFromLatest(el) <= threshold;
}
const LONG_PRESS_MS = 480;
const PHOTO_COMPRESS_MS = 20_000;
const VIDEO_COMPRESS_MS = 180_000;
const CHAT_MEDIA_ACCEPT =
  'image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif,video/mp4,video/quicktime,video/webm,video/*,.mp4,.mov,.webm,.m4v';

function withTimeout<T>(promise: Promise<T>, ms: number, error: Error): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(error), ms);
    promise.then(
      (value) => {
        clearTimeout(id);
        resolve(value);
      },
      (err) => {
        clearTimeout(id);
        reject(err);
      },
    );
  });
}

type ReactionSummary = {
  emoji: string;
  count: number;
  me: boolean;
  users?: {
    id: string;
    name: string;
    titlePrefix: string;
    avatarUrl?: string | null;
  }[];
};

type ReactionReactor = {
  id: string;
  name: string;
  titlePrefix: string;
  avatarUrl?: string | null;
  isYou: boolean;
};

function formatReactionUserNames(
  users: ReactionSummary['users'],
  viewerId: string | undefined,
  youLabel: string,
): string {
  if (!users?.length) return '';
  return users
    .map((u) =>
      u.id === viewerId ? youLabel : formatUserWithTitlePrefix(u.name, u.titlePrefix),
    )
    .join(', ');
}

function toReactionReactors(
  users: ReactionSummary['users'],
  viewerId: string | undefined,
): ReactionReactor[] {
  if (!users?.length) return [];
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    titlePrefix: u.titlePrefix,
    avatarUrl: u.avatarUrl ?? null,
    isYou: u.id === viewerId,
  }));
}

type ChatAuthor = {
  id: string;
  name: string;
  titlePrefix: string;
  avatarUrl?: string | null;
};

type ChatMsg = Album & {
  id: string;
  body: string;
  bodyTranslated?: string | null;
  sourceLocale?: string | null;
  isTranslated?: boolean;
  photoUrl?: string | null;
  photoUrls?: string[] | null;
  createdAt: string;
  author: ChatAuthor;
  replyTo: {
    id: string;
    body: string;
    bodyTranslated?: string | null;
    photoUrl?: string | null;
    photoUrls?: string[] | null;
    createdAt: string;
    author: ChatAuthor;
    deleted?: boolean;
  } | null;
  reactions: ReactionSummary[];
  mentions?: ChatAuthor[];
};

function ChatMessageBody({
  msg,
  mine,
  mentions,
  onOpenPhotos,
  tablet = false,
  foot,
}: {
  /** Reactions and time, right after the text. */
  foot: ReactNode;
  msg: ChatMsg;
  mine: boolean;
  mentions?: ChatAuthor[];
  onOpenPhotos: (urls: string[], index: number, from: HTMLElement) => void;
  tablet?: boolean;
}) {
  const t = useTranslations('chat');
  const [showOriginal, setShowOriginal] = useState(false);
  const hasTranslation = !!msg.isTranslated && !!msg.bodyTranslated;
  const displayBody =
    hasTranslation && showOriginal ? msg.bodyTranslated! : msg.body;
  const hasText = !!displayBody.trim();
  const photos = messagePhotoUrls(msg);

  return (
    <>
      {photos.length > 0 && (
        <ChatPhotoAlbum
          urls={photos}
          alt={t('photoAlt')}
          hasText={hasText}
          moreLabel={(n) => t('morePhotos', { count: n })}
          onOpen={(index, from) => onOpenPhotos(photos, index, from)}
        />
      )}
      {hasText && (
        <MentionText
          body={displayBody}
          mentions={mentions}
          className={clsx('leading-snug', tablet ? 'text-[17px]' : 'text-[15px]')}
        />
      )}
      {foot}
      {hasTranslation && hasText && (
        <div className="ch-translated">
          <DuoTranslate className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{showOriginal ? t('originalText') : t('aiTranslated')}</span>
          <button type="button" onClick={() => setShowOriginal((v) => !v)}>
            {showOriginal ? t('showTranslation') : t('showOriginal')}
          </button>
        </div>
      )}
    </>
  );
}

/** Photo view: the photos, the small picture it was opened from, and what its bar says. */
type Lightbox = {
  urls: string[];
  index: number;
  videoFlags?: boolean[];
  from?: HTMLElement | null;
  title?: string;
  sub?: string;
  badge?: ReactNode;
};

type ReplyTarget = {
  id: string;
  body: string;
  photoUrl?: string | null;
  author: ChatAuthor;
};

/* ---------- helpers ---------- */

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function formatDayLabel(iso: string, t: (key: 'today' | 'yesterday') => string): string {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return t('today');
  if (sameDay(d, yesterday)) return t('yesterday');
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatClock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

function truncateBody(s: string, max = 100) {
  const t = s.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

type MsgItem = { kind: 'msg'; at: string; key: string; msg: ChatMsg };
type ReqItem = { kind: 'req'; at: string; key: string; req: ReqRow };
type DmgItem = { kind: 'dmg'; at: string; key: string; dmg: DmgRow };
type DayItem = { kind: 'day'; at: string; key: string; label: string };
type TimelineItem = MsgItem | ReqItem | DmgItem | DayItem;

/** Group-aware flag: last message in an author's contiguous run (within 5 minutes). */
function computeIsGroupTail(items: TimelineItem[]): Record<string, boolean> {
  const tails: Record<string, boolean> = {};
  for (let i = 0; i < items.length; i++) {
    const cur = items[i];
    if (cur.kind !== 'msg') continue;
    const next = items[i + 1];
    let isTail = true;
    if (next && next.kind === 'msg') {
      const sameAuthor = next.msg.author.id === cur.msg.author.id;
      const withinWindow =
        new Date(next.msg.createdAt).getTime() - new Date(cur.msg.createdAt).getTime() < 5 * 60_000;
      if (sameAuthor && withinWindow) isTail = false;
    }
    tails[cur.msg.id] = isTail;
  }
  return tails;
}

/** First message in an author's contiguous group — shows avatar + header. */
function computeIsGroupHead(items: TimelineItem[]): Record<string, boolean> {
  const heads: Record<string, boolean> = {};
  for (let i = 0; i < items.length; i++) {
    const cur = items[i];
    if (cur.kind !== 'msg') continue;
    const prev = items[i - 1];
    let isHead = true;
    if (prev && prev.kind === 'msg') {
      const sameAuthor = prev.msg.author.id === cur.msg.author.id;
      const withinWindow =
        new Date(cur.msg.createdAt).getTime() - new Date(prev.msg.createdAt).getTime() < 5 * 60_000;
      if (sameAuthor && withinWindow) isHead = false;
    }
    heads[cur.msg.id] = isHead;
  }
  return heads;
}

/* ---------- component ---------- */

/** Only devices with an on-screen keyboard move the message field; with a mouse the page stays as it is. */
function hasTouchKeyboard(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
}

export function TeamChatView({
  className,
  embedOperationsSocket = true,
  density = 'default',
}: {
  className?: string;
  embedOperationsSocket?: boolean;
  /** Larger type and touch targets for iPad / kitchen shell. */
  density?: 'default' | 'tablet';
}) {
  const tablet = density === 'tablet';
  const { user } = useAuth();
  const { locale } = useLocale();
  const tChat = useTranslations('chat');
  const tNotifications = useTranslations('notifications');
  const tCommon = useTranslations('common');
  const damageLabel = useDamageTypeLabel();
  const typeLabel = useRequestTypeLabel();
  const canCreateRequest = usePermission('SERVICE_REQUEST_CREATE');
  const canCreateDamage = usePermission('DAMAGE_REPORT_CREATE');
  const canAnnounce = user?.role === 'ADMIN';
  const canPost = usePermission('TEAM_CHAT_POST');
  const canDelete = usePermission('TEAM_CHAT_DELETE');
  const canReadDamage = usePermission('DAMAGE_REPORT_READ');
  const canUpdateDamage = usePermission('DAMAGE_REPORT_UPDATE');
  const qc = useQueryClient();
  const toast = useToast();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isNearLatestRef = useRef(true);
  const prevTimelineTailRef = useRef<string | null>(null);
  const ignoreScrollRef = useRef(false);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);
  /** Something arrived while the reader was further up. */
  const [hasUnseen, setHasUnseen] = useState(false);
  const [body, setBody] = useState('');
  const [mentionUserIds, setMentionUserIds] = useState<string[]>([]);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoPreviewUrls, setPhotoPreviewUrls] = useState<string[]>([]);
  const photoPreviewUrlsRef = useRef<string[]>([]);
  photoPreviewUrlsRef.current = photoPreviewUrls;
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [lightbox, setLightbox] = useState<Lightbox | null>(null);
  const [newReqOpen, setNewReqOpen] = useState(false);
  const [newDmgOpen, setNewDmgOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [composerFocused, setComposerFocused] = useState(false);
  const [composerMenuOpen, setComposerMenuOpen] = useState(false);
  const [announceOpen, setAnnounceOpen] = useState(false);
  const composerMenuRef = useRef<HTMLDivElement>(null);
  const composerBlurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const composerFormRef = useRef<HTMLFormElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  /** Place of the pinned message field: as wide as the chat, not as the window. */
  const [pinned, setPinned] = useState({ height: 0, left: 0, width: 0 });
  // Keyboard pin only while focused. Wide composer layout stays if there is draft text/photos.
  const [touchKeyboard, setTouchKeyboard] = useState(false);
  useEffect(() => setTouchKeyboard(hasTouchKeyboard()), []);
  const pinComposer = !tablet && composerFocused && touchKeyboard;
  const keyboardInset = useKeyboardBottomInset(pinComposer);
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const [menu, setMenu] = useState<{
    message: ChatMsg;
    x: number;
    y: number;
  } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ChatMsg | null>(null);
  const [reactionInfo, setReactionInfo] = useState<{
    emoji: string;
    users: ReactionReactor[];
    x: number;
    y: number;
    pinned: boolean;
  } | null>(null);
  const reactionHoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const touchMsgId = useRef<string | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggered = useRef(false);
  const loadingOlderRef = useRef(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  /** Finished requests / damage reports opened again from their one-line form. */
  const [expandedFeed, setExpandedFeed] = useState<Set<string>>(() => new Set());
  /** Card briefly outlined after jumping to it from the open-items strip. */
  const [flashKey, setFlashKey] = useState<string | null>(null);

  const { data: messages, isPending: loadingMsg, isFetching: refreshingMsg } = useQuery({
    queryKey: ['team-chat-messages', locale],
    queryFn: () => fetchLatestTeamChatMessages<ChatMsg>(qc, locale),
    ...teamChatQueryOptions,
  });
  // Wait until messages query has data (or settled) so cached damages don't flash alone.
  const chatReady = !loadingMsg;
  const messageList = messages ?? [];

  useEffect(() => {
    // Fresh locale / first page: assume more history until a short page proves otherwise.
    setHasMoreOlder(true);
  }, [locale]);

  useEffect(() => {
    if (!chatReady) return;
    if (messageList.length > 0 && messageList.length < TEAM_CHAT_PAGE_SIZE) {
      setHasMoreOlder(false);
    }
  }, [chatReady, messageList.length]);

  const loadOlderMessages = useCallback(async (limit = TEAM_CHAT_PAGE_SIZE) => {
    if (loadingOlderRef.current || !hasMoreOlder) return;
    const oldest = messageList[0];
    if (!oldest?.createdAt) return;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const older = await api<ChatMsg[]>(
        teamChatMessagesUrl(locale, { before: oldest.createdAt, limit }),
      );
      if (older.length < limit) setHasMoreOlder(false);
      if (older.length === 0) return;
      // Older messages land at the visual top. The scroll origin is the bottom
      // (flex-col-reverse), so the view stays on the same message without any fix-up.
      qc.setQueryData<ChatMsg[]>(['team-chat-messages', locale], (old) =>
        prependTeamChatMessages(old, older),
      );
    } catch (e: unknown) {
      toast.push(e instanceof Error ? e.message : tChat('loading'), 'warning');
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [hasMoreOlder, locale, messageList, qc, tChat, toast]);

  const { data: requests = [], isLoading: loadingReq } = useQuery({
    queryKey: ['service-requests'],
    queryFn: () => api<ReqRow[]>('/service-requests'),
  });

  const { data: damages = [], isLoading: loadingDmg } = useQuery({
    queryKey: ['damage-reports'],
    queryFn: () => api<DmgRow[]>('/damage-reports'),
    enabled: canReadDamage,
  });

  const timeline = useMemo<TimelineItem[]>(() => {
    const m: TimelineItem[] = messageList.map((msg) => ({
      kind: 'msg',
      at: msg.createdAt,
      key: `m-${msg.id}`,
      msg,
    }));
    // Wait for chat messages before merging side feeds (often already cached → flash alone).
    const r: TimelineItem[] = chatReady
      ? requests.map((req) => ({
          kind: 'req',
          at: req.createdAt,
          key: `r-${req.id}`,
          req,
        }))
      : [];
    const d: TimelineItem[] = chatReady
      ? damages.map((dmg) => ({
          kind: 'dmg',
          at: dmg.reportedAt,
          key: `d-${dmg.id}`,
          dmg,
        }))
      : [];
    const combined = [...m, ...r, ...d].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

    // Inject day dividers at each date boundary.
    const withDividers: TimelineItem[] = [];
    let lastDay: Date | null = null;
    for (const item of combined) {
      const d = new Date(item.at);
      if (!lastDay || !sameDay(lastDay, d)) {
        withDividers.push({
          kind: 'day',
          at: item.at,
          key: `d-${d.toDateString()}`,
          label: formatDayLabel(item.at, tChat),
        });
        lastDay = d;
      }
      const before = withDividers[withDividers.length - 1];
      const album = item.kind === 'msg' && before?.kind === 'msg' && joinAlbum(before.msg, item.msg);
      if (album) withDividers[withDividers.length - 1] = { ...before, msg: album } as MsgItem;
      else withDividers.push(item);
    }
    return withDividers;
  }, [messageList, chatReady, requests, damages, tChat]);

  const groupTails = useMemo(() => computeIsGroupTail(timeline), [timeline]);
  const groupHeads = useMemo(() => computeIsGroupHead(timeline), [timeline]);
  const openRequests = useMemo(() => requests.filter(isRequestOpen), [requests]);
  const openDamages = useMemo(() => damages.filter(isDamageOpen), [damages]);

  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const socket = getSocket(token);
    if (!socket) return undefined;
    const onChat = (payload: ChatMsg) => {
      if (payload?.id && payload.author?.id) upsertTeamChatMessage(qc, payload, locale);
    };
    const onReact = () => {
      // Full list is cheaper now (no S3 HEAD + smaller page); still needed because
      // the socket payload is only `{ messageId }` without reaction summaries.
      void qc.invalidateQueries({ queryKey: ['team-chat-messages', locale] });
    };
    const onDeleted = (payload: { messageId?: string }) => {
      if (payload?.messageId) removeTeamChatMessage(qc, payload.messageId);
      else void qc.invalidateQueries({ queryKey: ['team-chat-messages', locale] });
    };
    const onReq = () => qc.invalidateQueries({ queryKey: ['service-requests'] });
    const onDmg = () => qc.invalidateQueries({ queryKey: ['damage-reports'] });
    const listeners: [string, Parameters<typeof socket.on>[1]][] = [
      ['team_chat.reaction', onReact],
      ['team_chat.deleted', onDeleted],
      ['damage_report.created', onDmg],
      ['damage_report.updated', onDmg],
    ];
    // On the reception's PC the page frame (useReceptionRealtime) takes care of these.
    if (embedOperationsSocket) {
      listeners.push(
        ['team_chat.message', onChat],
        ['service_request.created', onReq],
        ['service_request.claimed', onReq],
        ['service_request.resolved', onReq],
        ['service_request.updated', onReq],
      );
    }
    for (const [event, listener] of listeners) socket.on(event, listener);
    return () => {
      for (const [event, listener] of listeners) socket.off(event, listener);
    };
  }, [embedOperationsSocket, qc, locale]);

  const scrollToLatest = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    ignoreScrollRef.current = true;
    // flex-col-reverse: latest == scrollTop 0
    if (behavior === 'smooth') el.scrollTo({ top: 0, behavior: 'smooth' });
    else el.scrollTop = 0;
    isNearLatestRef.current = true;
    setShowJumpToBottom(false);
    setHasUnseen(false);
    requestAnimationFrame(() => {
      ignoreScrollRef.current = false;
    });
  }, []);

  const handleScroll = useCallback(() => {
    if (ignoreScrollRef.current) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    const near = isNearLatest(el);
    isNearLatestRef.current = near;
    setShowJumpToBottom(!near);
    if (near) setHasUnseen(false);
    if (distanceFromOldest(el) < LOAD_OLDER_THRESHOLD_PX) {
      void loadOlderMessages();
    }
  }, [loadOlderMessages]);

  const pendingPhotos = pendingDelete ? messagePhotoUrls(pendingDelete) : [];
  const tail = timeline[timeline.length - 1];
  const timelineTailKey = !tail ? null : tail.kind === 'msg' ? messageIds(tail.msg).at(-1)! : tail.key;
  const feedReady = chatReady && timeline.length > 0;

  // Ensure we sit on the latest once the feed exists (flex-col-reverse default is
  // already scrollTop 0; this covers late layout when the scroller gains height).
  useLayoutEffect(() => {
    if (!feedReady) return;
    const el = scrollContainerRef.current;
    if (!el || el.clientHeight < 8) return;
    el.scrollTop = 0;
    isNearLatestRef.current = true;
  }, [feedReady]);

  // Only follow new messages when the user is already on the latest.
  useEffect(() => {
    if (!timelineTailKey) return;
    if (prevTimelineTailRef.current === null) {
      prevTimelineTailRef.current = timelineTailKey;
      return;
    }
    if (prevTimelineTailRef.current === timelineTailKey) return;
    prevTimelineTailRef.current = timelineTailKey;
    if (isNearLatestRef.current) scrollToLatest('auto');
    else {
      setShowJumpToBottom(true);
      setHasUnseen(true);
    }
  }, [timelineTailKey, scrollToLatest]);

  useEffect(() => {
    return () => {
      if (longPressTimer.current) clearTimeout(longPressTimer.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const url of photoPreviewUrlsRef.current) URL.revokeObjectURL(url);
    };
  }, []);

  const removePhotoAt = useCallback((index: number) => {
    setPhotoFiles((prev) => prev.filter((_, i) => i !== index));
    setPhotoPreviewUrls((prev) => {
      const url = prev[index];
      if (url) URL.revokeObjectURL(url);
      return prev.filter((_, i) => i !== index);
    });
  }, []);

  const onPhotosPicked = useCallback(
    (list: FileList | File[] | null | undefined) => {
      if (!list) return;
      const incoming = Array.from(list);
      if (incoming.length === 0) return;
      const accepted: File[] = [];
      for (const file of incoming) {
        const reason = rejectTeamChatMediaFile(file);
        if (reason) {
          const msg =
            reason === 'tooLarge'
              ? isTeamChatVideoFile(file)
                ? tChat('videoTooLarge')
                : tChat('photoTooLarge')
              : tChat('photoNotSupported');
          toast.push(msg, 'warning');
          continue;
        }
        accepted.push(file);
      }
      if (accepted.length === 0) return;
      const room = Math.max(0, TEAM_CHAT_MAX_PHOTOS_PER_MESSAGE - photoFiles.length);
      const add = accepted.slice(0, room);
      if (accepted.length > room) {
        toast.push(tChat('tooManyPhotos', { max: TEAM_CHAT_MAX_PHOTOS_PER_MESSAGE }), 'warning');
      }
      if (add.length === 0) return;
      const urls = add.map((f) => URL.createObjectURL(f));
      setPhotoFiles((prev) => [...prev, ...add]);
      setPhotoPreviewUrls((prev) => [...prev, ...urls]);
    },
    [photoFiles.length, tChat, toast],
  );

  const openPhotoLightbox = useCallback(
    (next: Lightbox) => {
      if (next.urls.length > 0) setLightbox(next);
    },
    [],
  );

  const openPending = (index: number, from: HTMLElement) =>
    openPhotoLightbox({
      urls: photoPreviewUrls,
      index,
      from,
      videoFlags: photoFiles.map((f) => isTeamChatVideoFile(f)),
      title: tChat('photosReady', { count: photoFiles.length }),
    });

  const uploadChatPhoto = useCallback(
    async (file: File): Promise<string> => {
      const isVideo = isTeamChatVideoFile(file);
      let compressed: File | Blob = file;
      if (isVideo) {
        try {
          compressed = await withTimeout(
            compressChatVideo(file),
            VIDEO_COMPRESS_MS,
            new Error(tChat('videoCompressFailed')),
          );
        } catch (e) {
          const code = e instanceof Error ? e.message : '';
          if (code === 'VIDEO_TOO_LARGE_AFTER_COMPRESS') {
            throw new Error(tChat('videoTooLarge'));
          }
          throw new Error(tChat('videoCompressFailed'));
        }
      } else {
        const skipCompress =
          file.size <= 500_000 && /image\/(jpeg|jpg|png|webp)/i.test(file.type);
        compressed = skipCompress
          ? file
          : await withTimeout(
              imageCompression(file, {
                maxSizeMB: 0.6,
                maxWidthOrHeight: 1600,
                useWebWorker: true,
              }),
              PHOTO_COMPRESS_MS,
              new Error(tChat('photoUploadFailed')),
            );
      }
      const rawType = compressed.type || file.type || (isVideo ? 'video/webm' : 'image/jpeg');
      let contentType: string;
      if (isVideo) {
        contentType = rawType.startsWith('video/') ? rawType.split(';')[0]! : 'video/webm';
        if (!contentType.includes('webm') && !contentType.includes('mp4')) {
          contentType = 'video/webm';
        }
      } else {
        contentType =
          rawType.startsWith('image/') && !/heic|heif/i.test(rawType) ? rawType : 'image/jpeg';
      }
      const presign = await api<{ uploadUrl: string; key: string }>('/team-chat/presign', {
        method: 'POST',
        body: JSON.stringify({ contentType }),
      });
      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body: compressed,
      });
      if (!putRes.ok) {
        throw new Error(isVideo ? tChat('videoCompressFailed') : tChat('photoUploadFailed'));
      }
      return presign.key;
    },
    [tChat],
  );

  const send = useMutation({
    mutationFn: async (payload: {
      text: string;
      replyToId?: string;
      mentionUserIds: string[];
      photos?: File[];
    }) => {
      const files = payload.photos ?? [];
      // Parallel uploads (bounded) so large gallery picks finish reliably.
      const concurrency = 4;
      const photoS3Keys: string[] = new Array(files.length);
      let next = 0;
      await Promise.all(
        Array.from({ length: Math.min(concurrency, files.length) }, async () => {
          while (true) {
            const i = next++;
            if (i >= files.length) return;
            photoS3Keys[i] = await uploadChatPhoto(files[i]!);
          }
        }),
      );
      return api<ChatMsg>(`/team-chat/messages?lang=${locale}`, {
        method: 'POST',
        body: JSON.stringify({
          body: payload.text,
          replyToId: payload.replyToId,
          mentionUserIds: payload.mentionUserIds,
          photoS3Keys,
          photoS3Key: photoS3Keys[0],
        }),
      });
    },
    onMutate: async (payload) => {
      if (!user) return { tempId: '', previews: [] as string[] };
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const previews = [...photoPreviewUrls];
      const optimistic: ChatMsg = {
        id: tempId,
        body: payload.text,
        photoUrl: previews[0] ?? null,
        photoUrls: previews,
        createdAt: new Date().toISOString(),
        author: {
          id: user.id,
          name: user.name,
          titlePrefix: resolveChatTitlePrefix(user),
          avatarUrl: user.avatarUrl,
        },
        replyTo: replyTo
          ? {
              id: replyTo.id,
              body: replyTo.body,
              photoUrl: replyTo.photoUrl,
              photoUrls: replyTo.photoUrl ? [replyTo.photoUrl] : [],
              createdAt: '',
              author: replyTo.author,
              deleted: false,
            }
          : null,
        reactions: [],
        mentions: [],
      };
      setBody('');
      setMentionUserIds([]);
      setReplyTo(null);
      setPhotoFiles([]);
      setPhotoPreviewUrls([]);
      if (photoInputRef.current) photoInputRef.current.value = '';
      // Your own message is always shown, also when you had scrolled up.
      isNearLatestRef.current = true;
      upsertTeamChatMessage(qc, optimistic);
      return { tempId, previews };
    },
    onSuccess: (msg, _payload, ctx) => {
      if (msg && typeof msg === 'object' && 'id' in msg) {
        upsertTeamChatMessage(qc, msg);
      }
      for (const url of ctx?.previews ?? []) URL.revokeObjectURL(url);
    },
    onError: (e: unknown, payload, ctx) => {
      if (ctx?.tempId) removeTeamChatMessage(qc, ctx.tempId);
      setBody((current) => (current.trim() ? current : payload.text));
      // Nobody should have to pick ten photos a second time.
      setPhotoFiles((current) => [...(payload.photos ?? []), ...current]);
      setPhotoPreviewUrls((current) => [...(ctx?.previews ?? []), ...current]);
      toast.push(e instanceof Error ? e.message : tChat('sendFailed'), 'warning');
    },
  });

  const toggleReaction = useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string }) =>
      api<{ messageId: string; reactions: ReactionSummary[] }>(
        `/team-chat/messages/${messageId}/reactions`,
        {
          method: 'POST',
          body: JSON.stringify({ emoji }),
        },
      ),
    onSuccess: (data) => {
      qc.setQueryData<ChatMsg[]>(['team-chat-messages', locale], (old) =>
        (old ?? []).map((m) =>
          m.id === data.messageId ? { ...m, reactions: data.reactions } : m,
        ),
      );
    },
  });

  const deleteMessage = useMutation({
    mutationFn: (ids: string[]) =>
      Promise.all(ids.map((id) => api(`/team-chat/messages/${id}`, { method: 'DELETE' }))),
    onSuccess: (_data, ids) => {
      setMenu(null);
      setPendingDelete(null);
      for (const id of ids) removeTeamChatMessage(qc, id);
      toast.push(tChat('messageDeleted'), 'success');
    },
    onError: (e: unknown) => {
      toast.push(e instanceof Error ? e.message : tChat('deleteFailed'), 'warning');
    },
  });

  const claim = useMutation({
    mutationFn: (id: string) => api<ReqRow>(`/service-requests/${id}/claim`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['service-requests'] }),
  });

  const resolve = useMutation({
    mutationFn: (id: string) =>
      api<ReqRow>(`/service-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'RESOLVED' }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['service-requests'] }),
  });

  const patchDamageStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`/damage-reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['damage-reports'] }),
  });

  function onSend(e: FormEvent) {
    e.preventDefault();
    const t = body.trim();
    if ((!t && photoFiles.length === 0) || !canPost) return;
    send.mutate({ text: t, replyToId: replyTo?.id, mentionUserIds, photos: photoFiles });
  }

  const closeMenu = useCallback(() => setMenu(null), []);

  const toggleFeed = useCallback((key: string) => {
    setExpandedFeed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const jumpToFeedItem = useCallback((key: string, behavior: ScrollBehavior = 'smooth') => {
    const el = scrollContainerRef.current?.querySelector<HTMLElement>(`[data-feed-key="${key}"]`);
    if (!el) return;
    // First the open list closes and the messages get their full height back, then scroll.
    requestAnimationFrame(() => el.scrollIntoView({ block: 'center', behavior }));
    setFlashKey(key);
    window.setTimeout(() => setFlashKey((k) => (k === key ? null : k)), 3000);
  }, []);

  // A notification leads to one message. An old one is loaded first, some pages back at most.
  const [askedMessage, messageDone] = useAskedEntry();
  const searchSteps = useRef(0);
  useEffect(() => {
    searchSteps.current = 0;
  }, [askedMessage]);
  useEffect(() => {
    if (!askedMessage || !chatReady || refreshingMsg || loadingOlder || loadingReq || loadingDmg) return;
    const asked = timeline.find((i) => i.kind === 'msg' && messageIds(i.msg).includes(askedMessage));
    if (asked) {
      jumpToFeedItem(asked.key, 'auto');
      messageDone();
      return;
    }
    const step = searchSteps.current++;
    if (step === 0) void qc.invalidateQueries({ queryKey: ['team-chat-messages', locale] });
    else if (step <= SEARCH_PAGES && hasMoreOlder) void loadOlderMessages(SEARCH_PAGE_SIZE);
    else messageDone();
  }, [
    askedMessage, chatReady, hasMoreOlder, jumpToFeedItem, loadOlderMessages, loadingDmg, loadingOlder,
    loadingReq, locale, messageDone, qc, refreshingMsg, timeline,
  ]);

  const closeReactionInfo = useCallback(() => {
    if (reactionHoverTimer.current) {
      clearTimeout(reactionHoverTimer.current);
      reactionHoverTimer.current = null;
    }
    setReactionInfo(null);
  }, []);

  const openReactionInfo = useCallback(
    (
      emoji: string,
      users: ReactionSummary['users'],
      x: number,
      y: number,
      pinned = false,
    ) => {
      const list = toReactionReactors(users, user?.id);
      if (list.length === 0) return;
      const show = () => {
        setMenu(null);
        setReactionInfo({ emoji, users: list, x, y, pinned });
      };
      if (reactionHoverTimer.current) {
        clearTimeout(reactionHoverTimer.current);
        reactionHoverTimer.current = null;
      }
      if (pinned) {
        show();
        return;
      }
      reactionHoverTimer.current = setTimeout(show, 220);
    },
    [user?.id],
  );

  const scheduleCloseReactionInfo = useCallback(() => {
    if (reactionHoverTimer.current) clearTimeout(reactionHoverTimer.current);
    reactionHoverTimer.current = setTimeout(() => {
      setReactionInfo((cur) => (cur?.pinned ? cur : null));
      reactionHoverTimer.current = null;
    }, 160);
  }, []);

  const keepReactionInfoOpen = useCallback(() => {
    if (reactionHoverTimer.current) {
      clearTimeout(reactionHoverTimer.current);
      reactionHoverTimer.current = null;
    }
  }, []);

  const openMenu = useCallback((message: ChatMsg, x: number, y: number) => {
    if (reactionHoverTimer.current) {
      clearTimeout(reactionHoverTimer.current);
      reactionHoverTimer.current = null;
    }
    setReactionInfo(null);
    setMenu({ message, x, y });
  }, []);

  const startReply = useCallback((m: ChatMsg) => {
    setReplyTo({
      id: m.id,
      body: m.body,
      photoUrl: m.photoUrl,
      author: m.author,
    });
    setMenu(null);
    composerFormRef.current?.querySelector('textarea')?.focus();
  }, []);

  const clearLongPress = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);

  const onMsgTouchStart = useCallback(
    (e: React.TouchEvent, m: ChatMsg) => {
      touchStartX.current = e.touches[0].clientX;
      touchStartY.current = e.touches[0].clientY;
      touchMsgId.current = m.id;
      longPressTriggered.current = false;
      clearLongPress();
      const touch = e.touches[0];
      longPressTimer.current = setTimeout(() => {
        longPressTriggered.current = true;
        openMenu(m, touch.clientX, touch.clientY);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(12);
          } catch {
            /* ignore */
          }
        }
      }, LONG_PRESS_MS);
    },
    [clearLongPress, openMenu],
  );

  const onMsgTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (touchStartX.current == null || touchStartY.current == null) return;
      const dx = Math.abs(e.touches[0].clientX - touchStartX.current);
      const dy = Math.abs(e.touches[0].clientY - touchStartY.current);
      if (dx > 12 || dy > 12) clearLongPress();
    },
    [clearLongPress],
  );

  const onMsgTouchEnd = useCallback(
    (e: React.TouchEvent, m: ChatMsg) => {
      clearLongPress();
      if (longPressTriggered.current) {
        // Otherwise lifting the finger counts as a click and closes the menu again.
        if (e.cancelable) e.preventDefault();
        longPressTriggered.current = false;
        touchStartX.current = null;
        touchStartY.current = null;
        touchMsgId.current = null;
        return;
      }
      if (touchMsgId.current !== m.id || touchStartX.current == null || touchStartY.current == null) {
        touchStartX.current = null;
        touchMsgId.current = null;
        return;
      }
      const dx = e.changedTouches[0].clientX - touchStartX.current;
      const dy = Math.abs(e.changedTouches[0].clientY - touchStartY.current);
      if (dx > 64 && dy < 55) {
        startReply(m);
      }
      touchStartX.current = null;
      touchStartY.current = null;
      touchMsgId.current = null;
    },
    [clearLongPress, startReply],
  );

  const onMsgContextMenu = useCallback(
    (e: React.MouseEvent, m: ChatMsg) => {
      if (m.id.startsWith('temp-')) return;
      e.preventDefault();
      const anchor = menuAnchorFromEvent(e);
      openMenu(m, anchor.x, anchor.y);
    },
    [openMenu],
  );

  const isHk = user?.role === 'HOUSEKEEPER' || user?.role === 'SUPERVISOR';

  useEffect(() => {
    // Hide bottom category tabs as soon as the composer is focused on phone —
    // don't wait for visualViewport overlap (unreliable on some iOS builds).
    const active = composerFocused && touchKeyboard;
    if (active) document.documentElement.dataset.chatKeyboard = '1';
    else delete document.documentElement.dataset.chatKeyboard;
    return () => {
      delete document.documentElement.dataset.chatKeyboard;
    };
  }, [composerFocused, touchKeyboard]);

  // Phone plus menu: close on a tap outside it or on Escape.
  useEffect(() => {
    if (!composerMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!composerMenuRef.current?.contains(e.target as Node)) setComposerMenuOpen(false);
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setComposerMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [composerMenuOpen]);

  useEffect(() => {
    return () => {
      if (composerBlurTimerRef.current) clearTimeout(composerBlurTimerRef.current);
      delete document.documentElement.dataset.chatKeyboard;
    };
  }, []);

  useLayoutEffect(() => {
    if (!pinComposer) {
      setPinned((p) => (p.height ? { height: 0, left: 0, width: 0 } : p));
      return;
    }
    const form = composerFormRef.current;
    if (!form) return;
    const measure = () => {
      const chat = rootRef.current?.getBoundingClientRect();
      const next = { height: form.offsetHeight, left: chat?.left ?? 0, width: chat?.width ?? window.innerWidth };
      setPinned((p) => (p.height === next.height && p.left === next.left && p.width === next.width ? p : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(form);
    if (rootRef.current) ro.observe(rootRef.current);
    return () => ro.disconnect();
  }, [pinComposer, replyTo, photoPreviewUrls.length, body]);

  const menuLabels = useMemo(
    () => ({
      reply: tChat('reply'),
      delete: tChat('delete'),
      react: tChat('react'),
      moreEmojis: tChat('moreEmojis'),
      close: tCommon('close'),
    }),
    [tChat, tCommon],
  );
  return (
    <div
      ref={rootRef}
      className={clsx(
        'flex h-full min-h-0 flex-1 flex-col overflow-hidden ch',
        tablet && 'is-tablet',
        className,
      )}
    >
      <AnnouncementBanner tablet={tablet} />
      {chatReady && (
        <OpenItemsStrip
          requests={openRequests}
          damages={openDamages}
          tablet={tablet}
          onJump={jumpToFeedItem}
        />
      )}
      <div
        className={clsx(
          'relative flex h-0 min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain [overflow-anchor:none]',
          tablet ? 'px-5 py-5 sm:px-8' : 'px-[14px] py-4 sm:px-5',
        )}
        ref={scrollContainerRef}
        onScroll={handleScroll}
      >
        {/*
          flex-col-reverse: browser opens at scrollTop 0 = newest messages.
          Content stays chronological (oldest → newest) inside the inner wrapper.
        */}
        <div className={clsx('mx-auto w-full', tablet ? 'max-w-4xl' : 'max-w-3xl')}>
        {!chatReady && (
          <p className={clsx('text-sidebar-muted', tablet ? 'text-base' : 'text-sm')}>
            {tChat('loading')}
          </p>
        )}
        {chatReady &&
          !loadingReq &&
          !(canReadDamage && loadingDmg) &&
          timeline.filter((i) => i.kind !== 'day').length === 0 && (
          <p className={clsx('mt-12 text-center text-sidebar-muted', tablet ? 'text-base' : 'text-sm')}>
            {tChat('emptyFeed')}
          </p>
        )}
        {chatReady && (loadingOlder || hasMoreOlder) && messageList.length > 0 && (
          <p className={clsx('mb-2 text-center text-sidebar-muted', tablet ? 'text-sm' : 'text-[11px]')}>
            {loadingOlder ? tChat('loading') : tChat('scrollForOlder')}
          </p>
        )}

        <ul className="flex w-full flex-col">
          {chatReady
            ? timeline.map((item) => {
            if (item.kind === 'day') {
              return (
                <li
                  key={item.key}
                  className="my-4 flex justify-center [content-visibility:auto] [contain-intrinsic-size:auto_2.5rem]"
                >
                  <span
                    className="ch-day"
                  >
                    {item.label}
                  </span>
                </li>
              );
            }

            if (item.kind === 'req') {
              const r = item.req;
              const active = isRequestOpen(r);
              const flash = flashKey === item.key;
              if (!active && !expandedFeed.has(item.key)) {
                return (
                  <li
                    key={item.key}
                    data-feed-key={item.key}
                    className="mt-2 flex w-full [content-visibility:auto] [contain-intrinsic-size:auto_2.5rem]"
                  >
                    <div className={clsx('w-full', tablet ? 'max-w-[88%] sm:max-w-xl' : 'max-w-full sm:max-w-[460px]')}>
                      <div className={feedIndent(tablet)}>
                        <FeedSlimLine
                          label={`${tChat('requestShort', { roomNumber: r.room.roomNumber })} · ${typeLabel(r.type)}`}
                          status={requestStatusLabel(r.status, tChat)}
                          done={r.status === 'RESOLVED'}
                          tablet={tablet}
                          flash={flash}
                          onClick={() => toggleFeed(item.key)}
                        />
                      </div>
                    </div>
                  </li>
                );
              }
              const creator = r.createdBy;
              const buttonSize = tablet ? 'min-h-11 px-4 text-sm' : 'min-h-[32px] px-3 text-xs';
              const actions =
                isHk && active ? (
                  <>
                    {(r.status === 'OPEN' || r.status === 'CREATED') && (
                      <Button
                        type="button"
                        variant="action"
                        className={buttonSize}
                        disabled={claim.isPending}
                        onClick={() => claim.mutate(r.id)}
                      >
                        {tChat('claim')}
                      </Button>
                    )}
                    {r.claimedBy?.id === user?.id &&
                      (r.status === 'CLAIMED' || r.status === 'IN_PROGRESS') && (
                        <Button
                          type="button"
                          variant="action"
                          className={buttonSize}
                          disabled={resolve.isPending}
                          onClick={() => resolve.mutate(r.id)}
                        >
                          {tChat('markDone')}
                        </Button>
                      )}
                  </>
                ) : null;
              return (
                <li
                  key={item.key}
                  data-feed-key={item.key}
                  className="mt-4 flex w-full [content-visibility:auto] [contain-intrinsic-size:auto_7rem]"
                >
                  <div className={clsx('flex w-full flex-col', tablet ? 'max-w-[88%] sm:max-w-xl' : 'max-w-full sm:max-w-[460px]')}>
                    <div className={feedIndent(tablet)}>
                      <RequestFeedCard
                        author={
                          creator ? (
                            <ChatAuthorLine
                              name={creator.name}
                              titlePrefix={creator.chatTitlePrefix ?? creator.titlePrefix}
                              avatarUrl={creator.avatarUrl}
                              time={formatClock(r.createdAt)}
                              tablet={tablet}
                            />
                          ) : (
                            <div className="ch-author"><span className="ch-time">{formatClock(r.createdAt)}</span></div>
                          )
                        }
                        req={r}
                        tablet={tablet}
                        flash={flash}
                        actions={actions}
                        onCollapse={!active ? () => toggleFeed(item.key) : undefined}
                      />
                    </div>
                  </div>
                </li>
              );
            }

            if (item.kind === 'dmg') {
              const d = item.dmg;
              const active = isDamageOpen(d);
              const flash = flashKey === item.key;
              if (!active && !expandedFeed.has(item.key)) {
                return (
                  <li
                    key={item.key}
                    data-feed-key={item.key}
                    className="mt-2 flex w-full [content-visibility:auto] [contain-intrinsic-size:auto_2.5rem]"
                  >
                    <div className={clsx('w-full', tablet ? 'max-w-[88%] sm:max-w-xl' : 'max-w-full sm:max-w-[460px]')}>
                      <div className={feedIndent(tablet)}>
                        <FeedSlimLine
                          label={`${tChat('damageShort', { roomNumber: d.room.roomNumber })} · ${damageLabel(d.damageType)}`}
                          status={damageStatusLabel(d.status, tChat)}
                          done={d.status === 'RESOLVED'}
                          tablet={tablet}
                          flash={flash}
                          onClick={() => toggleFeed(item.key)}
                        />
                      </div>
                    </div>
                  </li>
                );
              }
              return (
                <li
                  key={item.key}
                  data-feed-key={item.key}
                  className="mt-4 flex w-full [content-visibility:auto] [contain-intrinsic-size:auto_14rem]"
                >
                  <div className={clsx('flex w-full flex-col', tablet ? 'max-w-[88%] sm:max-w-xl' : 'max-w-full sm:max-w-[460px]')}>
                    <div className={feedIndent(tablet)}>
                      <DamageFeedCard
                        author={
                          <ChatAuthorLine
                            name={d.reportedBy.name}
                            titlePrefix={d.reportedBy.chatTitlePrefix ?? d.reportedBy.titlePrefix}
                            avatarUrl={d.reportedBy.avatarUrl}
                            time={formatClock(d.reportedAt)}
                            tablet={tablet}
                          />
                        }
                        dmg={d}
                        tablet={tablet}
                        canUpdate={canUpdateDamage}
                        pending={patchDamageStatus.isPending}
                        flash={flash}
                        onStatus={(status: DamageStatus) => patchDamageStatus.mutate({ id: d.id, status })}
                        onOpenPhoto={(url, from) =>
                          openPhotoLightbox({
                            urls: [url],
                            index: 0,
                            from,
                            title: `${tChat('room', { roomNumber: d.room.roomNumber })} · ${damageLabel(d.damageType)}`,
                            sub: `${formatClock(d.reportedAt)} · ${d.reportedBy.name}`,
                            badge: <span className="ch-tile"><DuoWrench className="fo-icon" /></span>,
                          })
                        }
                        onCollapse={!active ? () => toggleFeed(item.key) : undefined}
                      />
                    </div>
                  </div>
                </li>
              );
            }

            const m = item.msg;
            const mine = m.author.id === user?.id;
            const isTail = groupTails[m.id] ?? true;
            const isHead = groupHeads[m.id] ?? true;

            return (
              <li
                key={item.key}
                data-feed-key={item.key}
                className={clsx(
                  'group relative flex w-full touch-pan-y [content-visibility:auto] [contain-intrinsic-size:auto_4.5rem]',
                  mine ? 'justify-end' : 'justify-start',
                  isHead ? 'mt-4' : 'mt-1',
                  menu?.message.id === m.id && 'z-10',
                )}
                onTouchStart={(e) => onMsgTouchStart(e, m)}
                onTouchMove={onMsgTouchMove}
                onTouchEnd={(e) => onMsgTouchEnd(e, m)}
                onTouchCancel={clearLongPress}
                onContextMenu={(e) => onMsgContextMenu(e, m)}
              >
                <div
                  className={clsx(
                    'flex min-w-0 flex-col',
                    tablet ? 'max-w-[88%] sm:max-w-[78%]' : 'max-w-[85%] sm:max-w-[72%]',
                    mine ? 'items-end' : 'items-stretch',
                  )}
                >
                  {/* Needs its own maximum: a quoted line or a long link would otherwise widen the bubble. */}
                  <div
                    className={clsx(
                      'relative min-w-0',
                      mine
                        ? 'max-w-full'
                        : clsx(
                            'self-start',
                            feedIndent(tablet),
                            tablet ? 'max-w-[calc(100%-3rem)]' : 'max-w-[calc(100%-42px)]',
                          ),
                    )}
                  >
                    <div
                      className={clsx(
                        'relative select-none',
                        'ch-bubble',
                        mine ? 'is-mine' : 'is-other',
                        mine ? isTail && 'is-tail' : isHead && 'is-head',
                        menu?.message.id === m.id && 'ring-2 ring-action/35',
                        flashKey === item.key && 'ring-2 ring-action/70',
                        messageIds(m).some((id) => id.startsWith('temp-')) && 'opacity-70',
                      )}
                    >
                      {!mine && isHead && (
                        <ChatAuthorLine
                          name={m.author.name}
                          titlePrefix={m.author.titlePrefix}
                          avatarUrl={m.author.avatarUrl}
                          tablet={tablet}
                        />
                      )}
                      {m.replyTo != null && (
                        <div
                          className={clsx(
                            'ch-quote',
                          )}
                        >
                          <b>{m.replyTo.author.name}</b>
                          <p className="truncate">
                            {m.replyTo.deleted
                              ? tChat('deletedMessage')
                              : m.replyTo.body.trim()
                                ? truncateBody(m.replyTo.body, 120)
                                : m.replyTo.photoUrl
                                  ? tChat('photoMessage')
                                  : '—'}
                          </p>
                        </div>
                      )}

                      <ChatMessageBody
                        msg={m}
                        mine={mine}
                        mentions={m.mentions}
                        onOpenPhotos={(urls, index, from) =>
                          openPhotoLightbox({
                            urls,
                            index,
                            from,
                            title: m.author.name,
                            sub: [formatClock(m.createdAt), userTitlePrefixLabel(m.author.titlePrefix)].filter(Boolean).join(' · '),
                            badge: <Avatar name={m.author.name} url={m.author.avatarUrl} size={36} className="ch-avatar" />,
                          })
                        }
                        tablet={tablet}
                        foot={
                          <div className={clsx('ch-foot', (m.reactions ?? []).length > 0 && 'has-reactions')}>
                            {(m.reactions ?? []).map((rx) => {
                              const names = formatReactionUserNames(
                                rx.users,
                                user?.id,
                                tChat('you'),
                              );
                              const tip = names
                                ? `${rx.emoji} — ${names}`
                                : `${rx.emoji} × ${rx.count}`;
                              return (
                                <button
                                  key={rx.emoji}
                                  type="button"
                                  aria-label={
                                    names
                                      ? tChat('reactedByNames', { emoji: rx.emoji, names })
                                      : tip
                                  }
                                  disabled={!canPost || toggleReaction.isPending}
                                  onClick={() =>
                                    toggleReaction.mutate({ messageId: m.id, emoji: rx.emoji })
                                  }
                                  onPointerEnter={(e) => {
                                    if (e.pointerType !== 'mouse') return;
                                    const r = e.currentTarget.getBoundingClientRect();
                                    openReactionInfo(
                                      rx.emoji,
                                      rx.users,
                                      r.left + r.width / 2,
                                      r.top,
                                      false,
                                    );
                                  }}
                                  onPointerLeave={scheduleCloseReactionInfo}
                                  onContextMenu={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    openReactionInfo(
                                      rx.emoji,
                                      rx.users,
                                      e.clientX,
                                      e.clientY,
                                      true,
                                    );
                                  }}
                                  className={clsx(
                                    'ch-reaction',
                                    rx.me && 'is-me',
                                  )}
                                >
                                  <span>{rx.emoji}</span>
                                  <span className="tabular-nums">{rx.count}</span>
                                </button>
                              );
                            })}
                            <span className="ch-time">{formatClock(m.createdAt)}</span>
                          </div>
                        }
                      />

                    </div>

                  </div>
                </div>
              </li>
            );
          })
            : null}
        </ul>
        </div>
      </div>

      {showJumpToBottom && (
        <div className="ch-jump-wrap">
          <button
            type="button"
            onClick={() => scrollToLatest('smooth')}
            className="ch-jump"
            aria-label={tChat('jumpToLatest')}
          >
            <span aria-hidden>↓</span>
            {hasUnseen ? tChat('newMessages') : tChat('jumpToLatest')}
          </button>
        </div>
      )}

      {canPost && pinComposer && pinned.height > 0 && (
        <div className="shrink-0" style={{ height: pinned.height }} aria-hidden />
      )}

      {canPost && (
        <form
          ref={composerFormRef}
          onSubmit={onSend}
          data-chat-composer-dock
          className={clsx(
            'ch-dock',
            pinComposer ? 'fixed z-50' : 'shrink-0',
          )}
          style={pinComposer ? { bottom: keyboardInset, left: pinned.left, width: pinned.width || '100%' } : undefined}
        >
          <div className="ch-box">
            {replyTo && (
              <div className="ch-replying">
                <div className="ch-quote flex-1">
                  <p>
                    {tChat('replyingToName', { name: replyTo.author.name })}
                  </p>
                  <p className="truncate">
                    {replyTo.body.trim()
                      ? truncateBody(replyTo.body, 160)
                      : replyTo.photoUrl
                        ? tChat('photoMessage')
                        : '—'}
                  </p>
                </div>
                <button
                  type="button"
                  className="ch-quiet"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setReplyTo(null)}
                >
                  {tCommon('cancel')}
                </button>
              </div>
            )}
            {photoPreviewUrls.length > 0 && (
              <div className="ch-pending">
                <div className="ch-pending-list" data-photos>
                  {photoPreviewUrls.map((url, i) => {
                    const previewIsVideo = photoFiles[i]
                      ? isTeamChatVideoFile(photoFiles[i]!)
                      : isTeamChatVideoUrl(url);
                    return (
                      <div
                        key={url}
                        className="ch-pending-item"
                      >
                        {previewIsVideo ? (
                          <video
                            src={url}
                            muted
                            playsInline
                            preload="metadata"
                            data-photo
                            className="h-full w-full cursor-zoom-in object-cover"
                            onClick={(e) => openPending(i, e.currentTarget)}
                          />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={url}
                            alt=""
                            data-photo
                            className="h-full w-full cursor-zoom-in object-cover"
                            onClick={(e) => openPending(i, e.currentTarget)}
                          />
                        )}
                        {previewIsVideo && (
                          <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white">
                              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                                <path d="M8 5v14l11-7z" />
                              </svg>
                            </span>
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => removePhotoAt(i)}
                          className="ch-pending-off"
                          aria-label={tChat('removePhoto')}
                        >
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden>
                            <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
                          </svg>
                        </button>
                      </div>
                    );
                  })}
                  {photoFiles.length < TEAM_CHAT_MAX_PHOTOS_PER_MESSAGE && (
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="ch-pending-item is-add"
                      aria-label={tChat('attachPhoto')}
                    >
                      <IconPlus className="h-5 w-5" />
                    </button>
                  )}
                </div>
                <p>
                  {tChat('photosReady', { count: photoFiles.length })}
                </p>
              </div>
            )}
            <input
              ref={photoInputRef}
              type="file"
              accept={CHAT_MEDIA_ACCEPT}
              multiple
              className="hidden"
              onChange={(e) => {
                onPhotosPicked(e.target.files);
                e.target.value = '';
              }}
            />

            {/*
              Phone (below sm): one plus that opens a small menu | text field with camera | send.
              Tablet / desktop: avatar, request, maintenance and photo buttons stay in the row.
            */}
            <div className="ch-row">
              {!tablet && (
                <div ref={composerMenuRef} className="relative shrink-0 sm:hidden">
                  <button
                    type="button"
                    onClick={() => setComposerMenuOpen((open) => !open)}
                    onMouseDown={(e) => e.preventDefault()}
                    className={clsx(
                      'ch-tool is-plus',
                      composerMenuOpen && 'is-on',
                    )}
                    aria-label={tChat('composerActions')}
                    aria-haspopup="menu"
                    aria-expanded={composerMenuOpen}
                  >
                    <IconPlus className={clsx('transition-transform duration-200 ease-out', composerMenuOpen && 'rotate-45')} />
                  </button>

                  {composerMenuOpen && (
                    <div
                      role="menu"
                      className="ch-pop ch-plus-menu"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        className="ch-item"
                        onClick={() => {
                          setComposerMenuOpen(false);
                          photoInputRef.current?.click();
                        }}
                      >
                        <DuoCamera className="fo-icon shrink-0" />
                        {tChat('attachPhoto')}
                      </button>
                      {canCreateRequest && (
                        <button
                          type="button"
                          role="menuitem"
                          className="ch-item"
                          onClick={() => {
                            setComposerMenuOpen(false);
                            setNewReqOpen(true);
                          }}
                        >
                          <IconPlus className="fo-icon shrink-0 p-px" />
                          {tChat('newServiceRequest')}
                        </button>
                      )}
                      {canCreateDamage && (
                        <button
                          type="button"
                          role="menuitem"
                          className="ch-item"
                          onClick={() => {
                            setComposerMenuOpen(false);
                            setNewDmgOpen(true);
                          }}
                        >
                          <DuoWrench className="fo-icon shrink-0" />
                          {tChat('newMaintenanceReport')}
                        </button>
                      )}
                      {canAnnounce && (
                        <button
                          type="button"
                          role="menuitem"
                          className="ch-item"
                          onClick={() => {
                            setComposerMenuOpen(false);
                            setAnnounceOpen(true);
                          }}
                        >
                          <DuoMegaphone className="fo-icon shrink-0" />
                          {tChat('announcement.newTitle')}
                        </button>
                      )}
                      <div className="ch-pop-line" />
                      <button
                        type="button"
                        role="menuitem"
                        className="ch-item"
                        onClick={() => {
                          setComposerMenuOpen(false);
                          setProfileOpen(true);
                        }}
                      >
                        <Avatar name={user?.name ?? '?'} url={user?.avatarUrl} size={22} />
                        {tChat('editProfilePhoto')}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className={clsx('flex shrink-0 items-center', tablet ? 'gap-2' : 'hidden gap-1.5 sm:flex')}>
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  className="ch-tool is-avatar"
                  aria-label={tChat('editProfilePhoto')}
                  title={tChat('yourProfilePhoto')}
                  onMouseDown={(e) => e.preventDefault()}
                >
                  <Avatar name={user?.name ?? '?'} url={user?.avatarUrl} size={tablet ? 40 : 32} />
                </button>

                {canCreateRequest && (
                  <button
                    type="button"
                    onClick={() => setNewReqOpen(true)}
                    className="ch-tool"
                    aria-label={tChat('newServiceRequest')}
                    title={tChat('newServiceRequest')}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    <IconPlus className="h-[18px] w-[18px]" />
                  </button>
                )}

                {canCreateDamage && (
                  <button
                    type="button"
                    onClick={() => setNewDmgOpen(true)}
                    className={clsx(
                      'ch-tool',
                    )}
                    aria-label={tChat('newMaintenanceReport')}
                    title={tChat('newMaintenanceReport')}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    <DuoWrench className="fo-icon" />
                  </button>
                )}

                {canAnnounce && (
                  <button
                    type="button"
                    onClick={() => setAnnounceOpen(true)}
                    className={clsx(
                      'ch-tool',
                    )}
                    aria-label={tChat('announcement.newTitle')}
                    title={tChat('announcement.newTitle')}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    <DuoMegaphone className="fo-icon" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="ch-tool"
                  aria-label={tChat('attachPhoto')}
                  title={tChat('attachPhoto')}
                  onMouseDown={(e) => e.preventDefault()}
                >
                  <DuoCamera className="fo-icon" />
                </button>
              </div>

              <div className={clsx('flex min-w-0 flex-1 items-end', tablet ? 'gap-3' : 'gap-2')}>
                <MentionComposer
                  value={body}
                  onChange={setBody}
                  mentionUserIds={mentionUserIds}
                  onMentionUserIdsChange={setMentionUserIds}
                  placeholder={replyTo ? tChat('placeholderReply') : tChat('placeholderMessage')}
                  maxLength={2000}
                  density={tablet ? 'tablet' : 'default'}
                  phoneTrailing={
                    !tablet && !body ? (
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        onMouseDown={(e) => e.preventDefault()}
                        className="ch-tool"
                        aria-label={tChat('attachPhoto')}
                      >
                        <DuoCamera className="fo-icon" />
                      </button>
                    ) : undefined
                  }
                  onFocus={() => {
                    if (composerBlurTimerRef.current) clearTimeout(composerBlurTimerRef.current);
                    setComposerFocused(true);
                    setComposerMenuOpen(false);
                  }}
                  onBlur={() => {
                    if (composerBlurTimerRef.current) clearTimeout(composerBlurTimerRef.current);
                    composerBlurTimerRef.current = setTimeout(() => setComposerFocused(false), 180);
                  }}
                  onSubmitShortcut={() => {
                    const t = body.trim();
                    if ((!t && photoFiles.length === 0) || !canPost) return;
                    send.mutate({ text: t, replyToId: replyTo?.id, mentionUserIds, photos: photoFiles });
                  }}
                />

                <button
                  type="submit"
                  disabled={!body.trim() && photoFiles.length === 0}
                  className={clsx(
                    'ch-send',
                  )}
                  aria-label={tChat('sendMessage')}
                  onMouseDown={(e) => e.preventDefault()}
                >
                  <DuoSend className="fo-icon" />
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {canCreateRequest && <NewRequestModal open={newReqOpen} onClose={() => setNewReqOpen(false)} />}
      {canAnnounce && (
        <AnnouncementComposerModal open={announceOpen} onClose={() => setAnnounceOpen(false)} />
      )}
      {canCreateDamage && (
        <DamageReportModal open={newDmgOpen} onClose={() => setNewDmgOpen(false)} pickRoom />
      )}
      <ProfilePhotoSheet open={profileOpen} onClose={() => setProfileOpen(false)} />

      <MessageMenuScrim open={!!menu || !!reactionInfo?.pinned} />
      <MessageContextMenu
        open={!!menu}
        x={menu?.x ?? 0}
        y={menu?.y ?? 0}
        canReact={canPost}
        canDelete={canDelete}
        labels={menuLabels}
        onClose={closeMenu}
        onReply={() => {
          if (menu) startReply(menu.message);
        }}
        onReact={(emoji) => {
          if (!menu) return;
          toggleReaction.mutate({ messageId: menu.message.id, emoji });
          closeMenu();
        }}
        onDelete={() => {
          if (!menu) return;
          setPendingDelete(menu.message);
          closeMenu();
        }}
      />
      {pendingDelete ? (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          role="presentation"
          onClick={() => {
            if (!deleteMessage.isPending) setPendingDelete(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-chat-delete-title"
            className="ch-pop w-full max-w-sm rounded-b-none p-5 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="team-chat-delete-title" className="text-base font-semibold">
              {tChat('delete')}
            </h3>
            <p className="ch-meta mt-2 text-sm">
              {tChat('deleteConfirm')}
              {pendingPhotos.length > 1 &&
                ` (${tNotifications(pendingPhotos.some(isTeamChatVideoUrl) ? 'teamChatMedia' : 'teamChatPhotos', { count: pendingPhotos.length })})`}
            </p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                className="border-sidebar-border bg-transparent text-white hover:bg-white/10"
                disabled={deleteMessage.isPending}
                onClick={() => setPendingDelete(null)}
              >
                {tCommon('cancel')}
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={deleteMessage.isPending}
                onClick={() => deleteMessage.mutate(messageIds(pendingDelete))}
              >
                {tChat('delete')}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
      <ReactionReactorsPopover
        info={reactionInfo}
        title={tChat('reactedBy')}
        youLabel={tChat('you')}
        peopleCountLabel={tChat('reactorsCount', { count: reactionInfo?.users.length ?? 0 })}
        onClose={closeReactionInfo}
        onKeepOpen={keepReactionInfoOpen}
        onScheduleClose={scheduleCloseReactionInfo}
      />
      {lightbox && (
        <ChatPhotoLightbox
          urls={lightbox.urls}
          index={lightbox.index}
          videoFlags={lightbox.videoFlags}
          from={lightbox.from}
          title={lightbox.title ?? tChat('photoAlt')}
          sub={lightbox.sub}
          badge={lightbox.badge}
          alt={tChat('photoAlt')}
          closeLabel={tCommon('close')}
          prevLabel={tChat('prevPhoto')}
          nextLabel={tChat('nextPhoto')}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}

function ReactionReactorsPopover({
  info,
  title,
  youLabel,
  peopleCountLabel,
  onClose,
  onKeepOpen,
  onScheduleClose,
}: {
  info: {
    emoji: string;
    users: ReactionReactor[];
    x: number;
    y: number;
    pinned: boolean;
  } | null;
  title: string;
  youLabel: string;
  peopleCountLabel: string;
  onClose: () => void;
  onKeepOpen: () => void;
  onScheduleClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const [visible, setVisible] = useState(false);

  useLayoutEffect(() => {
    if (!info) {
      setVisible(false);
      return;
    }
    const el = panelRef.current;
    const pad = 12;
    const width = el?.offsetWidth ?? 220;
    const height = el?.offsetHeight ?? 120;
    let top = info.y - height - 10;
    if (top < pad) top = info.y + 14;
    setPos({
      left: Math.max(pad, Math.min(info.x - width / 2, window.innerWidth - width - pad)),
      top: Math.max(pad, Math.min(top, window.innerHeight - height - pad)),
    });
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, [info]);

  useEffect(() => {
    if (!info) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node | null;
      if (t && panelRef.current?.contains(t)) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown, { passive: true });
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [info, onClose]);

  if (!info || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-label={title}
      onMouseEnter={onKeepOpen}
      onMouseLeave={() => {
        if (!info.pinned) onScheduleClose();
      }}
      className={clsx(
        'ch-pop fixed z-[80] w-[min(100vw-1.5rem,16.5rem)]',
        'transition duration-150 ease-out',
        visible ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0',
      )}
      style={{ left: pos.left, top: pos.top }}
    >
      <div className="ch-who-head">
        <span aria-hidden>{info.emoji}</span>
        <div className="min-w-0">
          <b>{title}</b>
          <small>{peopleCountLabel}</small>
        </div>
      </div>
      <ul className="max-h-56 overflow-y-auto overscroll-contain py-1.5">
        {info.users.map((u) => {
          const role = userTitlePrefixLabel(u.titlePrefix);
          return (
            <li key={u.id} className="ch-who">
              <Avatar name={u.name} url={u.avatarUrl} size={32} />
              <div className="min-w-0 flex-1">
                <b>{u.name}</b>
                {role ? <small>{role}</small> : null}
              </div>
              {u.isYou ? <span className="ch-pill">{youLabel}</span> : null}
            </li>
          );
        })}
      </ul>
    </div>,
    document.body,
  );
}
