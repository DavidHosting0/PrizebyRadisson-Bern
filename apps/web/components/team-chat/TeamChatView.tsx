'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import { PriorityBadge } from '@/components/PriorityBadge';
import { ProfilePhotoSheet } from '@/components/profile/ProfilePhotoSheet';
import { useToast } from '@/components/toast/ToastProvider';
import {
  userTitlePrefixLabel,
  formatUserWithTitlePrefix,
  resolveChatTitlePrefix,
} from '@/lib/userTitlePrefix';
import { useDamageTypeLabel } from '@/lib/damageReportTypes';
import { MentionText } from '@/components/team-chat/MentionText';
import { MentionComposer } from '@/components/team-chat/MentionComposer';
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
import { ChatPhotoAlbum, ChatPhotoLightbox } from '@/components/team-chat/ChatPhotoAlbum';
import { useKeyboardBottomInset } from '@/lib/hooks/useVisualViewportBottomOverlap';

const NEAR_BOTTOM_THRESHOLD_PX = 80;
const LOAD_OLDER_THRESHOLD_PX = 480;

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

function messagePhotoUrls(msg: { photoUrl?: string | null; photoUrls?: string[] | null }): string[] {
  const urls = (msg.photoUrls ?? []).filter(Boolean);
  if (urls.length > 0) return urls;
  return msg.photoUrl ? [msg.photoUrl] : [];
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

type ChatMsg = {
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
}: {
  msg: ChatMsg;
  mine: boolean;
  mentions?: ChatAuthor[];
  onOpenPhotos: (urls: string[], index: number) => void;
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
          onOpen={(index) => onOpenPhotos(photos, index)}
        />
      )}
      {hasText && (
        <MentionText
          body={displayBody}
          mentions={mentions}
          className={clsx('leading-snug', tablet ? 'text-[17px]' : 'text-[14.5px]')}
        />
      )}
      {hasTranslation && hasText && (
        <div className="mt-0.5 flex items-center gap-0.5">
          {!showOriginal ? (
            <span
              className={clsx(
                'min-w-0 flex-1 truncate text-right leading-none tracking-wide',
                tablet ? 'text-[10px]' : 'text-[7px]',
                mine ? 'text-white/40' : 'text-sidebar-muted/65',
              )}
            >
              {t('aiTranslated')}
            </span>
          ) : (
            <span className="min-w-0 flex-1" />
          )}
          <button
            type="button"
            onClick={() => setShowOriginal((v) => !v)}
            title={showOriginal ? t('showTranslation') : t('showOriginal')}
            aria-label={showOriginal ? t('showTranslation') : t('showOriginal')}
            className={clsx(
              'inline-flex shrink-0 items-center justify-center rounded-md transition-colors',
              tablet ? 'h-8 w-8' : 'h-5 w-5',
              mine
                ? 'text-white/65 hover:bg-white/10 hover:text-white'
                : 'text-sidebar-muted hover:bg-white/10 hover:text-white',
            )}
          >
            <svg width={tablet ? 16 : 12} height={tablet ? 16 : 12} viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M7 8h11l-2.5-2.5M18 16H7l2.5 2.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      )}
    </>
  );
}

type ReqRow = {
  id: string;
  createdAt: string;
  status: string;
  priority: string;
  room: { roomNumber: string };
  type: { label: string };
  claimedBy: { id: string; name: string; titlePrefix: string } | null;
};

type DmgRow = {
  id: string;
  reportedAt: string;
  status: string;
  damageType: string;
  description: string;
  photoUrl: string | null;
  room: { roomNumber: string };
  reportedBy: { name: string; titlePrefix: string };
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

type ChatT = ReturnType<typeof useTranslations<'chat'>>;

function statusLine(r: ReqRow, t: ChatT): string {
  const s = r.status;
  if (s === 'OPEN' || s === 'CREATED') return t('requestStatus.open');
  if (s === 'CLAIMED') {
    return r.claimedBy
      ? t('requestStatus.claimedBy', {
          prefix: userTitlePrefixLabel(r.claimedBy.titlePrefix),
          name: r.claimedBy.name,
        })
      : t('requestStatus.claimed');
  }
  if (s === 'IN_PROGRESS') {
    return r.claimedBy
      ? t('requestStatus.inProgressBy', {
          prefix: userTitlePrefixLabel(r.claimedBy.titlePrefix),
          name: r.claimedBy.name,
        })
      : t('requestStatus.inProgress');
  }
  if (s === 'RESOLVED') return t('requestStatus.done');
  if (s === 'CANCELLED') return t('requestStatus.cancelled');
  return s.replace(/_/g, ' ');
}

function damageStatusLine(d: DmgRow, t: ChatT): string {
  const s = d.status;
  if (s === 'REPORTED') return t('damageStatus.reported');
  if (s === 'ACKNOWLEDGED') return t('damageStatus.acknowledged');
  if (s === 'RESOLVED') return t('damageStatus.resolved');
  return s.charAt(0) + s.slice(1).toLowerCase();
}

const DAMAGE_STATUSES = ['REPORTED', 'ACKNOWLEDGED', 'RESOLVED'] as const;

function damageStatusOptionLabel(status: (typeof DAMAGE_STATUSES)[number], t: ChatT): string {
  if (status === 'REPORTED') return t('damageStatus.reportedOption');
  if (status === 'ACKNOWLEDGED') return t('damageStatus.acknowledgedOption');
  return t('damageStatus.resolvedOption');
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
  const tCommon = useTranslations('common');
  const damageLabel = useDamageTypeLabel();
  const canCreateRequest = usePermission('SERVICE_REQUEST_CREATE');
  const canCreateDamage = usePermission('DAMAGE_REPORT_CREATE');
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
  const [body, setBody] = useState('');
  const [mentionUserIds, setMentionUserIds] = useState<string[]>([]);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoPreviewUrls, setPhotoPreviewUrls] = useState<string[]>([]);
  const photoPreviewUrlsRef = useRef<string[]>([]);
  photoPreviewUrlsRef.current = photoPreviewUrls;
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [lightbox, setLightbox] = useState<{
    urls: string[];
    index: number;
    videoFlags?: boolean[];
  } | null>(null);
  const [newReqOpen, setNewReqOpen] = useState(false);
  const [newDmgOpen, setNewDmgOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [composerFocused, setComposerFocused] = useState(false);
  const composerBlurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const composerFormRef = useRef<HTMLFormElement>(null);
  const [composerFormHeight, setComposerFormHeight] = useState(0);
  // Keyboard pin only while focused. Wide composer layout stays if there is draft text/photos.
  const pinComposer = !tablet && composerFocused;
  const keyboardInset = useKeyboardBottomInset(pinComposer);
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const phoneWide =
    !tablet && (composerFocused || body.length > 0 || photoFiles.length > 0 || !!replyTo);
  const [menu, setMenu] = useState<{
    message: ChatMsg;
    x: number;
    y: number;
  } | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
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

  const { data: messages, isPending: loadingMsg } = useQuery({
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

  const loadOlderMessages = useCallback(async () => {
    if (loadingOlderRef.current || !hasMoreOlder) return;
    const oldest = messageList[0];
    if (!oldest?.createdAt) return;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const older = await api<ChatMsg[]>(
        teamChatMessagesUrl(locale, { before: oldest.createdAt }),
      );
      if (older.length < TEAM_CHAT_PAGE_SIZE) setHasMoreOlder(false);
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
      withDividers.push(item);
    }
    return withDividers;
  }, [messageList, chatReady, requests, damages, tChat]);

  const groupTails = useMemo(() => computeIsGroupTail(timeline), [timeline]);
  const groupHeads = useMemo(() => computeIsGroupHead(timeline), [timeline]);

  useEffect(() => {
    if (!embedOperationsSocket) return;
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
    socket.on('team_chat.message', onChat);
    socket.on('team_chat.reaction', onReact);
    socket.on('team_chat.deleted', onDeleted);
    socket.on('service_request.created', onReq);
    socket.on('service_request.claimed', onReq);
    socket.on('service_request.resolved', onReq);
    socket.on('service_request.updated', onReq);
    socket.on('damage_report.created', onDmg);
    socket.on('damage_report.updated', onDmg);
    return () => {
      socket?.off('team_chat.message', onChat);
      socket?.off('team_chat.reaction', onReact);
      socket?.off('team_chat.deleted', onDeleted);
      socket?.off('service_request.created', onReq);
      socket?.off('service_request.claimed', onReq);
      socket?.off('service_request.resolved', onReq);
      socket?.off('service_request.updated', onReq);
      socket?.off('damage_report.created', onDmg);
      socket?.off('damage_report.updated', onDmg);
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
    if (distanceFromOldest(el) < LOAD_OLDER_THRESHOLD_PX) {
      void loadOlderMessages();
    }
  }, [loadOlderMessages]);

  const timelineTailKey = timeline.length > 0 ? timeline[timeline.length - 1].key : null;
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
    else setShowJumpToBottom(true);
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
      setPhotoFiles((prev) => {
        const room = Math.max(0, TEAM_CHAT_MAX_PHOTOS_PER_MESSAGE - prev.length);
        const add = accepted.slice(0, room);
        if (accepted.length > room) {
          toast.push(tChat('tooManyPhotos', { max: TEAM_CHAT_MAX_PHOTOS_PER_MESSAGE }), 'warning');
        }
        if (add.length === 0) return prev;
        setPhotoPreviewUrls((urls) => [...urls, ...add.map((f) => URL.createObjectURL(f))]);
        return [...prev, ...add];
      });
    },
    [tChat, toast],
  );

  const openPhotoLightbox = useCallback(
    (urls: string[], index: number, videoFlags?: boolean[]) => {
      if (urls.length === 0) return;
      setLightbox({ urls, index, videoFlags });
    },
    [],
  );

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
      for (const url of ctx?.previews ?? []) URL.revokeObjectURL(url);
      setBody((current) => (current.trim() ? current : payload.text));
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
    mutationFn: (messageId: string) =>
      api(`/team-chat/messages/${messageId}`, { method: 'DELETE' }),
    onSuccess: (_data, messageId) => {
      setMenu(null);
      setPendingDeleteId(null);
      removeTeamChatMessage(qc, messageId);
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
    const mobile =
      typeof window !== 'undefined' &&
      (window.matchMedia('(max-width: 767px)').matches ||
        window.matchMedia('(pointer: coarse)').matches);
    // Hide bottom category tabs as soon as the composer is focused on phone —
    // don't wait for visualViewport overlap (unreliable on some iOS builds).
    const active = composerFocused && mobile;
    if (active) document.documentElement.dataset.chatKeyboard = '1';
    else delete document.documentElement.dataset.chatKeyboard;
    return () => {
      delete document.documentElement.dataset.chatKeyboard;
    };
  }, [composerFocused]);

  useEffect(() => {
    return () => {
      if (composerBlurTimerRef.current) clearTimeout(composerBlurTimerRef.current);
      delete document.documentElement.dataset.chatKeyboard;
    };
  }, []);

  useLayoutEffect(() => {
    if (!pinComposer) {
      setComposerFormHeight(0);
      return;
    }
    const form = composerFormRef.current;
    if (!form) return;
    const measure = () => setComposerFormHeight(form.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(form);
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
      className={clsx(
        'flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#121a26] [background-image:radial-gradient(ellipse_at_top,_rgba(59,111,160,0.14),_transparent_55%)]',
        className,
      )}
    >
      <div
        className={clsx(
          'relative flex h-0 min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain [overflow-anchor:none]',
          tablet ? 'px-5 py-5 sm:px-8' : 'px-3 py-4 sm:px-5',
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
                  className="my-3 flex justify-center [content-visibility:auto] [contain-intrinsic-size:auto_2.5rem]"
                >
                  <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium uppercase tracking-wide text-sidebar-muted ring-1 ring-white/10">
                    {item.label}
                  </span>
                </li>
              );
            }

            if (item.kind === 'req') {
              const r = item.req;
              const active = r.status !== 'RESOLVED' && r.status !== 'CANCELLED';
              return (
                <li
                  key={item.key}
                  className="my-2 flex justify-center [content-visibility:auto] [contain-intrinsic-size:auto_7rem]"
                >
                  <div
                    className={clsx(
                      'w-full max-w-xl rounded-2xl border px-4 py-3 shadow-none',
                      active
                        ? 'border-amber-400/30 bg-amber-500/10'
                        : 'border-sidebar-border/60 bg-white/5 text-sidebar-muted',
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-sidebar-muted">
                          {tChat('serviceRequest')}
                        </p>
                        <p className="mt-1 text-base font-semibold text-white">
                          {tChat('room', { roomNumber: r.room.roomNumber })}
                          <span className="font-normal text-sidebar-muted"> · {r.type.label}</span>
                        </p>
                        <p className="mt-1 text-sm text-sidebar-muted">{statusLine(r, tChat)}</p>
                        <div className="mt-2 flex items-center gap-2">
                          <PriorityBadge priority={r.priority} />
                          <span className="text-[10px] text-sidebar-muted/80">{formatClock(r.createdAt)}</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        {isHk && active && (r.status === 'OPEN' || r.status === 'CREATED') && (
                          <Button
                            type="button"
                            variant="action"
                            className="min-h-[36px] px-3 text-xs"
                            disabled={claim.isPending}
                            onClick={() => claim.mutate(r.id)}
                          >
                            {tChat('claim')}
                          </Button>
                        )}
                        {isHk &&
                          active &&
                          r.claimedBy?.id === user?.id &&
                          (r.status === 'CLAIMED' || r.status === 'IN_PROGRESS') && (
                            <Button
                              type="button"
                              variant="action"
                              className="min-h-[36px] px-3 text-xs"
                              disabled={resolve.isPending}
                              onClick={() => resolve.mutate(r.id)}
                            >
                              {tChat('markDone')}
                            </Button>
                          )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            }

            if (item.kind === 'dmg') {
              const d = item.dmg;
              const active = d.status !== 'RESOLVED';
              return (
                <li
                  key={item.key}
                  className="my-2 flex justify-center [content-visibility:auto] [contain-intrinsic-size:auto_14rem]"
                >
                  <div
                    className={clsx(
                      'w-full max-w-xl overflow-hidden rounded-2xl border shadow-none',
                      active
                        ? 'border-rose-400/30 bg-rose-500/10'
                        : 'border-sidebar-border/60 bg-white/5 text-sidebar-muted',
                    )}
                  >
                    {d.photoUrl && (
                      <div className="aspect-[16/9] max-h-40 bg-white/5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={d.photoUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <div className="px-4 py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-sidebar-muted">
                            {tChat('damageReport')}
                          </p>
                          <p className="mt-1 text-base font-semibold text-white">
                            {tChat('room', { roomNumber: d.room.roomNumber })}
                            <span className="font-normal text-sidebar-muted"> · {damageLabel(d.damageType)}</span>
                          </p>
                          <p className="mt-1 text-sm leading-snug text-white">{truncateBody(d.description, 160)}</p>
                          <p className="mt-1 text-sm text-sidebar-muted">
                            {formatUserWithTitlePrefix(d.reportedBy.name, d.reportedBy.titlePrefix)} ·{' '}
                            {damageStatusLine(d, tChat)}
                          </p>
                          <span className="mt-2 inline-block text-[10px] text-sidebar-muted/80">
                            {formatClock(d.reportedAt)}
                          </span>
                        </div>
                        {canUpdateDamage && (
                          <select
                            className="min-h-[36px] shrink-0 rounded-btn border border-sidebar-border bg-sidebar px-2 text-xs text-white"
                            value={d.status}
                            disabled={patchDamageStatus.isPending}
                            onChange={(e) =>
                              patchDamageStatus.mutate({ id: d.id, status: e.target.value })
                            }
                          >
                            {DAMAGE_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {damageStatusOptionLabel(s, tChat)}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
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
                className={clsx(
                  'group relative flex w-full touch-pan-y [content-visibility:auto] [contain-intrinsic-size:auto_4.5rem]',
                  mine ? 'justify-end' : 'justify-start',
                  isHead ? 'mt-3' : 'mt-0.5',
                  (m.reactions ?? []).length > 0 && 'mb-1.5',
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
                    'flex items-end gap-2',
                    tablet ? 'max-w-[88%] sm:max-w-[78%]' : 'max-w-[85%] sm:max-w-[72%]',
                    mine ? 'flex-row-reverse' : 'flex-row',
                  )}
                >
                  <div className={clsx('shrink-0', tablet ? 'w-11' : 'w-8')}>
                    {!mine && isTail ? (
                      <Avatar
                        name={m.author.name}
                        url={m.author.avatarUrl}
                        size={tablet ? 44 : 32}
                      />
                    ) : null}
                  </div>

                  <div className="relative min-w-0">
                    <div
                      className={clsx(
                        'relative select-none shadow-none',
                        tablet ? 'min-w-[72px] px-4 py-2.5 text-base' : 'min-w-[56px] px-3.5 py-2 text-sm',
                        mine
                          ? 'bg-indigo-500/20 text-white'
                          : 'bg-white/5 text-white border border-sidebar-border/60',
                        mine
                          ? isTail
                            ? 'rounded-2xl rounded-br-md'
                            : 'rounded-2xl'
                          : isTail
                            ? 'rounded-2xl rounded-bl-md'
                            : 'rounded-2xl',
                        menu?.message.id === m.id && 'ring-2 ring-action/35',
                        m.id.startsWith('temp-') && 'opacity-70',
                      )}
                    >
                      {!mine && isHead && (
                        <div className="mb-0.5 flex items-baseline gap-1.5">
                          <span
                            className={clsx(
                              'font-semibold text-white',
                              tablet ? 'text-[15px]' : 'text-[12px]',
                            )}
                          >
                            {m.author.name}
                          </span>
                          <span
                            className={clsx(
                              'font-medium uppercase tracking-wide text-sidebar-muted',
                              tablet ? 'text-xs' : 'text-[10px]',
                            )}
                          >
                            {userTitlePrefixLabel(m.author.titlePrefix)}
                          </span>
                        </div>
                      )}

                      {m.replyTo != null && (
                        <div
                          className={clsx(
                            'mb-1.5 rounded-md border-l-[3px] px-2 py-1',
                            tablet ? 'text-sm' : 'text-[11px]',
                            mine
                              ? 'border-white/30 bg-white/5'
                              : 'border-action/60 bg-action/10',
                          )}
                        >
                          <span className="font-semibold text-white">{m.replyTo.author.name}</span>
                          <p className="mt-0.5 truncate text-sidebar-muted">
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
                        onOpenPhotos={openPhotoLightbox}
                        tablet={tablet}
                      />

                      <span
                        className={clsx(
                          'mt-0.5 block text-right leading-none text-sidebar-muted/80 tabular-nums',
                          tablet ? 'text-xs' : 'text-[10px]',
                        )}
                      >
                        {formatClock(m.createdAt)}
                      </span>
                    </div>

                    {(m.reactions ?? []).length > 0 && (
                      <div
                        className={clsx(
                          'mt-1.5 flex flex-wrap items-center gap-1 px-0.5',
                          mine ? 'justify-end' : 'justify-start',
                        )}
                      >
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
                              title={tip}
                              aria-label={
                                names
                                  ? tChat('reactedByNames', { emoji: rx.emoji, names })
                                  : tip
                              }
                              disabled={!canPost || toggleReaction.isPending}
                              onClick={() =>
                                toggleReaction.mutate({ messageId: m.id, emoji: rx.emoji })
                              }
                              onMouseEnter={(e) => {
                                const r = e.currentTarget.getBoundingClientRect();
                                openReactionInfo(
                                  rx.emoji,
                                  rx.users,
                                  r.left + r.width / 2,
                                  r.top,
                                  false,
                                );
                              }}
                              onMouseLeave={scheduleCloseReactionInfo}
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
                                'inline-flex items-center gap-1 rounded-full border shadow-none transition-colors',
                                tablet
                                  ? 'min-h-9 px-3 py-1.5 text-sm'
                                  : 'px-2 py-0.5 text-[11px]',
                                rx.me
                                  ? 'border-action/40 bg-action/20 font-medium text-white'
                                  : 'border-sidebar-border/60 bg-white/5 text-sidebar-muted hover:bg-white/10',
                              )}
                            >
                              <span>{rx.emoji}</span>
                              <span className="tabular-nums">{rx.count}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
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
        <div className="pointer-events-none relative z-10 -mt-10 flex justify-center">
          <button
            type="button"
            onClick={() => scrollToLatest('smooth')}
            className={clsx(
              'pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-sidebar-border bg-sidebar font-medium text-white shadow-none transition hover:bg-sidebar-hover',
              tablet ? 'min-h-11 px-4 py-2.5 text-sm' : 'px-3 py-1.5 text-xs',
            )}
            aria-label={tChat('jumpToLatest')}
          >
            <span aria-hidden>↓</span>
            {tChat('newMessages')}
          </button>
        </div>
      )}

      {canPost && pinComposer && composerFormHeight > 0 && (
        <div className="shrink-0" style={{ height: composerFormHeight }} aria-hidden />
      )}

      {canPost && (
        <form
          ref={composerFormRef}
          onSubmit={onSend}
          data-chat-composer-dock
          className={clsx(
            'border-t border-sidebar-border/60 bg-[#121a26] backdrop-blur',
            pinComposer ? 'fixed inset-x-0 z-50' : 'shrink-0',
          )}
          style={pinComposer ? { bottom: keyboardInset } : undefined}
        >
          {replyTo && (
            <div
              className={clsx(
                'mx-auto flex w-full items-start justify-between gap-2 border-b border-sidebar-border/60 bg-action/10',
                tablet ? 'max-w-4xl px-4 py-3 text-sm' : 'max-w-3xl px-3 py-2 text-xs',
              )}
            >
              <div className="min-w-0 border-l-[3px] border-action/60 pl-2">
                <p className="font-semibold text-white">
                  {tChat('replyingToName', { name: replyTo.author.name })}
                </p>
                <p className="mt-0.5 truncate text-sidebar-muted">
                  {replyTo.body.trim()
                    ? truncateBody(replyTo.body, 160)
                    : replyTo.photoUrl
                      ? tChat('photoMessage')
                      : '—'}
                </p>
              </div>
              <button
                type="button"
                className={clsx(
                  'shrink-0 rounded-md font-medium text-sidebar-muted hover:bg-white/10 hover:text-white',
                  tablet ? 'min-h-10 px-3 py-2' : 'px-2 py-1',
                )}
                onClick={() => setReplyTo(null)}
              >
                {tCommon('cancel')}
              </button>
            </div>
          )}
          {photoPreviewUrls.length > 0 && (
            <div
              className={clsx(
                'mx-auto w-full border-b border-sidebar-border/60',
                tablet ? 'max-w-4xl px-4 py-3' : 'max-w-3xl px-3 py-2',
              )}
            >
              <div className="flex flex-wrap gap-2">
                {photoPreviewUrls.map((url, i) => {
                  const previewIsVideo = photoFiles[i]
                    ? isTeamChatVideoFile(photoFiles[i]!)
                    : isTeamChatVideoUrl(url);
                  return (
                    <div
                      key={url}
                      className={clsx(
                        'relative overflow-hidden rounded-lg border border-sidebar-border/60 bg-white/5',
                        tablet ? 'h-20 w-20' : 'h-16 w-16',
                      )}
                    >
                      {previewIsVideo ? (
                        <video
                          src={url}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full cursor-pointer object-cover"
                          onClick={() =>
                            openPhotoLightbox(
                              photoPreviewUrls,
                              i,
                              photoFiles.map((f) => isTeamChatVideoFile(f)),
                            )
                          }
                        />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={url}
                          alt=""
                          className="h-full w-full cursor-pointer object-cover"
                          onClick={() =>
                            openPhotoLightbox(
                              photoPreviewUrls,
                              i,
                              photoFiles.map((f) => isTeamChatVideoFile(f)),
                            )
                          }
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
                        className={clsx(
                          'absolute right-0.5 top-0.5 inline-flex items-center justify-center rounded-full bg-black/70 text-white',
                          tablet ? 'h-7 w-7 text-xs' : 'h-5 w-5 text-[10px]',
                        )}
                        aria-label={tChat('removePhoto')}
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
                {photoFiles.length < TEAM_CHAT_MAX_PHOTOS_PER_MESSAGE && (
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className={clsx(
                      'inline-flex items-center justify-center rounded-lg border border-dashed border-sidebar-border/80 bg-white/5 text-sidebar-muted transition hover:border-action/40 hover:text-white',
                      tablet ? 'h-20 w-20 text-2xl' : 'h-16 w-16 text-lg',
                    )}
                    aria-label={tChat('attachPhoto')}
                  >
                    +
                  </button>
                )}
              </div>
              <p className={clsx('mt-1.5 text-sidebar-muted', tablet ? 'text-sm' : 'text-xs')}>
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
            Idle (phone): one row — round icons | textarea | send.
            Focused (phone): short wide rectangular tool bars above; full-width textarea below.
            Morph is CSS-animated (width / height / radius).
            Tablet / desktop: always a single horizontal row.
          */}
          {(() => {
            // Keep the wide (icons-above) layout after keyboard dismiss if a draft remains.
            const phoneFocus = phoneWide;
            const toolMorph =
              'inline-flex items-center justify-center border border-sidebar-border bg-sidebar text-sidebar-muted transition-[flex,width,height,border-radius,color,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-action/40 hover:text-white';
            // Idle + send + textarea all share 44px (h-11). Wide: short wide bars.
            const toolShape = tablet
              ? 'h-12 w-12 shrink-0 rounded-full'
              : phoneFocus
                ? 'h-8 min-h-[2rem] flex-1 basis-0 rounded-xl sm:h-11 sm:w-11 sm:flex-none sm:basis-auto sm:rounded-full'
                : 'h-11 w-11 shrink-0 rounded-full';

            return (
              <div
                className={clsx(
                  'mx-auto flex w-full transition-[gap] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                  tablet
                    ? 'max-w-4xl flex-row items-center gap-3 px-4 py-3'
                    : clsx(
                        'max-w-3xl px-3 py-2 sm:flex-row sm:items-center sm:gap-2 sm:px-4 sm:py-2.5',
                        phoneFocus ? 'flex-col items-stretch gap-2' : 'flex-row items-center gap-2',
                      ),
                )}
              >
                <div
                  className={clsx(
                    'flex items-center transition-[width,gap] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                    tablet
                      ? 'shrink-0 gap-2'
                      : phoneFocus
                        ? 'w-full gap-1.5 sm:w-auto sm:shrink-0 sm:gap-1.5'
                        : 'h-11 shrink-0 gap-1.5',
                  )}
                >
                  <button
                    type="button"
                    data-chat-tool={composerFocused ? '' : undefined}
                    onClick={() => setProfileOpen(true)}
                    className={clsx(toolMorph, toolShape, 'overflow-hidden p-0')}
                    aria-label={tChat('editProfilePhoto')}
                    title={tChat('yourProfilePhoto')}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    <Avatar
                      name={user?.name ?? '?'}
                      url={user?.avatarUrl}
                      size={tablet ? 48 : phoneFocus ? 26 : 44}
                    />
                  </button>

                  {canCreateRequest && (
                    <button
                      type="button"
                      data-chat-tool={composerFocused ? '' : undefined}
                      onClick={() => setNewReqOpen(true)}
                      className={clsx(toolMorph, toolShape)}
                      aria-label={tChat('newServiceRequest')}
                      title={tChat('newServiceRequest')}
                      onMouseDown={(e) => e.preventDefault()}
                    >
                      <svg width={tablet ? 22 : 18} height={tablet ? 22 : 18} viewBox="0 0 24 24" fill="none" aria-hidden>
                        <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                      </svg>
                    </button>
                  )}

                  {canCreateDamage && (
                    <button
                      type="button"
                      data-chat-tool={composerFocused ? '' : undefined}
                      onClick={() => setNewDmgOpen(true)}
                      className={clsx(toolMorph, toolShape, 'hover:border-rose-400/40 hover:text-rose-200')}
                      aria-label={tChat('newMaintenanceReport')}
                      title={tChat('newMaintenanceReport')}
                      onMouseDown={(e) => e.preventDefault()}
                    >
                      <svg width={tablet ? 22 : 18} height={tablet ? 22 : 18} viewBox="0 0 24 24" fill="none" aria-hidden>
                        <path
                          d="M14.7 6.3a1 1 0 011.4 0l1.6 1.6a1 1 0 010 1.4l-8.5 8.5H6v-1.6l8.7-8.9z"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinejoin="round"
                        />
                        <path d="M4 20h16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                      </svg>
                    </button>
                  )}

                  <button
                    type="button"
                    data-chat-tool={composerFocused ? '' : undefined}
                    onClick={() => photoInputRef.current?.click()}
                    className={clsx(toolMorph, toolShape)}
                    aria-label={tChat('attachPhoto')}
                    title={tChat('attachPhoto')}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    <svg width={tablet ? 22 : 18} height={tablet ? 22 : 18} viewBox="0 0 24 24" fill="none" aria-hidden>
                      <path
                        d="M4 7.5A2.5 2.5 0 016.5 5h2.1l.9-1.4A1.5 1.5 0 0110.75 3h2.5a1.5 1.5 0 011.25.6L15.4 5h2.1A2.5 2.5 0 0120 7.5v9A2.5 2.5 0 0117.5 19h-11A2.5 2.5 0 014 16.5v-9z"
                        stroke="currentColor"
                        strokeWidth="1.7"
                      />
                      <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.7" />
                    </svg>
                  </button>
                </div>

                <div
                  data-chat-composer-row={composerFocused ? '' : undefined}
                  className={clsx(
                    'flex min-w-0 transition-[width,flex-grow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                    phoneFocus || body.includes('\n') ? 'items-end' : 'items-center',
                    tablet ? 'flex-1 gap-3' : phoneFocus ? 'w-full gap-2 sm:flex-1' : 'h-11 min-w-0 flex-1 gap-2',
                  )}
                >
                  <MentionComposer
                    value={body}
                    onChange={setBody}
                    mentionUserIds={mentionUserIds}
                    onMentionUserIdsChange={setMentionUserIds}
                    placeholder={replyTo ? tChat('placeholderReply') : tChat('placeholderMessage')}
                    maxLength={2000}
                    expanded={phoneWide}
                    density={tablet ? 'tablet' : 'default'}
                    className={
                      phoneFocus
                        ? 'transition-[box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus:shadow-[0_0_0_1px_rgba(59,111,160,0.35)]'
                        : undefined
                    }
                    onFocus={() => {
                      if (composerBlurTimerRef.current) clearTimeout(composerBlurTimerRef.current);
                      setComposerFocused(true);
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
                      'inline-flex shrink-0 items-center justify-center rounded-full shadow-none transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                      tablet ? 'h-14 w-14' : 'h-11 w-11',
                      body.trim() || photoFiles.length > 0
                        ? 'bg-action text-white hover:bg-action/90 active:bg-action/95'
                        : 'bg-white/10 text-sidebar-muted',
                    )}
                    aria-label={tChat('sendMessage')}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    <svg
                      width={tablet ? 24 : 20}
                      height={tablet ? 24 : 20}
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden
                    >
                      <path
                        d="M3.5 3.5l17 8.5-17 8.5 3-8.5-3-8.5z"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            );
          })()}
        </form>
      )}

      {canCreateRequest && <NewRequestModal open={newReqOpen} onClose={() => setNewReqOpen(false)} />}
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
          setPendingDeleteId(menu.message.id);
          closeMenu();
        }}
      />
      {pendingDeleteId ? (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          role="presentation"
          onClick={() => {
            if (!deleteMessage.isPending) setPendingDeleteId(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-chat-delete-title"
            className="w-full max-w-sm rounded-t-2xl border border-sidebar-border/80 bg-[#1A2332] p-5 shadow-lift sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="team-chat-delete-title" className="text-base font-semibold text-white">
              {tChat('delete')}
            </h3>
            <p className="mt-2 text-sm text-sidebar-muted">{tChat('deleteConfirm')}</p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                className="border-sidebar-border bg-transparent text-white hover:bg-white/10"
                disabled={deleteMessage.isPending}
                onClick={() => setPendingDeleteId(null)}
              >
                {tCommon('cancel')}
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={deleteMessage.isPending}
                onClick={() => deleteMessage.mutate(pendingDeleteId)}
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
          alt={tChat('photoAlt')}
          closeLabel={tCommon('close')}
          prevLabel={tChat('prevPhoto')}
          nextLabel={tChat('nextPhoto')}
          onClose={() => setLightbox(null)}
          onIndexChange={(index) => setLightbox((cur) => (cur ? { ...cur, index } : cur))}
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
        'fixed z-[80] w-[min(100vw-1.5rem,17.5rem)] overflow-hidden rounded-2xl',
        'border border-white/10 bg-[#1a2332]/95 shadow-[0_18px_50px_-12px_rgba(0,0,0,0.65)] backdrop-blur-md',
        'transition duration-150 ease-out',
        visible ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0',
      )}
      style={{ left: pos.left, top: pos.top }}
    >
      <div className="flex items-center gap-3 border-b border-white/[0.08] bg-gradient-to-r from-action/20 via-action/5 to-transparent px-3.5 py-3">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[26px] leading-none shadow-inner ring-1 ring-white/15"
          aria-hidden
        >
          {info.emoji}
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold tracking-tight text-white">{title}</p>
          <p className="mt-0.5 text-[11px] text-sidebar-muted">{peopleCountLabel}</p>
        </div>
      </div>
      <ul className="max-h-56 overflow-y-auto overscroll-contain py-1.5">
        {info.users.map((u) => {
          const role = userTitlePrefixLabel(u.titlePrefix);
          return (
            <li
              key={u.id}
              className="flex items-center gap-2.5 px-3 py-2 transition-colors hover:bg-white/[0.04]"
            >
              <Avatar name={u.name} url={u.avatarUrl} size={32} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-white">
                  {u.name}
                  {u.isYou ? (
                    <span className="ml-1.5 rounded-md bg-action/20 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-action">
                      {youLabel}
                    </span>
                  ) : null}
                </p>
                {role ? (
                  <p className="truncate text-[11px] text-sidebar-muted">{role}</p>
                ) : null}
              </div>
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/5 text-[14px] ring-1 ring-white/10"
                aria-hidden
              >
                {info.emoji}
              </span>
            </li>
          );
        })}
      </ul>
    </div>,
    document.body,
  );
}
