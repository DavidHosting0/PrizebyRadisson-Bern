import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useAuth } from '@/lib/auth-context';
import { announcementUi, type AnnouncementUiStrings } from '@/lib/announcement-ui';
import {
  isOnPrizeBernSite,
  useChatAnnouncementActions,
  useChatAnnouncements,
  usePanelExpanded,
  type ChatAnnouncement,
} from '@/lib/team-chat-announcements';

/** Same red tones as the website's announcement bar and popup header. */
const RED_BG = 'bg-[#7A1F2B]';
const RED_BORDER = 'border-[#8A2A36]';
const POPUP_LOCK_SECONDS = 5;
/** Matches the query's staleTime: older data is fetched again before a popup opens. */
const FRESH_MS = 20_000;
const MAX_BARS = 3;

function useAnnouncementUi() {
  const { user } = useAuth();
  return useMemo(() => announcementUi(user?.preferredLocale), [user?.preferredLocale]);
}

export function IconMegaphone({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path
        d="M3.5 10.5v3a1 1 0 001 1h2.2L14 18.5v-13L6.7 9.5H4.5a1 1 0 00-1 1z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M7 14.5l1.4 4.5h2.3l-1-3.6" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M17.5 9.2a3.5 3.5 0 010 5.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** "noch 3 Tage" / "noch 5 Stunden" / "noch 20 Minuten", refreshed every 30 s. */
function useRemainingLabel(ui: AnnouncementUiStrings, expiresAt: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const ms = Math.max(0, new Date(expiresAt).getTime() - now);
  const hour = 60 * 60 * 1000;
  if (ms >= 48 * hour) return ui.remainingDays(Math.round(ms / (24 * hour)));
  if (ms >= hour) return ui.remainingHours(Math.ceil(ms / hour));
  return ui.remainingMinutes(Math.max(1, Math.ceil(ms / 60_000)));
}

function usePageVisible() {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  useEffect(() => {
    const onChange = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
  return visible;
}

/** Answer options; results show after voting (admins always see them, with names). */
function AnnouncementPoll({
  announcement,
  isAdmin,
  ui,
}: {
  announcement: ChatAnnouncement;
  isAdmin: boolean;
  ui: AnnouncementUiStrings;
}) {
  const { vote } = useChatAnnouncementActions();
  const poll = announcement.poll;
  if (!poll) return null;

  const mine = new Set(poll.myOptionIds);
  const showResults = mine.size > 0 || isAdmin;
  const totalVotes = poll.options.reduce((sum, o) => sum + o.votes, 0);

  const pick = (optionId: string) => {
    let next: string[];
    if (poll.multiple) {
      next = mine.has(optionId)
        ? poll.myOptionIds.filter((id) => id !== optionId)
        : [...poll.myOptionIds, optionId];
    } else {
      // Tapping your own answer again takes the vote back.
      next = mine.has(optionId) ? [] : [optionId];
    }
    vote.mutate({ id: announcement.id, optionIds: next });
  };

  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[11px] font-medium text-sidebar-muted">
        {ui.pollLabel}
        {poll.multiple ? ` · ${ui.pollMultipleHint}` : ''}
      </p>
      <ul className="space-y-1.5">
        {poll.options.map((o) => {
          const selected = mine.has(o.id);
          const pct = totalVotes > 0 ? Math.round((o.votes / totalVotes) * 100) : 0;
          return (
            <li key={o.id}>
              <button
                type="button"
                disabled={vote.isPending}
                onClick={() => pick(o.id)}
                aria-pressed={selected}
                className={clsx(
                  'relative flex min-h-[36px] w-full items-center gap-2 overflow-hidden rounded-[10px] border px-2.5 py-1.5 text-left text-[13px] text-white transition-colors disabled:cursor-wait',
                  selected
                    ? 'border-action/70 bg-action/10'
                    : 'border-sidebar-border bg-white/[0.03] hover:border-action/40',
                )}
              >
                {showResults && (
                  <span
                    aria-hidden
                    className={clsx(
                      'absolute inset-y-0 left-0 transition-[width] duration-300',
                      selected ? 'bg-action/25' : 'bg-white/[0.07]',
                    )}
                    style={{ width: `${pct}%` }}
                  />
                )}
                <span
                  aria-hidden
                  className={clsx(
                    'relative flex h-4 w-4 shrink-0 items-center justify-center border-[1.5px]',
                    poll.multiple ? 'rounded-[4px]' : 'rounded-full',
                    selected ? 'border-action bg-action' : 'border-sidebar-muted/70',
                  )}
                >
                  {selected && (
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden>
                      <path
                        d="M5 12.5l4.5 4.5L19 7.5"
                        stroke="white"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </span>
                <span className="relative min-w-0 flex-1 break-words">{o.label}</span>
                {showResults && (
                  <span className="relative shrink-0 text-[11px] tabular-nums text-sidebar-muted">{pct}%</span>
                )}
              </button>
              {isAdmin && o.voters && o.voters.length > 0 && (
                <p className="mt-0.5 px-1 text-[11px] leading-snug text-sidebar-muted">{o.voters.join(', ')}</p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 text-[11px] text-sidebar-muted">
        {ui.voters(poll.totalVoters)}
        {vote.isError ? ` · ${ui.voteFailed}` : ''}
      </p>
    </div>
  );
}

/**
 * `popup`: the first time this user sees it (here or on the website); can be closed after
 * 5 seconds and is then marked as seen everywhere. `view`: opened from the red bar.
 */
function AnnouncementDialog({
  announcement,
  mode,
  isAdmin,
  onClose,
}: {
  announcement: ChatAnnouncement;
  mode: 'popup' | 'view';
  isAdmin: boolean;
  onClose: () => void;
}) {
  const ui = useAnnouncementUi();
  const { dismiss, end } = useChatAnnouncementActions();
  const remaining = useRemainingLabel(ui, announcement.expiresAt);
  const [secondsLeft, setSecondsLeft] = useState(mode === 'popup' ? POPUP_LOCK_SECONDS : 0);
  const [confirmEnd, setConfirmEnd] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [secondsLeft]);

  const locked = secondsLeft > 0;
  const close = () => {
    if (locked) return;
    if (mode === 'popup') dismiss.mutate(announcement.id);
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const date = new Intl.DateTimeFormat(ui.locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(announcement.createdAt),
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-2"
      onClick={(e) => {
        if (e.target === e.currentTarget && mode === 'view') close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`pb-announcement-${announcement.id}`}
        className={clsx(
          'flex max-h-full w-full flex-col overflow-hidden rounded-[16px] border bg-[#1E2836] shadow-lift',
          RED_BORDER,
        )}
      >
        <div className={clsx('flex items-center gap-1.5 px-3 py-2 text-[#FFE4E6]', RED_BG)}>
          <IconMegaphone size={15} />
          <span className="text-[12px] font-semibold">{ui.label}</span>
          <span className="ml-auto text-[11px] text-[#FECDD3]">{remaining}</span>
        </div>

        <div className="min-h-0 overflow-y-auto overscroll-contain px-3 pb-3 pt-2.5">
          <h2
            id={`pb-announcement-${announcement.id}`}
            className="break-words text-[15px] font-semibold leading-snug text-white"
          >
            {announcement.title}
          </h2>
          <p className="mt-0.5 text-[11px] text-sidebar-muted">
            {ui.byAuthor(announcement.author.name)} · {date}
          </p>
          {announcement.body && (
            <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[#E2E8F0]">
              {announcement.body}
            </p>
          )}
          <AnnouncementPoll announcement={announcement} isAdmin={isAdmin} ui={ui} />
        </div>

        <div className="flex items-center gap-2 border-t border-sidebar-border px-3 py-2">
          {isAdmin && mode === 'view' && (
            <button
              type="button"
              disabled={end.isPending}
              onClick={() => {
                if (!confirmEnd) {
                  setConfirmEnd(true);
                  return;
                }
                end.mutate(announcement.id, { onSuccess: onClose });
              }}
              className={clsx(
                'min-h-[34px] rounded-[10px] px-2 text-[12px] font-medium transition-colors',
                confirmEnd ? 'bg-rose-500/20 text-rose-200' : 'text-rose-300 hover:bg-white/5',
              )}
            >
              {confirmEnd ? ui.endConfirm : ui.end}
            </button>
          )}
          <button
            type="button"
            disabled={locked}
            onClick={close}
            className={clsx(
              'ml-auto min-h-[34px] min-w-[104px] rounded-[10px] px-3 text-[13px] font-semibold transition-colors',
              locked
                ? 'cursor-not-allowed bg-white/[0.06] text-sidebar-muted'
                : 'bg-action text-white hover:bg-action/90',
            )}
          >
            {locked ? ui.closeIn(secondsLeft) : mode === 'popup' ? ui.gotIt : ui.close}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Red bars with the heading at the top of the chat, until the announcement ends. */
export function AnnouncementBanner() {
  const { user } = useAuth();
  const ui = useAnnouncementUi();
  const { active } = useChatAnnouncements(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const isAdmin = user?.role === 'ADMIN';
  const open = openId ? active.find((a) => a.id === openId) : undefined;

  if (active.length === 0) return null;

  return (
    <>
      <div className="shrink-0">
        {active.slice(0, MAX_BARS).map((a) => (
          <BannerRow key={a.id} announcement={a} ui={ui} onOpen={() => setOpenId(a.id)} />
        ))}
      </div>
      {open && (
        <AnnouncementDialog
          announcement={open}
          mode="view"
          isAdmin={isAdmin}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
}

function BannerRow({
  announcement,
  ui,
  onOpen,
}: {
  announcement: ChatAnnouncement;
  ui: AnnouncementUiStrings;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={clsx(
        'flex w-full items-center gap-2 border-b px-2.5 py-[7px] text-left text-white transition-[filter] hover:brightness-110',
        RED_BG,
        RED_BORDER,
      )}
    >
      <IconMegaphone size={14} className="shrink-0 text-[#FFE4E6]" />
      <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">{announcement.title}</span>
      {announcement.poll && (
        <span className="shrink-0 rounded-full bg-white/15 px-1.5 py-px text-[10px] font-medium text-[#FFE4E6]">
          {ui.pollBadge}
        </span>
      )}
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0 text-[#FECDD3]">
        <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

/**
 * Shows each active announcement once per user as a big popup when the panel is open.
 * "Seen" is stored on the server, so whatever was already closed on the website (or in
 * another tab) does not pop up here again. On prizebern.com itself the website shows the
 * popup, so the panel stays quiet there.
 */
export function AnnouncementGate() {
  const { user } = useAuth();
  const canRead = !!user?.permissions?.includes('TEAM_CHAT_READ');
  const expanded = usePanelExpanded();
  const visible = usePageVisible();
  const [onSite] = useState(isOnPrizeBernSite);
  const { active, isFetching, dataUpdatedAt, refetch } = useChatAnnouncements(canRead);
  const [openId, setOpenId] = useState<string | null>(null);
  // Closed in this panel, while the dismiss request is still on its way.
  const [closedIds, setClosedIds] = useState<string[]>([]);
  const lastRefetchRef = useRef(0);

  const shown = openId ? active.find((a) => a.id === openId && !a.seen) : undefined;
  const ready = canRead && !onSite && expanded && visible;
  const fresh = dataUpdatedAt > 0 && Date.now() - dataUpdatedAt < FRESH_MS;

  // Closed on the website meanwhile, ended by an admin or expired: take the popup away.
  useEffect(() => {
    if (openId && !shown) setOpenId(null);
  }, [openId, shown]);

  // Panel opened again after a while: ask the server first, it may have been seen elsewhere.
  useEffect(() => {
    if (!ready || fresh || isFetching) return;
    // At most once per 20 s, so a failing request is not repeated in a loop.
    if (Date.now() - lastRefetchRef.current < FRESH_MS) return;
    lastRefetchRef.current = Date.now();
    void refetch();
  }, [ready, fresh, isFetching, refetch]);

  useEffect(() => {
    if (openId || !ready || !fresh || isFetching) return;
    // Oldest unseen first, so several announcements appear in the order they were posted.
    const next = [...active].reverse().find((a) => !a.seen && !closedIds.includes(a.id));
    if (next) setOpenId(next.id);
  }, [openId, ready, fresh, isFetching, active, closedIds]);

  if (!user || !shown) return null;

  return (
    <AnnouncementDialog
      key={shown.id}
      announcement={shown}
      mode="popup"
      isAdmin={user.role === 'ADMIN'}
      onClose={() => {
        setClosedIds((ids) => [...ids, shown.id]);
        setOpenId(null);
      }}
    />
  );
}
