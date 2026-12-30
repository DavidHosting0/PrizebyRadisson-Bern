import {
  FormEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { useAuth, usePermission } from '@/lib/auth-context';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/Button';
import { chatUi, dayLabel, isOnMarkedText, type ChatUiStrings } from '@/lib/chat-ui';
import {
  TEAM_CHAT_MAX_PHOTOS_PER_MESSAGE,
  keepOlderTeamChatPages,
  mergeTeamChatMessage,
  prependTeamChatMessages,
} from '@housekeeping/shared';
import { joinAlbum, messageIds, messagePhotoUrls, type Album } from '@web/lib/photo-albums';
import {
  AuthorLine,
  DamageCard,
  OpenStrip,
  RequestCard,
  SlimLine,
  damageStatusLabel,
  formatAuthor,
  isDamageOpen,
  isRequestOpen,
  requestStatusLabel,
  type DamageStatus,
  type DmgRow,
  type ReqRow,
} from '@/components/team-chat/ChatFeed';
import {
  CHAT_PHOTO_ACCEPT,
  CreateDamageSheet,
  CreateMenuButton,
  CreateRequestSheet,
  photoRejectMessage,
  prepareUploadImage,
  type CreateKind,
} from '@/components/team-chat/ChatCreate';
import { ChatPhotos, PickedPhotos, type PickedPhoto } from '@/components/team-chat/ChatPhotos';
import { AnnouncementBanner } from '@/components/team-chat/Announcements';
import { ConfirmDelete } from '@/components/team-chat/ConfirmDelete';
import { MessageMenu } from '@/components/team-chat/MessageMenu';
import { AreaHeader, Icon, SendButton, composeBox } from '@/components/ui/panel-ui';
import { useI18n } from '@/i18n';

type ReactionSummary = {
  emoji: string;
  count: number;
  me: boolean;
  users?: { id: string; name: string; titlePrefix: string }[];
};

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
    createdAt: string;
    author: ChatAuthor;
    deleted?: boolean;
  } | null;
  reactions: ReactionSummary[];
  mentions?: ChatAuthor[];
};

type Mentionable = {
  id: string;
  name: string;
  titlePrefix: string;
  avatarUrl?: string | null;
};

type ReplyTarget = { id: string; body: string; photoUrl?: string | null; author: ChatAuthor };

type TimelineItem =
  | { kind: 'day'; key: string; at: string; label: string }
  | { kind: 'msg'; key: string; at: string; msg: ChatMsg }
  | { kind: 'req'; key: string; at: string; req: ReqRow }
  | { kind: 'dmg'; key: string; at: string; dmg: DmgRow };

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function formatClock(iso: string, locale: string) {
  const tag =
    locale === 'en'
      ? 'en-CH'
      : locale === 'pt'
        ? 'pt-PT'
        : locale === 'es'
          ? 'es-ES'
          : locale === 'tr'
            ? 'tr-TR'
            : locale === 'uk'
              ? 'uk-UA'
              : locale === 'pl'
                ? 'pl-PL'
                : 'de-CH';
  return new Date(iso).toLocaleTimeString(tag, { hour: '2-digit', minute: '2-digit' });
}

function truncateBody(s: string, max = 80) {
  const t = s.trim();
  return t.length <= max ? t : `${t.slice(0, max)}…`;
}

function MentionText({
  body,
  mentions = [],
  className,
}: {
  body: string;
  mentions?: { id: string; name: string }[];
  className?: string;
}) {
  if (mentions.length === 0) {
    return <span className={clsx('whitespace-pre-wrap break-words', className)}>{body}</span>;
  }
  const byName = new Map(mentions.map((m) => [m.name.toLowerCase(), m]));
  const parts: ReactNode[] = [];
  const re = /@([^\s@]+(?:\s+[^\s@]+)*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body)) !== null) {
    const start = match.index;
    if (start > last) parts.push(body.slice(last, start));
    const mentionText = match[1];
    const hit = byName.get(mentionText.toLowerCase());
    if (hit) {
      parts.push(
        <span key={`${start}-${hit.id}`} className="ch-mention">
          @{mentionText}
        </span>,
      );
    } else {
      parts.push(`@${mentionText}`);
    }
    last = start + match[0].length;
  }
  if (last < body.length) parts.push(body.slice(last));
  return <span className={clsx('whitespace-pre-wrap break-words', className)}>{parts}</span>;
}

function MentionComposer({
  value,
  onChange,
  mentionUserIds,
  onMentionUserIdsChange,
  placeholder,
  onSubmitShortcut,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  mentionUserIds: string[];
  onMentionUserIdsChange: (ids: string[]) => void;
  placeholder?: string;
  onSubmitShortcut?: () => void;
  disabled?: boolean;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStart, setMentionStart] = useState<number | null>(null);
  const [highlightIdx, setHighlightIdx] = useState(0);

  const { data: suggestions = [] } = useQuery({
    queryKey: ['team-chat-mentionables', mentionQuery ?? ''],
    queryFn: () =>
      api<Mentionable[]>(`/team-chat/mentionables?q=${encodeURIComponent(mentionQuery ?? '')}`),
    enabled: mentionQuery !== null && !disabled,
    staleTime: 30_000,
  });

  const closeMentions = useCallback(() => {
    setMentionQuery(null);
    setMentionStart(null);
    setHighlightIdx(0);
  }, []);

  const pickMention = useCallback(
    (user: Mentionable) => {
      if (mentionStart === null) return;
      const before = value.slice(0, mentionStart);
      const afterAt = value.slice(mentionStart);
      const afterQuery = afterAt.replace(/^@[^\s]*/, '');
      const next = `${before}@${user.name} ${afterQuery}`.slice(0, 2000);
      onChange(next);
      if (!mentionUserIds.includes(user.id)) {
        onMentionUserIdsChange([...mentionUserIds, user.id]);
      }
      closeMentions();
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
    [mentionStart, value, onChange, mentionUserIds, onMentionUserIdsChange, closeMentions],
  );

  function onInputChange(e: ChangeEvent<HTMLTextAreaElement>) {
    const next = e.target.value;
    onChange(next);
    const pos = e.target.selectionStart ?? next.length;
    const before = next.slice(0, pos);
    const atMatch = before.match(/@([^\s@]*)$/);
    if (atMatch) {
      setMentionStart(pos - atMatch[0].length);
      setMentionQuery(atMatch[1]);
      setHighlightIdx(0);
    } else {
      closeMentions();
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (mentionQuery !== null && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightIdx((i) => Math.min(i + 1, suggestions.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightIdx((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        pickMention(suggestions[highlightIdx]);
      } else if (e.key === 'Escape') {
        closeMentions();
      }
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onSubmitShortcut?.();
      return;
    }
    // Touch / narrow: Enter = newline; desktop: Enter = send.
    const touchLike =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches ||
        window.matchMedia('(max-width: 767px)').matches ||
        navigator.maxTouchPoints > 0);
    if (e.key === 'Enter' && !e.shiftKey && !touchLike) {
      e.preventDefault();
      onSubmitShortcut?.();
    }
  }

  return (
    <div className="relative min-w-0 flex-1">
      <textarea
        ref={textareaRef}
        rows={1}
        disabled={disabled}
        className="ch-input"
        placeholder={placeholder}
        value={value}
        onChange={onInputChange}
        onKeyDown={onKeyDown}
        maxLength={2000}
        autoComplete="off"
      />
      {mentionQuery !== null && suggestions.length > 0 && (
        <ul className="absolute -left-10 bottom-full z-30 mb-3 max-h-40 w-[236px] overflow-y-auto rounded-[14px] border border-p-line bg-p-surface py-1 shadow-lift">
          {suggestions.map((u, i) => (
            <li key={u.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pickMention(u)}
                className={clsx(
                  'flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[12px]',
                  i === highlightIdx ? 'bg-p-hover text-p-text' : 'text-p-text hover:bg-p-hover',
                )}
              >
                <Avatar name={u.name} url={u.avatarUrl} size={22} />
                <span className="min-w-0 truncate font-medium">
                  {formatAuthor(u.name, u.titlePrefix)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MessageBody({
  msg,
  mentions,
  ui,
  locale,
  time,
}: {
  msg: ChatMsg;
  mentions?: ChatAuthor[];
  ui: ChatUiStrings;
  locale: string;
  time?: string;
}) {
  const { m } = useI18n();
  const [showOriginal, setShowOriginal] = useState(false);
  const hasTranslation = !!msg.isTranslated && !!msg.bodyTranslated;
  const displayBody = hasTranslation && showOriginal ? msg.bodyTranslated! : msg.body;
  const hasText = !!displayBody.trim();

  return (
    <>
      <ChatPhotos
        urls={messagePhotoUrls(msg)}
        author={msg.author}
        time={formatClock(msg.createdAt, locale)}
        hasText={hasText}
        ui={ui}
      />
      {hasText && (
        <MentionText body={displayBody} mentions={mentions} className="text-[13px] leading-snug" />
      )}
      {time && <span className="ch-foot ch-time">{time}</span>}
      {hasTranslation && hasText && (
        <span className="ch-translated">
          <Icon name="translate" size={15} />
          <span className="min-w-0 truncate">{showOriginal ? m.direct.originalText : m.direct.aiTranslated}</span>
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              setShowOriginal((v) => !v);
            }}
            className="ml-auto shrink-0 cursor-pointer font-semibold text-p-text hover:underline"
          >
            {showOriginal ? ui.showTranslation : ui.showOriginal}
          </span>
        </span>
      )}
    </>
  );
}

/** Several at a time, because ten photos one after the other take too long. */
const PHOTO_UPLOADS_AT_ONCE = 4;

async function uploadChatPhoto(file: File, failedMessage: string): Promise<string> {
  const { blob, contentType } = await prepareUploadImage(file, failedMessage);
  const presign = await api<{ uploadUrl: string; key: string }>('/team-chat/presign', {
    method: 'POST',
    body: JSON.stringify({ contentType }),
  });
  const put = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: blob,
  });
  if (!put.ok) throw new Error(failedMessage);
  return presign.key;
}

/** Keys of the uploaded photos, in the order in which they were picked. */
async function uploadChatPhotos(files: File[], failedMessage: string): Promise<string[]> {
  const keys: string[] = [];
  let next = 0;
  const upload = async () => {
    for (let i = next++; i < files.length; i = next++) keys[i] = await uploadChatPhoto(files[i]!, failedMessage);
  };
  await Promise.all(Array.from({ length: PHOTO_UPLOADS_AT_ONCE }, upload));
  return keys;
}

/** Messages per request: the newest page on open, then one more page each time you reach the top. */
const CHAT_PAGE_SIZE = 60;
/** Start loading the next older page this close to the top of the list. */
const LOAD_OLDER_THRESHOLD_PX = 200;

/** Begun message; stays while the private chats or another area are open. */
let begunText = '';

/** `top` stands under the header: the switch between team and private. */
export function TeamChatBoard({ top }: { top?: ReactNode }) {
  const { user } = useAuth();
  const canPost = usePermission('TEAM_CHAT_POST');
  const canDelete = usePermission('TEAM_CHAT_DELETE');
  const canReadDamage = usePermission('DAMAGE_REPORT_READ');
  const canUpdateDamage = usePermission('DAMAGE_REPORT_UPDATE');
  const canCreateRequest = usePermission('SERVICE_REQUEST_CREATE');
  const canCreateDamage = usePermission('DAMAGE_REPORT_CREATE');
  const qc = useQueryClient();
  const { m: tx } = useI18n();
  const locale = user?.preferredLocale || 'de';
  const ui = useMemo(() => chatUi(locale), [locale]);
  const isHk = user?.role === 'HOUSEKEEPER' || user?.role === 'SUPERVISOR';
  const scrollerRef = useRef<HTMLDivElement>(null);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const hasPinnedRef = useRef(false);
  const [body, setBody] = useState(begunText);
  useEffect(() => {
    begunText = body;
  }, [body]);
  const [mentionUserIds, setMentionUserIds] = useState<string[]>([]);
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ message: ChatMsg; x: number; y: number } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ChatMsg | null>(null);
  /** Finished requests / damage reports opened again from their one-line form. */
  const [expandedFeed, setExpandedFeed] = useState<Set<string>>(() => new Set());
  /** Card briefly outlined after jumping to it from the open-items strip. */
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const [createKind, setCreateKind] = useState<CreateKind | null>(null);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const loadingOlderRef = useRef(false);
  /** Scroll size before an older page was added, to keep the same message in view. */
  const prependAnchorRef = useRef<{ height: number; top: number } | null>(null);

  const { data: messages, isPending: loadingMsg } = useQuery({
    queryKey: ['team-chat-messages', locale],
    // Polling only fetches the newest page; keep the older pages loaded by scrolling up.
    queryFn: async () => {
      const latest = await api<ChatMsg[]>(
        `/team-chat/messages?limit=${CHAT_PAGE_SIZE}&lang=${locale}`,
      );
      return keepOlderTeamChatPages(
        qc.getQueryData<ChatMsg[]>(['team-chat-messages', locale]),
        latest,
        CHAT_PAGE_SIZE,
      );
    },
    staleTime: 60_000,
    gcTime: 30 * 60_000,
    refetchInterval: 20_000,
  });
  const chatReady = !loadingMsg;
  const messageList = messages ?? [];

  useEffect(() => {
    setHasMoreOlder(true);
  }, [locale]);

  useEffect(() => {
    // A first page shorter than a full page is the whole history.
    if (chatReady && messageList.length < CHAT_PAGE_SIZE) setHasMoreOlder(false);
  }, [chatReady, messageList.length]);

  const loadOlder = useCallback(async () => {
    if (loadingOlderRef.current || !hasMoreOlder) return;
    const oldest = messageList[0];
    if (!oldest?.createdAt) return;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const params = new URLSearchParams({
        limit: String(CHAT_PAGE_SIZE),
        lang: locale,
        before: oldest.createdAt,
      });
      const older = await api<ChatMsg[]>(`/team-chat/messages?${params.toString()}`);
      if (older.length < CHAT_PAGE_SIZE) setHasMoreOlder(false);
      if (older.length > 0) {
        const el = scrollerRef.current;
        if (el) prependAnchorRef.current = { height: el.scrollHeight, top: el.scrollTop };
        qc.setQueryData<ChatMsg[]>(['team-chat-messages', locale], (old) =>
          prependTeamChatMessages(old, older),
        );
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [hasMoreOlder, locale, messageList, qc]);

  const { data: requests = [], isLoading: loadingReq } = useQuery({
    queryKey: ['service-requests'],
    queryFn: () => api<ReqRow[]>('/service-requests'),
    refetchInterval: 8_000,
  });

  const { data: damages = [], isLoading: loadingDmg } = useQuery({
    queryKey: ['damage-reports'],
    queryFn: () => api<DmgRow[]>('/damage-reports'),
    enabled: canReadDamage,
    refetchInterval: 8_000,
  });

  const isLoading = !chatReady || loadingReq || (canReadDamage && loadingDmg);

  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  function pickPhotos(files: File[]) {
    const rejected = files.map((file) => photoRejectMessage(file, ui));
    setErr(rejected.find(Boolean) ?? null);
    const add = files
      .filter((_, i) => !rejected[i])
      .slice(0, TEAM_CHAT_MAX_PHOTOS_PER_MESSAGE - photos.length)
      .map((file) => ({ file, url: URL.createObjectURL(file) }));
    setPhotos((current) => [...current, ...add]);
  }

  const send = useMutation({
    // Text and photos go out together, as one message.
    mutationFn: async (payload: {
      text: string;
      replyToId?: string;
      mentionUserIds: string[];
      photos: PickedPhoto[];
    }) => {
      const photoS3Keys = await uploadChatPhotos(payload.photos.map((p) => p.file), ui.photoUploadFailed);
      return api<ChatMsg>(`/team-chat/messages?lang=${locale}`, {
        method: 'POST',
        body: JSON.stringify({
          body: payload.text,
          replyToId: payload.replyToId,
          mentionUserIds: payload.mentionUserIds,
          photoS3Keys,
        }),
      });
    },
    onMutate: async (payload) => {
      if (!user) return { tempId: '' };
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimistic: ChatMsg = {
        id: tempId,
        body: payload.text,
        photoUrls: payload.photos.map((p) => p.url),
        createdAt: new Date().toISOString(),
        author: {
          id: user.id,
          name: user.name,
          titlePrefix: user.chatTitlePrefix ?? user.titlePrefix ?? '',
          avatarUrl: user.avatarUrl,
        },
        replyTo: replyTo
          ? {
              id: replyTo.id,
              body: replyTo.body,
              photoUrl: replyTo.photoUrl,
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
      setPhotos([]);
      setErr(null);
      qc.setQueriesData<ChatMsg[]>({ queryKey: ['team-chat-messages'] }, (old) =>
        mergeTeamChatMessage(old, optimistic),
      );
      return { tempId };
    },
    onSuccess: (msg, payload) => {
      if (msg && typeof msg === 'object' && 'id' in msg) {
        qc.setQueriesData<ChatMsg[]>({ queryKey: ['team-chat-messages'] }, (old) =>
          mergeTeamChatMessage(old, msg),
        );
      }
      payload.photos.forEach((p) => URL.revokeObjectURL(p.url));
    },
    onError: (e: Error, payload, ctx) => {
      if (ctx?.tempId) {
        qc.setQueriesData<ChatMsg[]>({ queryKey: ['team-chat-messages'] }, (old) =>
          (old ?? []).filter((m) => m.id !== ctx.tempId),
        );
      }
      setBody((current) => (current.trim() ? current : payload.text));
      setPhotos((current) => [...payload.photos, ...current]);
      setErr(e.message);
    },
  });

  const toggleReaction = useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string }) =>
      api(`/team-chat/messages/${messageId}/reactions`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      }),
    onSuccess: () => {
      setMenu(null);
      qc.invalidateQueries({ queryKey: ['team-chat-messages'] });
    },
  });

  const deleteMessage = useMutation({
    mutationFn: (ids: string[]) =>
      Promise.all(ids.map((id) => api(`/team-chat/messages/${id}`, { method: 'DELETE' }))),
    onSuccess: () => {
      setMenu(null);
      setPendingDelete(null);
      qc.invalidateQueries({ queryKey: ['team-chat-messages'] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const claim = useMutation({
    mutationFn: (id: string) => api<ReqRow>(`/service-requests/${id}/claim`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['service-requests'] }),
    onError: (e: Error) => setErr(e.message),
  });

  const resolve = useMutation({
    mutationFn: (id: string) =>
      api<ReqRow>(`/service-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'RESOLVED' }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['service-requests'] }),
    onError: (e: Error) => setErr(e.message),
  });

  const patchDamageStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`/damage-reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['damage-reports'] }),
    onError: (e: Error) => setErr(e.message),
  });

  const timeline = useMemo(() => {
    const combined: TimelineItem[] = [
      ...messageList.map((msg) => ({
        kind: 'msg' as const,
        at: msg.createdAt,
        key: `m-${msg.id}`,
        msg,
      })),
      ...(chatReady
        ? requests.map((req) => ({
            kind: 'req' as const,
            at: req.createdAt,
            key: `r-${req.id}`,
            req,
          }))
        : []),
      ...(chatReady
        ? damages.map((dmg) => ({
            kind: 'dmg' as const,
            at: dmg.reportedAt,
            key: `d-${dmg.id}`,
            dmg,
          }))
        : []),
    ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

    const items: TimelineItem[] = [];
    let lastDay: Date | null = null;
    for (const item of combined) {
      const d = new Date(item.at);
      if (!lastDay || !sameDay(lastDay, d)) {
        items.push({
          kind: 'day',
          at: item.at,
          key: `day-${d.toDateString()}`,
          label: dayLabel(item.at, locale),
        });
        lastDay = d;
      }
      const before = items[items.length - 1];
      const album = item.kind === 'msg' && before?.kind === 'msg' ? joinAlbum(before.msg, item.msg) : null;
      if (album) items[items.length - 1] = { ...before, msg: album } as TimelineItem;
      else items.push(item);
    }
    return items;
  }, [messageList, chatReady, requests, damages, locale]);

  const feedCount = useMemo(
    () => timeline.filter((i) => i.kind !== 'day').length,
    [timeline],
  );

  const openRequests = useMemo(() => requests.filter(isRequestOpen), [requests]);
  const openDamages = useMemo(() => damages.filter(isDamageOpen), [damages]);

  const toggleFeed = useCallback((key: string) => {
    setExpandedFeed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    // An opened card is taller than its line and would end behind the message field.
    requestAnimationFrame(() =>
      scrollerRef.current?.querySelector(`[data-feed-key="${key}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
    );
  }, []);

  const jumpToFeedItem = useCallback((key: string) => {
    const el = scrollerRef.current?.querySelector<HTMLElement>(`[data-feed-key="${key}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setFlashKey(key);
    window.setTimeout(() => setFlashKey((k) => (k === key ? null : k)), 1800);
  }, []);

  const groupHeads = useMemo(() => {
    const heads: Record<string, boolean> = {};
    let prevMsg: ChatMsg | null = null;
    for (const item of timeline) {
      if (item.kind !== 'msg') {
        prevMsg = null;
        continue;
      }
      const cur = item.msg;
      let isHead = true;
      if (prevMsg) {
        const sameAuthor = prevMsg.author.id === cur.author.id;
        const within =
          new Date(cur.createdAt).getTime() - new Date(prevMsg.createdAt).getTime() < 5 * 60_000;
        if (sameAuthor && within) isHead = false;
      }
      heads[cur.id] = isHead;
      prevMsg = cur;
    }
    return heads;
  }, [timeline]);

  // Older messages were added above: move down by the added height so the same message
  // stays in view instead of jumping to the new top.
  useLayoutEffect(() => {
    const anchor = prependAnchorRef.current;
    const el = scrollerRef.current;
    if (!anchor || !el) return;
    prependAnchorRef.current = null;
    el.scrollTop = anchor.top + (el.scrollHeight - anchor.height);
  }, [feedCount]);

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el || isLoading) return;
    if (!nearBottomRef.current && hasPinnedRef.current) return;
    const pin = () => {
      bottomSentinelRef.current?.scrollIntoView({ block: 'end', behavior: 'auto' });
      el.scrollTop = el.scrollHeight;
      nearBottomRef.current = true;
      hasPinnedRef.current = true;
    };
    pin();
    const t1 = window.setTimeout(pin, 80);
    const t2 = window.setTimeout(pin, 320);
    const t3 = window.setTimeout(pin, 900);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [feedCount, isLoading]);

  function onScroll() {
    const el = scrollerRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 60;
    if (hasPinnedRef.current && el.scrollTop < LOAD_OLDER_THRESHOLD_PX) void loadOlder();
  }

  function doSend() {
    const text = body.trim();
    if ((!text && photos.length === 0) || !canPost) return;
    send.mutate({ text, replyToId: replyTo?.id, mentionUserIds, photos });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    doSend();
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-p-canvas">
      <AreaHeader title={tx.nav.chatTitle} />
      {top}
      <AnnouncementBanner />
      {chatReady && (
        <OpenStrip requests={openRequests} damages={openDamages} ui={ui} onJump={jumpToFeedItem} />
      )}

      <div
        ref={scrollerRef}
        onScroll={onScroll}
        className="ch-scroll min-h-0 flex-1 overflow-y-auto px-2.5 pb-3 pt-0.5"
      >
        {!chatReady && (
          <p className="py-4 text-center text-[11px] text-p-muted">{ui.loading}</p>
        )}
        {chatReady && !isLoading && feedCount === 0 && (
          <p className="py-6 text-center text-[11px] text-p-muted">{ui.empty}</p>
        )}

        {loadingOlder && (
          <p className="pb-1 text-center text-[10px] text-p-muted">{ui.loading}</p>
        )}
        <ul className="flex flex-col">
          {chatReady
            ? timeline.map((item) => {
            if (item.kind === 'day') {
              return (
                <li key={item.key} className="ch-day">
                  {item.label}
                </li>
              );
            }

            if (item.kind === 'req') {
              const r = item.req;
              const active = isRequestOpen(r);
              if (!active && !expandedFeed.has(item.key)) {
                return (
                  <li key={item.key} data-feed-key={item.key} className="mt-2 pl-[33px]">
                    <SlimLine
                      label={`${ui.requestShort(r.room.roomNumber)} · ${r.type.label}`}
                      status={requestStatusLabel(r.status, ui)}
                      done={r.status === 'RESOLVED'}
                      flash={flashKey === item.key}
                      title={ui.toggleDetails}
                      onClick={() => toggleFeed(item.key)}
                    />
                  </li>
                );
              }
              const btn = 'min-h-[28px] px-2.5 text-[12px]';
              const actions =
                isHk && active ? (
                  <>
                    {(r.status === 'OPEN' || r.status === 'CREATED') && (
                      <Button
                        type="button"
                        variant="action"
                        className={btn}
                        disabled={claim.isPending}
                        onClick={() => claim.mutate(r.id)}
                      >
                        {ui.claim}
                      </Button>
                    )}
                    {r.claimedBy?.id === user?.id && (r.status === 'CLAIMED' || r.status === 'IN_PROGRESS') && (
                      <Button
                        type="button"
                        variant="action"
                        className={btn}
                        disabled={resolve.isPending}
                        onClick={() => resolve.mutate(r.id)}
                      >
                        {ui.markDone}
                      </Button>
                    )}
                  </>
                ) : null;
              return (
                <li key={item.key} data-feed-key={item.key} className="mt-2.5">
                  <div className="pl-[33px]">
                    <RequestCard
                      req={r}
                      author={r.createdBy && <AuthorLine name={r.createdBy.name} titlePrefix={r.createdBy.titlePrefix} avatarUrl={r.createdBy.avatarUrl} time={formatClock(r.createdAt, locale)} />}
                      ui={ui}
                      flash={flashKey === item.key}
                      actions={actions}
                      onCollapse={!active ? () => toggleFeed(item.key) : undefined}
                    />
                  </div>
                </li>
              );
            }

            if (item.kind === 'dmg') {
              const d = item.dmg;
              const active = isDamageOpen(d);
              if (!active && !expandedFeed.has(item.key)) {
                return (
                  <li key={item.key} data-feed-key={item.key} className="mt-2 pl-[33px]">
                    <SlimLine
                      label={`${ui.damageShort(d.room.roomNumber)} · ${ui.damageType(d.damageType)}`}
                      status={damageStatusLabel(d.status, ui)}
                      done={d.status === 'RESOLVED'}
                      flash={flashKey === item.key}
                      title={ui.toggleDetails}
                      onClick={() => toggleFeed(item.key)}
                    />
                  </li>
                );
              }
              return (
                <li key={item.key} data-feed-key={item.key} className="mt-2.5">
                  <div className="pl-[33px]">
                    <DamageCard
                      dmg={d}
                      author={<AuthorLine name={d.reportedBy.name} titlePrefix={d.reportedBy.titlePrefix} avatarUrl={d.reportedBy.avatarUrl} time={formatClock(d.reportedAt, locale)} />}
                      ui={ui}
                      canUpdate={canUpdateDamage}
                      pending={patchDamageStatus.isPending}
                      flash={flashKey === item.key}
                      time={formatClock(d.reportedAt, locale)}
                      onStatus={(status: DamageStatus) => patchDamageStatus.mutate({ id: d.id, status })}
                      onCollapse={!active ? () => toggleFeed(item.key) : undefined}
                    />
                  </div>
                </li>
              );
            }

            const m = item.msg;
            const mine = user?.id === m.author.id;
            const isHead = groupHeads[m.id];
            const isTemp = messageIds(m).some((id) => id.startsWith('temp-'));

            return (
              <li
                key={item.key}
                className={clsx('flex flex-col', mine ? 'items-end' : 'items-stretch', isHead ? 'mt-2.5' : 'mt-[3px]')}
              >
                <div className={clsx('flex min-w-0 flex-col', mine ? 'max-w-[84%] items-end' : 'max-w-[96%] items-start pl-[33px]')}>
                  {/* Not a button: the text in a button cannot be marked. */}
                  <div
                    tabIndex={0}
                    title={!mine && !isHead ? formatClock(m.createdAt, locale) : undefined}
                    onKeyDown={(e) => {
                      if (isTemp || e.key !== 'Enter' || e.target !== e.currentTarget) return;
                      const at = e.currentTarget.getBoundingClientRect();
                      setMenu({ message: m, x: at.left, y: at.bottom });
                    }}
                    onContextMenu={(e) => {
                      if (isTemp || isOnMarkedText(e)) return;
                      e.preventDefault();
                      setMenu({ message: m, x: e.clientX, y: e.clientY });
                    }}
                    onClick={(e) => {
                      // A click opens the menu, but not at the end of marking text.
                      if (isTemp || window.getSelection()?.toString()) return;
                      if ((e.target as HTMLElement).closest('[data-reaction]')) return;
                      setMenu({ message: m, x: e.clientX, y: e.clientY });
                    }}
                    className={clsx('ch-bubble', mine ? 'is-mine' : 'is-other', isHead && 'is-head', menu?.message.id === m.id && 'is-open', isTemp && 'opacity-70')}
                  >
                    {!mine && isHead && <AuthorLine name={m.author.name} titlePrefix={m.author.titlePrefix} avatarUrl={m.author.avatarUrl} />}
                    {m.replyTo && (
                      <div className="ch-quote">
                        <p className="truncate font-semibold">
                          {m.replyTo.deleted ? ui.deletedMessage : m.replyTo.author.name}
                        </p>
                        <p className="truncate">
                          {m.replyTo.deleted
                            ? '—'
                            : m.replyTo.body.trim()
                              ? truncateBody(m.replyTo.body)
                              : m.replyTo.photoUrl
                                ? ui.photoMessage
                                : '—'}
                        </p>
                      </div>
                    )}
                    <MessageBody msg={m} mentions={m.mentions} ui={ui} locale={locale} time={m.reactions.length ? undefined : formatClock(m.createdAt, locale)} />
                    {m.reactions.length > 0 && (
                      <span className="ch-reactions">
                        {m.reactions.map((r) => {
                          const names = (r.users ?? []).map((u) => (u.id === user?.id ? 'You' : formatAuthor(u.name, u.titlePrefix))).join(', ');
                          return (
                            <span
                              key={r.emoji}
                              role="button"
                              tabIndex={0}
                              data-reaction
                              title={names ? `${r.emoji} — ${names}` : r.emoji}
                              onClick={() => canPost && toggleReaction.mutate({ messageId: m.id, emoji: r.emoji })}
                              className={clsx('ch-reaction', r.me && 'is-me')}
                            >
                              <span>{r.emoji}</span>
                              <span>{r.count}</span>
                            </span>
                          );
                        })}
                        <span className="ch-time ml-auto self-end pl-3">{formatClock(m.createdAt, locale)}</span>
                      </span>
                    )}
                  </div>
                </div>
              </li>
            );
          })
            : null}
        </ul>
        <div ref={bottomSentinelRef} className="h-px w-full shrink-0" aria-hidden />
      </div>

      {canPost ? (
        <form onSubmit={onSubmit} className={clsx(composeBox, 'relative z-10 !-mt-0')}>
      {replyTo && (
        <div className="flex items-start gap-1.5 px-1 pb-1.5 pt-1">
          <div className="ch-quote !m-0 min-w-0 flex-1">
            <p className="truncate font-semibold">
              {ui.replyingTo(formatAuthor(replyTo.author.name, replyTo.author.titlePrefix))}
            </p>
            <p className="truncate">
              {replyTo.body.trim()
                ? truncateBody(replyTo.body)
                : replyTo.photoUrl
                  ? ui.photoMessage
                  : '—'}
            </p>
          </div>
          <button
            type="button"
            aria-label={ui.cancel}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] text-p-muted hover:bg-p-hover hover:text-p-text"
            onClick={() => setReplyTo(null)}
          >
            <Icon name="x" size={13} />
          </button>
        </div>
      )}

      <PickedPhotos
        photos={photos}
        ui={ui}
        onRemove={(photo) => {
          URL.revokeObjectURL(photo.url);
          setPhotos((current) => current.filter((p) => p !== photo));
        }}
      />

          <div className="flex items-end gap-1">
            <input
              ref={photoInputRef}
              type="file"
              accept={CHAT_PHOTO_ACCEPT}
              multiple
              className="hidden"
              onChange={(e) => {
                pickPhotos([...(e.target.files ?? [])]);
                e.target.value = '';
              }}
            />
            <CreateMenuButton
              ui={ui}
              canRequest={canCreateRequest}
              canDamage={canCreateDamage && canReadDamage}
              canPhoto
              onPick={setCreateKind}
              onPhoto={() => photoInputRef.current?.click()}
            />
            <MentionComposer
              value={body}
              onChange={setBody}
              mentionUserIds={mentionUserIds}
              onMentionUserIdsChange={setMentionUserIds}
              placeholder={ui.placeholder}
              onSubmitShortcut={doSend}
            />
            <SendButton label={tx.panel.send} disabled={!body.trim() && photos.length === 0} />
          </div>
          {err && <p className="px-2 pb-1 text-[12px] text-p-red">{err}</p>}
        </form>
      ) : (
        <div className="mx-2.5 mb-2.5 flex shrink-0 items-center gap-2 rounded-[15px] border border-p-line bg-p-surface p-1">
          <CreateMenuButton
            ui={ui}
            canRequest={canCreateRequest}
            canDamage={canCreateDamage && canReadDamage}
            canPhoto={false}
            onPick={setCreateKind}
            onPhoto={() => undefined}
          />
          <p className="min-w-0 flex-1 text-center text-[11px] text-p-muted">{ui.noPostPermission}</p>
        </div>
      )}

      {createKind === 'request' && (
        <CreateRequestSheet ui={ui} onClose={() => setCreateKind(null)} onCreated={() => setCreateKind(null)} />
      )}
      {createKind === 'damage' && (
        <CreateDamageSheet
          ui={ui}
          locale={locale}
          onClose={() => setCreateKind(null)}
          onCreated={() => setCreateKind(null)}
        />
      )}

      <MessageMenu
        open={Boolean(menu)}
        x={menu?.x ?? 0}
        y={menu?.y ?? 0}
        canReact={canPost}
        canDelete={canDelete}
        ui={ui}
        onReact={(emoji) => {
          if (!menu) return;
          toggleReaction.mutate({ messageId: menu.message.id, emoji });
        }}
        onReply={() => {
          if (!menu) return;
          setReplyTo({
            id: menu.message.id,
            body: menu.message.body,
            photoUrl: menu.message.photoUrl,
            author: menu.message.author,
          });
          setMenu(null);
        }}
        onDelete={() => {
          if (!menu) return;
          setPendingDelete(menu.message);
          setMenu(null);
        }}
        onClose={() => setMenu(null)}
      />
      {pendingDelete && (
        <ConfirmDelete
          text={
            ui.deleteConfirm +
            (messagePhotoUrls(pendingDelete).length > 1 ? ` (${ui.photoCount(messagePhotoUrls(pendingDelete))})` : '')
          }
          ui={ui}
          busy={deleteMessage.isPending}
          onCancel={() => setPendingDelete(null)}
          onDelete={() => deleteMessage.mutate(messageIds(pendingDelete))}
        />
      )}
    </div>
  );
}
