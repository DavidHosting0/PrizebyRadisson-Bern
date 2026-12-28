import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { directUnreadTotal } from '@housekeeping/shared';
import type {
  BreakfastSpecialWishDto,
  GuestComplaintDto,
  RoomLoanDto,
  ShiftHandoverStateDto,
  ShiftNoteDto,
} from '@housekeeping/shared';
import { joinAlbum, messagePhotoUrls, type Album } from '@web/lib/photo-albums';
import { api } from '@/lib/api';
import { useAuth, usePermission } from '@/lib/auth-context';
import { chatUi } from '@/lib/chat-ui';
import { useDirectChats } from '@/lib/direct-chats';
import { interpolate, useI18n } from '@/i18n';
import { isDamageOpen, isRequestOpen, type DmgRow, type ReqRow } from '@/components/team-chat/ChatFeed';
import type { ChatPlace } from '@/components/private-chat/ChatArea';
import { CountBadge, Icon, Pill, type IconName, type PillTone } from '@/components/ui/panel-ui';
import { HomeHeader } from './HomeHeader';

export type AreaView =
  | 'todo'
  | 'notes'
  | 'complaints'
  | 'breakfastWishes'
  | 'loans'
  | 'chat'
  | 'bernticket'
  | 'emmaDisplay';

type ChatPreviewMsg = Album & {
  id: string;
  body: string;
  bodyTranslated?: string | null;
  photoUrl?: string | null;
  photoUrls?: string[] | null;
  createdAt: string;
  author: { id: string; name: string };
  replyTo: unknown;
};

export function localIso(d: Date = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function isoDateLocal(iso: string) {
  return localIso(new Date(iso));
}

const LIVE = { staleTime: 15_000, refetchInterval: 30_000 } as const;

/** Re-render once a minute so "vor 4 Min." stays true. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function ChatCard({ onOpen }: { onOpen: () => void }) {
  const { user } = useAuth();
  const { m, intl } = useI18n();
  const canChat = usePermission('TEAM_CHAT_READ');
  const canReadDamage = usePermission('DAMAGE_REPORT_READ');
  const locale = user?.preferredLocale || 'de';
  const ui = useMemo(() => chatUi(locale), [locale]);
  const now = useNow();

  const chatQ = useQuery({
    queryKey: ['team-chat-messages', 'stats', locale],
    queryFn: () => api<ChatPreviewMsg[]>(`/team-chat/messages?limit=60&lang=${locale}`),
    enabled: canChat,
    ...LIVE,
  });
  // Same keys as the chat board, so both share one cache.
  const reqQ = useQuery({
    queryKey: ['service-requests'],
    queryFn: () => api<ReqRow[]>('/service-requests'),
    enabled: canChat,
    ...LIVE,
  });
  const dmgQ = useQuery({
    queryKey: ['damage-reports'],
    queryFn: () => api<DmgRow[]>('/damage-reports'),
    enabled: canChat && canReadDamage,
    ...LIVE,
  });

  const messages = (chatQ.data ?? []).reduce<ChatPreviewMsg[]>((all, msg) => {
    const album = all.length > 0 && joinAlbum(all[all.length - 1]!, msg);
    return album ? [...all.slice(0, -1), album] : [...all, msg];
  }, []);
  const last = messages.reduce<ChatPreviewMsg | null>(
    (best, msg) => (!best || new Date(msg.createdAt) > new Date(best.createdAt) ? msg : best),
    null,
  );
  const todayIso = localIso(new Date(now));
  const todayCount = messages.filter((msg) => isoDateLocal(msg.createdAt) === todayIso).length;
  const openReq = (reqQ.data ?? []).filter(isRequestOpen).length;
  const openDmg = canReadDamage ? (dmgQ.data ?? []).filter(isDamageOpen).length : 0;

  let meta: string;
  if (!canChat) meta = m.nav.noPermission;
  else if (chatQ.isLoading) meta = m.nav.loading;
  else if (!last) meta = m.panel.chatEmpty;
  else {
    const mins = Math.max(0, Math.floor((now - new Date(last.createdAt).getTime()) / 60_000));
    const ago =
      mins < 1
        ? m.panel.justNow
        : mins < 60
          ? interpolate(m.panel.minutesAgo, { count: mins })
          : isoDateLocal(last.createdAt) === todayIso
            ? interpolate(m.panel.hoursAgo, { count: Math.floor(mins / 60) })
            : new Date(last.createdAt).toLocaleDateString(intl, { day: 'numeric', month: 'short' });
    const count =
      todayCount === 0
        ? m.nav.chatNoneToday
        : todayCount === 1
          ? m.nav.chatOneToday
          : interpolate(m.nav.chatCountToday, { count: todayCount });
    meta = `${ago} · ${count}`;
  }

  const photos = last ? messagePhotoUrls(last) : [];
  const preview = last
    ? (last.bodyTranslated?.trim() || last.body.trim() || (photos.length > 0 ? ui.photoCount(photos) : '')).replace(/\s+/g, ' ')
    : '';
  const author = last ? (last.author.id === user?.id ? null : last.author.name.trim().split(/\s+/)[0]) : null;

  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!canChat}
      className={clsx(
        'group block w-full rounded-[12px] border border-[#2D3A4F] bg-[#1F2938] p-3 text-left transition duration-tap',
        canChat ? 'hover:border-[#3A4A62] hover:bg-[#222E40]' : 'cursor-not-allowed opacity-45',
      )}
    >
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#22344A] text-[#9CC3E6]">
          <Icon name="chat" size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-[#E8EDF4]">{m.direct.teamChat}</span>
          <span className="block truncate text-[11px] text-sidebar-muted">{meta}</span>
        </span>
        {canChat && (
          <Icon name="chevronRight" size={14} className="text-[#5E6F87] transition group-hover:translate-x-0.5 group-hover:text-white" />
        )}
      </div>
      {preview && (
        <p className="mt-2.5 line-clamp-2 text-[12px] leading-[17px] text-[#C9D3DF]">
          {author && <span className="font-medium text-[#E8EDF4]">{author}: </span>}
          {preview}
        </p>
      )}
      {(openReq > 0 || openDmg > 0) && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {openReq > 0 && (
            <Pill tone="amber">
              {openReq === 1 ? m.panel.requestsOpenOne : interpolate(m.panel.requestsOpen, { count: openReq })}
            </Pill>
          )}
          {openDmg > 0 && (
            <Pill tone="amber">
              {openDmg === 1 ? m.panel.damagesOpenOne : interpolate(m.panel.damagesOpen, { count: openDmg })}
            </Pill>
          )}
        </div>
      )}
    </button>
  );
}

/** Private messages: who has written, never what. */
function PrivateCard({ onOpen }: { onOpen: () => void }) {
  const { m } = useI18n();
  const canChat = usePermission('TEAM_CHAT_READ');
  const { data: chats, isLoading } = useDirectChats('home');
  const names = (chats ?? [])
    .filter((chat) => chat.unread > 0 || chat.marked)
    .sort((a, b) => (b.last?.createdAt ?? '').localeCompare(a.last?.createdAt ?? ''))
    .map((chat) => chat.person.name.trim().split(/\s+/)[0]);
  const count = directUnreadTotal(chats);

  let meta = m.direct.nothingNew;
  if (!canChat) meta = m.nav.noPermission;
  else if (isLoading) meta = m.nav.loading;
  else if (names.length > 0) meta = interpolate(m.direct.newFrom, { names: names.join(', ') });

  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!canChat}
      className={clsx(
        'group mt-2 flex w-full items-center gap-2.5 rounded-[12px] border border-[#2D3A4F] bg-[#1F2938] p-3 text-left transition duration-tap',
        canChat ? 'hover:border-[#3A4A62] hover:bg-[#222E40]' : 'cursor-not-allowed opacity-45',
      )}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#22344A] text-[#9CC3E6]">
        <Icon name="user" size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold text-[#E8EDF4]">{m.direct.private}</span>
        <span className="block truncate text-[11px] text-sidebar-muted">{meta}</span>
      </span>
      <CountBadge count={count} />
      {canChat && (
        <Icon name="chevronRight" size={14} className="text-[#5E6F87] transition group-hover:translate-x-0.5 group-hover:text-white" />
      )}
    </button>
  );
}

function AreaRow({
  icon,
  title,
  info,
  count,
  tone = 'neutral',
  disabled,
  onClick,
}: {
  icon: IconName;
  title: string;
  info: ReactNode;
  count?: number;
  tone?: PillTone;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={clsx(
          'group flex w-full items-center gap-3 rounded-[10px] px-2 py-2.5 text-left transition duration-tap',
          disabled ? 'cursor-not-allowed opacity-45' : 'hover:bg-white/[0.04]',
        )}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#212C3D] text-[#9FB0C4]">
          <Icon name={icon} size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12.5px] font-medium text-[#E8EDF4]">{title}</span>
          <span className="block truncate text-[11px] text-sidebar-muted">{info}</span>
        </span>
        {count ? <Pill tone={tone}>{count}</Pill> : null}
        {!disabled && (
          <Icon name="chevronRight" size={13} className="text-[#5E6F87] transition group-hover:translate-x-0.5 group-hover:text-white" />
        )}
      </button>
    </li>
  );
}

export function HomeView({
  onOpen,
  onChat,
}: {
  onOpen: (v: AreaView) => void;
  onChat: (place: ChatPlace) => void;
}) {
  const { m } = useI18n();
  const canTodo = usePermission('SHIFT_HANDOVER_READ');
  const canNotes = usePermission('SHIFT_NOTES_READ');
  const canComplaints = usePermission('COMPLAINTS_READ');
  const canBreakfastWishes = usePermission('BREAKFAST_WISHES_READ');
  const canLoans = usePermission('LOANS_READ');
  const canBernTicket = usePermission('BERNTICKET_ACCESS');
  const calendarToday = localIso();

  const handoverQ = useQuery({
    queryKey: ['shift-handover'],
    queryFn: () => api<ShiftHandoverStateDto>('/shift-handover'),
    enabled: canTodo || canNotes,
    ...LIVE,
  });
  const operatingDay = handoverQ.data?.activeDate ?? calendarToday;

  const notesQ = useQuery({
    queryKey: ['shift-notes', 'day', operatingDay],
    queryFn: () => api<ShiftNoteDto[]>(`/shift-notes?date=${operatingDay}`),
    enabled: canNotes && Boolean(operatingDay),
    ...LIVE,
  });
  const complaintsQ = useQuery({
    queryKey: ['complaints', 'all-for-stats'],
    queryFn: () => api<GuestComplaintDto[]>('/complaints'),
    enabled: canComplaints,
    ...LIVE,
  });
  const loansQ = useQuery({
    queryKey: ['loans', 'all-for-stats'],
    queryFn: () => api<RoomLoanDto[]>('/loans'),
    enabled: canLoans,
    ...LIVE,
  });
  const breakfastWishesQ = useQuery({
    queryKey: ['breakfast', 'wishes', calendarToday, 'OPEN', 'stats'],
    queryFn: () => api<BreakfastSpecialWishDto[]>(`/breakfast/wishes?date=${calendarToday}&status=OPEN`),
    enabled: canBreakfastWishes,
    ...LIVE,
  });

  const todo = useMemo(() => {
    if (!canTodo) return { info: m.nav.noPermission, count: 0 };
    const data = handoverQ.data;
    if (handoverQ.isLoading || !data) return { info: m.nav.loading, count: 0 };
    const open = data.totalCount - data.completedCount;
    if (data.totalCount === 0) return { info: m.nav.todoNoTasks, count: 0 };
    if (open === 0) return { info: interpolate(m.nav.todoAllDone, { shift: data.activeShiftLabel }), count: 0 };
    return { info: interpolate(m.nav.todoOpenCount, { count: open, shift: data.activeShiftLabel }), count: open };
  }, [canTodo, handoverQ.data, handoverQ.isLoading, m]);

  const notes = useMemo(() => {
    if (!canNotes) return { info: m.nav.noPermission, count: 0 };
    if (notesQ.isLoading || handoverQ.isLoading) return { info: m.nav.loading, count: 0 };
    const list = notesQ.data ?? [];
    const open = list.filter((n) => !n.completed).length;
    if (list.length === 0) return { info: m.nav.notesNoneToday, count: 0 };
    if (open === 0) return { info: interpolate(m.nav.notesAllDone, { count: list.length }), count: 0 };
    return { info: open === 1 ? m.nav.notesOpenOne : interpolate(m.nav.notesOpenCount, { count: open }), count: open };
  }, [canNotes, notesQ.data, notesQ.isLoading, handoverQ.isLoading, m]);

  const complaints = useMemo(() => {
    if (!canComplaints) return { info: m.nav.noPermission, count: 0 };
    if (complaintsQ.isLoading) return { info: m.nav.loading, count: 0 };
    const n = (complaintsQ.data ?? []).filter((c) => isoDateLocal(c.createdAt) === calendarToday).length;
    return { info: n === 0 ? m.panel.complaintsLoggedNone : interpolate(m.panel.complaintsLogged, { count: n }), count: n };
  }, [canComplaints, complaintsQ.data, complaintsQ.isLoading, calendarToday, m]);

  const breakfast = useMemo(() => {
    if (!canBreakfastWishes) return { info: m.nav.noPermission, count: 0 };
    if (breakfastWishesQ.isLoading) return { info: m.nav.loading, count: 0 };
    const n = (breakfastWishesQ.data ?? []).length;
    const info =
      n === 0
        ? m.nav.breakfastWishesNoneToday
        : n === 1
          ? m.nav.breakfastWishesOneToday
          : interpolate(m.nav.breakfastWishesCountToday, { count: n });
    return { info, count: n };
  }, [canBreakfastWishes, breakfastWishesQ.data, breakfastWishesQ.isLoading, m]);

  const loans = useMemo(() => {
    if (!canLoans) return { info: m.nav.noPermission, count: 0 };
    if (loansQ.isLoading) return { info: m.nav.loading, count: 0 };
    const n = (loansQ.data ?? []).filter((l) => isoDateLocal(l.loanedAt) === calendarToday).length;
    const info = n === 0 ? m.nav.loansNoneToday : n === 1 ? m.nav.loansOneToday : interpolate(m.nav.loansCountToday, { count: n });
    return { info, count: n };
  }, [canLoans, loansQ.data, loansQ.isLoading, calendarToday, m]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <HomeHeader onEmmaDisplay={() => onOpen('emmaDisplay')} />
      <div className="panel-scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-3">
        <ChatCard onOpen={() => onChat({ side: 'team', personId: null })} />
        <PrivateCard onOpen={() => onChat({ side: 'private', personId: null })} />
        <ul className="mt-2 flex flex-col">
          <AreaRow
            icon="ticket"
            title={m.nav.bernticketTitle}
            info={canBernTicket ? m.nav.bernticketInfo : m.nav.noPermission}
            onClick={() => onOpen('bernticket')}
          />
          <AreaRow
            icon="clipboard"
            title={m.nav.todoTitle}
            info={todo.info}
            count={todo.count}
            tone="amber"
            disabled={!canTodo}
            onClick={() => onOpen('todo')}
          />
          <AreaRow
            icon="notes"
            title={m.nav.notesTitle}
            info={notes.info}
            count={notes.count}
            tone="amber"
            disabled={!canNotes}
            onClick={() => onOpen('notes')}
          />
          <AreaRow
            icon="flag"
            title={m.nav.complaintsTitle}
            info={complaints.info}
            count={complaints.count}
            disabled={!canComplaints}
            onClick={() => onOpen('complaints')}
          />
          <AreaRow
            icon="coffee"
            title={m.nav.breakfastWishesTitle}
            info={breakfast.info}
            count={breakfast.count}
            disabled={!canBreakfastWishes}
            onClick={() => onOpen('breakfastWishes')}
          />
          <AreaRow
            icon="box"
            title={m.nav.loansTitle}
            info={loans.info}
            count={loans.count}
            disabled={!canLoans}
            onClick={() => onOpen('loans')}
          />
        </ul>
      </div>
    </div>
  );
}
