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
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import imageCompression from 'browser-image-compression';
import { api } from '@/lib/api';
import { useAuth, usePermission } from '@/lib/auth-context';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/Button';
import { chatUi, dayLabel, type ChatUiStrings } from '@/lib/chat-ui';
import {
  keepOlderTeamChatPages,
  mergeTeamChatMessage,
  prependTeamChatMessages,
  rejectTeamChatImageFile,
} from '@housekeeping/shared';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;
const MORE_EMOJIS = [
  '👍', '👎', '❤️', '🔥', '😂', '😮', '😢', '🙏', '👏', '🎉',
  '✅', '👀', '⁉️', '💯', '🤝', '💪', '😅', '🤔', '😴', '🙌',
  '⭐', '🍀', '☕', '🍕',
] as const;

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

type ChatMsg = {
  id: string;
  body: string;
  bodyTranslated?: string | null;
  sourceLocale?: string | null;
  isTranslated?: boolean;
  photoUrl?: string | null;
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

type TimelineItem =
  | { kind: 'day'; key: string; at: string; label: string }
  | { kind: 'msg'; key: string; at: string; msg: ChatMsg }
  | { kind: 'req'; key: string; at: string; req: ReqRow }
  | { kind: 'dmg'; key: string; at: string; dmg: DmgRow };

const DAMAGE_STATUSES = ['REPORTED', 'ACKNOWLEDGED', 'RESOLVED'] as const;
const PHOTO_COMPRESS_MS = 20_000;
const CHAT_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif';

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

const TITLE_LABELS: Record<string, string> = {
  CLEANER: 'Cleaner',
  HOUSEKEEPING_SUPERVISOR: 'Housekeeping Supervisor',
  RECEPTION: 'Reception',
  HTC_IN_TRAINING: 'HTC in Training',
  HTC: 'HTC',
  ADMIN: 'Admin',
  TECHNICIAN: 'Technician',
};

function formatAuthor(name: string, titlePrefix?: string | null) {
  const p = titlePrefix ? TITLE_LABELS[titlePrefix] ?? titlePrefix.replace(/_/g, ' ') : '';
  return p ? `${p} · ${name}` : name;
}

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

function requestStatusLine(r: ReqRow, ui: ChatUiStrings) {
  if (r.status === 'OPEN' || r.status === 'CREATED') return ui.requestOpen;
  if (r.status === 'CLAIMED') {
    return r.claimedBy
      ? ui.requestClaimedBy(formatAuthor(r.claimedBy.name, r.claimedBy.titlePrefix))
      : ui.requestClaimed;
  }
  if (r.status === 'IN_PROGRESS') {
    return r.claimedBy
      ? ui.requestInProgressBy(formatAuthor(r.claimedBy.name, r.claimedBy.titlePrefix))
      : ui.requestInProgress;
  }
  if (r.status === 'RESOLVED') return ui.requestDone;
  if (r.status === 'CANCELLED') return ui.requestCancelled;
  return r.status.replace(/_/g, ' ');
}

function damageStatusLine(d: DmgRow, ui: ChatUiStrings) {
  if (d.status === 'REPORTED') return ui.damageReported;
  if (d.status === 'ACKNOWLEDGED') return ui.damageAcknowledged;
  if (d.status === 'RESOLVED') return ui.damageResolved;
  return d.status.replace(/_/g, ' ');
}

function damageStatusOptionLabel(status: (typeof DAMAGE_STATUSES)[number], ui: ChatUiStrings) {
  if (status === 'REPORTED') return ui.damageReportedOption;
  if (status === 'ACKNOWLEDGED') return ui.damageAcknowledgedOption;
  return ui.damageResolvedOption;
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
        <span key={`${start}-${hit.id}`} className="font-semibold text-sky-300">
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
        className="max-h-20 min-h-[32px] w-full resize-none rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-white placeholder:text-sidebar-muted focus:border-action focus:outline-none disabled:opacity-50"
        placeholder={placeholder}
        value={value}
        onChange={onInputChange}
        onKeyDown={onKeyDown}
        maxLength={2000}
        autoComplete="off"
      />
      {mentionQuery !== null && suggestions.length > 0 && (
        <ul className="absolute bottom-full left-0 z-30 mb-1 max-h-36 w-full overflow-y-auto rounded-lg border border-white/15 bg-sidebar-hover py-0.5 shadow-lift">
          {suggestions.map((u, i) => (
            <li key={u.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pickMention(u)}
                className={clsx(
                  'flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px]',
                  i === highlightIdx ? 'bg-white/15 text-white' : 'text-slate-200 hover:bg-white/10',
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

function MessageMenu({
  open,
  x,
  y,
  canReact,
  canDelete,
  onReact,
  onReply,
  onDelete,
  onClose,
  ui,
}: {
  open: boolean;
  x: number;
  y: number;
  canReact: boolean;
  canDelete: boolean;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onDelete: () => void;
  onClose: () => void;
  ui: ChatUiStrings;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [showMore, setShowMore] = useState(false);

  useEffect(() => {
    if (!open) setShowMore(false);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const el = panelRef.current;
    if (!el) {
      setPos({ left: x, top: y });
      return;
    }
    const pad = 8;
    const rect = el.getBoundingClientRect();
    setPos({
      left: Math.max(pad, Math.min(x - rect.width / 2, window.innerWidth - rect.width - pad)),
      top: Math.max(pad, Math.min(y - rect.height - 6, window.innerHeight - rect.height - pad)),
    });
  }, [open, x, y, showMore]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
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
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[80]">
      <div
        ref={panelRef}
        role="menu"
        className="pointer-events-auto absolute min-w-[200px] overflow-hidden rounded-xl border border-white/15 bg-sidebar shadow-lift"
        style={{ left: pos.left, top: pos.top }}
      >
        {canReact && (
          <div className="border-b border-white/10 px-1.5 py-1.5">
            {!showMore ? (
              <div className="flex flex-wrap items-center gap-0.5">
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-base hover:bg-white/10"
                    onClick={() => onReact(emoji)}
                  >
                    {emoji}
                  </button>
                ))}
                <button
                  type="button"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-sidebar-muted hover:bg-white/10"
                  onClick={() => setShowMore(true)}
                  title={ui.more}
                  aria-label={ui.moreEmojis}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path
                      d="M12 5v14M5 12h14"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>
            ) : (
              <div>
                <div className="mb-1 flex items-center justify-between px-1">
                  <span className="text-[9px] font-semibold uppercase text-sidebar-muted">{ui.emojis}</span>
                  <button
                    type="button"
                    className="text-[9px] text-sky-300"
                    onClick={() => setShowMore(false)}
                  >
                    {ui.back}
                  </button>
                </div>
                <div className="grid max-h-36 grid-cols-6 gap-0.5 overflow-y-auto">
                  {MORE_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-base hover:bg-white/10"
                      onClick={() => onReact(emoji)}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        <div className="py-0.5">
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11px] text-slate-100 hover:bg-white/10"
            onClick={onReply}
          >
            {ui.reply}
          </button>
          {canDelete && (
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11px] text-red-300 hover:bg-white/10"
              onClick={onDelete}
            >
              {ui.delete}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ChatPhoto({
  url,
  alt,
  hasText,
  onOpen,
}: {
  url: string;
  alt: string;
  hasText: boolean;
  onOpen?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  // Keep prior signed URL while the object path is unchanged (poll re-signs query string)
  const stableRef = useRef(url);
  const base = url.split('?')[0];
  if (stableRef.current.split('?')[0] !== base) {
    stableRef.current = url;
  }
  const src = stableRef.current;
  if (failed) return null;
  return (
    <button
      type="button"
      className={clsx('block w-full overflow-hidden rounded-md text-left', hasText ? 'mb-1' : '')}
      onClick={(e) => {
        e.stopPropagation();
        onOpen?.();
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="max-h-40 w-full object-cover"
      />
    </button>
  );
}

function MessageBody({
  msg,
  mentions,
  ui,
}: {
  msg: ChatMsg;
  mentions?: ChatAuthor[];
  ui: ChatUiStrings;
}) {
  const [showOriginal, setShowOriginal] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const hasTranslation = !!msg.isTranslated && !!msg.bodyTranslated;
  const displayBody = hasTranslation && showOriginal ? msg.bodyTranslated! : msg.body;
  const hasText = !!displayBody.trim();

  return (
    <>
      {msg.photoUrl && (
        <ChatPhoto
          url={msg.photoUrl}
          alt={ui.photoAlt}
          hasText={hasText}
          onOpen={() => setLightboxOpen(true)}
        />
      )}
      {lightboxOpen && msg.photoUrl && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 p-4"
              role="dialog"
              aria-modal="true"
              onClick={() => setLightboxOpen(false)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={msg.photoUrl}
                alt={ui.photoAlt}
                className="max-h-full max-w-full object-contain"
                onClick={(e) => e.stopPropagation()}
              />
            </div>,
            document.body,
          )
        : null}
      {hasText && (
        <MentionText body={displayBody} mentions={mentions} className="text-[11px] leading-snug" />
      )}
      {hasTranslation && hasText && (
        <div className="mt-0.5 flex items-center gap-0.5">
          {!showOriginal ? (
            <span className="min-w-0 flex-1 truncate text-right text-[6.5px] leading-none text-sidebar-muted/70">
              {ui.aiTranslated}
            </span>
          ) : (
            <span className="min-w-0 flex-1" />
          )}
          <button
            type="button"
            onClick={() => setShowOriginal((v) => !v)}
            title={showOriginal ? ui.showTranslation : ui.showOriginal}
            aria-label={showOriginal ? ui.showTranslation : ui.showOriginal}
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-sky-300/90 hover:bg-white/10 hover:text-sky-200"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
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

/** Messages per request: the newest page on open, then one more page each time you reach the top. */
const CHAT_PAGE_SIZE = 60;
/** Start loading the next older page this close to the top of the list. */
const LOAD_OLDER_THRESHOLD_PX = 200;

export function TeamChatBoard() {
  const { user } = useAuth();
  const canPost = usePermission('TEAM_CHAT_POST');
  const canDelete = usePermission('TEAM_CHAT_DELETE');
  const canReadDamage = usePermission('DAMAGE_REPORT_READ');
  const canUpdateDamage = usePermission('DAMAGE_REPORT_UPDATE');
  const qc = useQueryClient();
  const locale = user?.preferredLocale || 'de';
  const ui = useMemo(() => chatUi(locale), [locale]);
  const isHk = user?.role === 'HOUSEKEEPER' || user?.role === 'SUPERVISOR';
  const scrollerRef = useRef<HTMLDivElement>(null);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const hasPinnedRef = useRef(false);
  const [body, setBody] = useState('');
  const [mentionUserIds, setMentionUserIds] = useState<string[]>([]);
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const photoPreviewUrlRef = useRef<string | null>(null);
  photoPreviewUrlRef.current = photoPreviewUrl;
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ message: ChatMsg; x: number; y: number } | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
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

  useEffect(() => {
    return () => {
      if (photoPreviewUrlRef.current) URL.revokeObjectURL(photoPreviewUrlRef.current);
    };
  }, []);

  const clearPhoto = useCallback(() => {
    setPhotoFile(null);
    setPhotoPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (photoInputRef.current) photoInputRef.current.value = '';
  }, []);

  const send = useMutation({
    mutationFn: async (payload: {
      text: string;
      replyToId?: string;
      mentionUserIds: string[];
      photo?: File | null;
    }) => {
      let photoS3Key: string | undefined;
      if (payload.photo) {
        const skipCompress =
          payload.photo.size <= 500_000 && /image\/(jpeg|jpg|png|webp)/i.test(payload.photo.type);
        const compressed = skipCompress
          ? payload.photo
          : await withTimeout(
              imageCompression(payload.photo, {
                maxSizeMB: 0.6,
                maxWidthOrHeight: 1600,
                useWebWorker: true,
              }),
              PHOTO_COMPRESS_MS,
              new Error(ui.photoUploadFailed),
            );
        const rawType = compressed.type || payload.photo.type || 'image/jpeg';
        const contentType =
          rawType.startsWith('image/') && !/heic|heif/i.test(rawType) ? rawType : 'image/jpeg';
        const presign = await api<{ uploadUrl: string; key: string }>('/team-chat/presign', {
          method: 'POST',
          body: JSON.stringify({ contentType }),
        });
        const putRes = await fetch(presign.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': contentType },
          body: compressed,
        });
        if (!putRes.ok) throw new Error(ui.photoUploadFailed);
        photoS3Key = presign.key;
      }
      return api<ChatMsg>(`/team-chat/messages?lang=${locale}`, {
        method: 'POST',
        body: JSON.stringify({
          body: payload.text,
          replyToId: payload.replyToId,
          mentionUserIds: payload.mentionUserIds,
          photoS3Key,
        }),
      });
    },
    onMutate: async (payload) => {
      if (!user) return { tempId: '', preview: null as string | null };
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const preview = payload.photo ? photoPreviewUrl : null;
      const optimistic: ChatMsg = {
        id: tempId,
        body: payload.text,
        photoUrl: preview,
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
      setPhotoFile(null);
      setPhotoPreviewUrl(null);
      setErr(null);
      if (photoInputRef.current) photoInputRef.current.value = '';
      qc.setQueriesData<ChatMsg[]>({ queryKey: ['team-chat-messages'] }, (old) =>
        mergeTeamChatMessage(old, optimistic),
      );
      return { tempId, preview };
    },
    onSuccess: (msg, _payload, ctx) => {
      if (msg && typeof msg === 'object' && 'id' in msg) {
        qc.setQueriesData<ChatMsg[]>({ queryKey: ['team-chat-messages'] }, (old) =>
          mergeTeamChatMessage(old, msg),
        );
      }
      if (ctx?.preview) URL.revokeObjectURL(ctx.preview);
    },
    onError: (e: Error, payload, ctx) => {
      if (ctx?.tempId) {
        qc.setQueriesData<ChatMsg[]>({ queryKey: ['team-chat-messages'] }, (old) =>
          (old ?? []).filter((m) => m.id !== ctx.tempId),
        );
      }
      if (ctx?.preview) URL.revokeObjectURL(ctx.preview);
      setBody((current) => (current.trim() ? current : payload.text));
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
    mutationFn: (messageId: string) =>
      api(`/team-chat/messages/${messageId}`, { method: 'DELETE' }),
    onSuccess: () => {
      setMenu(null);
      setPendingDeleteId(null);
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
      items.push(item);
    }
    return items;
  }, [messageList, chatReady, requests, damages, locale]);

  const feedCount = useMemo(
    () => timeline.filter((i) => i.kind !== 'day').length,
    [timeline],
  );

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
    if ((!text && !photoFile) || !canPost) return;
    send.mutate({ text, replyToId: replyTo?.id, mentionUserIds, photo: photoFile });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    doSend();
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-sidebar-border px-2.5 py-1.5">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold text-white">{ui.title}</p>
          <p className="truncate text-[9px] text-sidebar-muted">{ui.subtitle}</p>
        </div>
      </header>

      <div
        ref={scrollerRef}
        onScroll={onScroll}
        className="min-h-0 flex-1 overflow-y-auto px-2 py-2"
      >
        {!chatReady && (
          <p className="py-4 text-center text-[11px] text-sidebar-muted">{ui.loading}</p>
        )}
        {chatReady && !isLoading && feedCount === 0 && (
          <p className="py-6 text-center text-[11px] text-sidebar-muted">{ui.empty}</p>
        )}

        {loadingOlder && (
          <p className="pb-1 text-center text-[10px] text-sidebar-muted">{ui.loading}</p>
        )}
        <ul className="flex flex-col gap-1">
          {chatReady
            ? timeline.map((item) => {
            if (item.kind === 'day') {
              return (
                <li key={item.key} className="my-1.5 flex justify-center">
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-sidebar-muted">
                    {item.label}
                  </span>
                </li>
              );
            }

            if (item.kind === 'req') {
              const r = item.req;
              const active = r.status !== 'RESOLVED' && r.status !== 'CANCELLED';
              return (
                <li key={item.key} className="my-1.5">
                  <div
                    className={clsx(
                      'overflow-hidden rounded-xl border px-2.5 py-2',
                      active
                        ? 'border-amber-400/30 bg-amber-500/10'
                        : 'border-sidebar-border/60 bg-white/5 text-sidebar-muted',
                    )}
                  >
                    <p className="text-[8px] font-semibold uppercase tracking-wide text-sidebar-muted">
                      {ui.serviceRequest}
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-white">
                      {ui.room(r.room.roomNumber)}
                      <span className="font-normal text-sidebar-muted"> · {r.type.label}</span>
                    </p>
                    <p className="mt-0.5 text-[9px] text-sidebar-muted">{requestStatusLine(r, ui)}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-white/10 px-1.5 py-px text-[8px] font-medium text-slate-200">
                        {r.priority}
                      </span>
                      <span className="text-[8px] text-sidebar-muted/80">
                        {formatClock(r.createdAt, locale)}
                      </span>
                    </div>
                    {isHk && active && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {(r.status === 'OPEN' || r.status === 'CREATED') && (
                          <Button
                            type="button"
                            variant="action"
                            className="min-h-[26px] px-2 text-[10px]"
                            disabled={claim.isPending}
                            onClick={() => claim.mutate(r.id)}
                          >
                            {ui.claim}
                          </Button>
                        )}
                        {r.claimedBy?.id === user?.id &&
                          (r.status === 'CLAIMED' || r.status === 'IN_PROGRESS') && (
                            <Button
                              type="button"
                              variant="action"
                              className="min-h-[26px] px-2 text-[10px]"
                              disabled={resolve.isPending}
                              onClick={() => resolve.mutate(r.id)}
                            >
                              {ui.markDone}
                            </Button>
                          )}
                      </div>
                    )}
                  </div>
                </li>
              );
            }

            if (item.kind === 'dmg') {
              const d = item.dmg;
              const active = d.status !== 'RESOLVED';
              return (
                <li key={item.key} className="my-1.5">
                  <div
                    className={clsx(
                      'overflow-hidden rounded-xl border',
                      active
                        ? 'border-rose-400/30 bg-rose-500/10'
                        : 'border-sidebar-border/60 bg-white/5 text-sidebar-muted',
                    )}
                  >
                    {d.photoUrl ? (
                      <a
                        href={d.photoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block aspect-[16/9] max-h-28 bg-white/5"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={d.photoUrl} alt="" className="h-full w-full object-cover" />
                      </a>
                    ) : null}
                    <div className="px-2.5 py-2">
                      <p className="text-[8px] font-semibold uppercase tracking-wide text-sidebar-muted">
                        {ui.damageReport}
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-white">
                        {ui.room(d.room.roomNumber)}
                        <span className="font-normal text-sidebar-muted">
                          {' '}
                          · {ui.damageType(d.damageType)}
                        </span>
                      </p>
                      {d.description.trim() ? (
                        <p className="mt-0.5 text-[10px] leading-snug text-slate-200">
                          {truncateBody(d.description, 120)}
                        </p>
                      ) : null}
                      <p className="mt-0.5 text-[9px] text-sidebar-muted">
                        {formatAuthor(d.reportedBy.name, d.reportedBy.titlePrefix)} ·{' '}
                        {damageStatusLine(d, ui)}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-[8px] text-sidebar-muted/80">
                          {formatClock(d.reportedAt, locale)}
                        </span>
                        {canUpdateDamage && (
                          <select
                            className="min-h-[26px] max-w-[46%] rounded-md border border-sidebar-border bg-sidebar px-1 text-[9px] text-white"
                            value={d.status}
                            disabled={patchDamageStatus.isPending}
                            onChange={(e) =>
                              patchDamageStatus.mutate({ id: d.id, status: e.target.value })
                            }
                          >
                            {DAMAGE_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {damageStatusOptionLabel(s, ui)}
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
            const mine = user?.id === m.author.id;
            const isHead = groupHeads[m.id];

            return (
              <li
                key={item.key}
                className={clsx('flex gap-1.5', mine ? 'flex-row-reverse' : 'flex-row')}
              >
                <div className="w-6 shrink-0">
                  {isHead && !mine ? (
                    <Avatar name={m.author.name} url={m.author.avatarUrl} size={22} />
                  ) : null}
                </div>
                <div className={clsx('min-w-0 max-w-[82%]', mine && 'items-end')}>
                  {isHead && (
                    <div
                      className={clsx(
                        'mb-0.5 flex flex-wrap items-baseline gap-x-1',
                        mine ? 'justify-end' : 'justify-start',
                      )}
                    >
                      <span className="truncate text-[9px] font-semibold text-slate-200">
                        {formatAuthor(m.author.name, m.author.titlePrefix)}
                      </span>
                      <span className="text-[8px] text-sidebar-muted">{formatClock(m.createdAt, locale)}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onContextMenu={(e) => {
                      if (m.id.startsWith('temp-')) return;
                      e.preventDefault();
                      setMenu({ message: m, x: e.clientX, y: e.clientY });
                    }}
                    onClick={(e) => {
                      if (m.id.startsWith('temp-')) return;
                      if ((e.target as HTMLElement).closest('[data-reaction]')) return;
                      setMenu({ message: m, x: e.clientX, y: e.clientY });
                    }}
                    className={clsx(
                      'w-full rounded-xl px-2.5 py-1.5 text-left transition',
                      mine
                        ? 'rounded-tr-sm bg-action text-white'
                        : 'rounded-tl-sm border border-white/10 bg-white/[0.08] text-slate-100',
                      m.id.startsWith('temp-') && 'opacity-70',
                    )}
                  >
                    {m.replyTo && (
                      <div
                        className={clsx(
                          'mb-1 rounded-md border-l-2 px-1.5 py-0.5 text-[9px]',
                          mine
                            ? 'border-white/50 bg-black/15 text-white/80'
                            : 'border-sky-400/60 bg-black/20 text-sidebar-muted',
                        )}
                      >
                        <p className="font-semibold">
                          {m.replyTo.deleted
                            ? ui.deletedMessage
                            : formatAuthor(m.replyTo.author.name, m.replyTo.author.titlePrefix)}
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
                    <MessageBody msg={m} mentions={m.mentions} ui={ui} />
                  </button>
                  {m.reactions.length > 0 && (
                    <div
                      className={clsx(
                        'mt-1.5 flex flex-wrap gap-0.5',
                        mine ? 'justify-end' : 'justify-start',
                      )}
                    >
                      {m.reactions.map((r) => {
                        const names = (r.users ?? [])
                          .map((u) =>
                            u.id === user?.id
                              ? 'You'
                              : u.titlePrefix
                                ? `${u.titlePrefix} · ${u.name}`
                                : u.name,
                          )
                          .join(', ');
                        return (
                        <button
                          key={r.emoji}
                          type="button"
                          data-reaction
                          title={names ? `${r.emoji} — ${names}` : r.emoji}
                          disabled={!canPost}
                          onClick={() =>
                            toggleReaction.mutate({ messageId: m.id, emoji: r.emoji })
                          }
                          className={clsx(
                            'inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-[9px] ring-1',
                            r.me
                              ? 'bg-action/30 text-white ring-action/50'
                              : 'bg-white/10 text-slate-200 ring-white/15',
                          )}
                        >
                          <span>{r.emoji}</span>
                          <span>{r.count}</span>
                        </button>
                        );
                      })}
                    </div>
                  )}
                  {!isHead && (
                    <p
                      className={clsx(
                        'mt-0.5 text-[7px] text-sidebar-muted',
                        mine ? 'text-right' : 'text-left',
                      )}
                    >
                      {formatClock(m.createdAt, locale)}
                    </p>
                  )}
                </div>
              </li>
            );
          })
            : null}
        </ul>
        <div ref={bottomSentinelRef} className="h-px w-full shrink-0" aria-hidden />
      </div>

      {replyTo && (
        <div className="flex shrink-0 items-start gap-2 border-t border-sidebar-border bg-white/[0.04] px-2 py-1.5">
          <div className="min-w-0 flex-1 border-l-2 border-action pl-2">
            <p className="truncate text-[9px] font-semibold text-sky-300">
              {ui.replyingTo(formatAuthor(replyTo.author.name, replyTo.author.titlePrefix))}
            </p>
            <p className="truncate text-[9px] text-sidebar-muted">
              {replyTo.body.trim()
                ? truncateBody(replyTo.body)
                : replyTo.photoUrl
                  ? ui.photoMessage
                  : '—'}
            </p>
          </div>
          <button
            type="button"
            className="text-[10px] text-sidebar-muted hover:text-white"
            onClick={() => setReplyTo(null)}
          >
            ✕
          </button>
        </div>
      )}

      {photoPreviewUrl && (
        <div className="flex shrink-0 items-center gap-2 border-t border-sidebar-border px-2 py-1.5">
          <div className="relative h-12 w-12 overflow-hidden rounded-md border border-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoPreviewUrl} alt="" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={clearPhoto}
              className="absolute right-0 top-0 inline-flex h-4 w-4 items-center justify-center rounded-bl bg-black/70 text-[9px] text-white"
              aria-label={ui.removePhoto}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {canPost ? (
        <form onSubmit={onSubmit} className="shrink-0 border-t border-sidebar-border px-2 py-1.5">
          <div className="flex items-end gap-1.5">
            <input
              ref={photoInputRef}
              type="file"
              accept={CHAT_PHOTO_ACCEPT}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const reason = rejectTeamChatImageFile(file);
                if (reason) {
                  setErr(
                    reason === 'video'
                      ? ui.videoNotAllowed
                      : reason === 'tooLarge'
                        ? ui.photoTooLarge
                        : ui.photoNotSupported,
                  );
                  return;
                }
                setErr(null);
                setPhotoFile(file);
                setPhotoPreviewUrl((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return URL.createObjectURL(file);
                });
              }}
            />
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 text-sidebar-muted hover:text-white"
              aria-label={ui.attachPhoto}
              title={ui.attachPhoto}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="M4 7.5A2.5 2.5 0 016.5 5h2.1l.9-1.4A1.5 1.5 0 0110.75 3h2.5a1.5 1.5 0 011.25.6L15.4 5h2.1A2.5 2.5 0 0120 7.5v9A2.5 2.5 0 0117.5 19h-11A2.5 2.5 0 014 16.5v-9z"
                  stroke="currentColor"
                  strokeWidth="1.7"
                />
                <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.7" />
              </svg>
            </button>
            <MentionComposer
              value={body}
              onChange={setBody}
              mentionUserIds={mentionUserIds}
              onMentionUserIdsChange={setMentionUserIds}
              placeholder={ui.placeholder}
              onSubmitShortcut={doSend}
            />
            <Button
              type="submit"
              variant="action"
              disabled={!body.trim() && !photoFile}
              className="h-8 shrink-0 rounded-full px-3 text-[11px]"
            >
              →
            </Button>
          </div>
          {err && <p className="mt-1 text-[9px] text-red-300">{err}</p>}
        </form>
      ) : (
        <p className="shrink-0 border-t border-sidebar-border px-2 py-2 text-center text-[10px] text-sidebar-muted">
          {ui.noPostPermission}
        </p>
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
          setPendingDeleteId(menu.message.id);
          setMenu(null);
        }}
        onClose={() => setMenu(null)}
      />
      {pendingDeleteId ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-3"
          role="presentation"
          onClick={() => {
            if (!deleteMessage.isPending) setPendingDeleteId(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ext-chat-delete-title"
            className="w-full max-w-[260px] rounded-xl border border-sidebar-border bg-[#1A2332] p-3 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="ext-chat-delete-title" className="text-[12px] font-semibold text-white">
              {ui.delete}
            </h3>
            <p className="mt-1.5 text-[11px] text-sidebar-muted">{ui.deleteConfirm}</p>
            <div className="mt-3 flex justify-end gap-1.5">
              <button
                type="button"
                disabled={deleteMessage.isPending}
                className="rounded-md px-2.5 py-1.5 text-[11px] text-sidebar-muted hover:bg-white/10 hover:text-white"
                onClick={() => setPendingDeleteId(null)}
              >
                {ui.cancel}
              </button>
              <button
                type="button"
                disabled={deleteMessage.isPending}
                className="rounded-md bg-rose-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-rose-500"
                onClick={() => deleteMessage.mutate(pendingDeleteId)}
              >
                {ui.delete}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
