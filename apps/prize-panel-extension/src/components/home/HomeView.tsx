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
import { Count, IconTile, type IconName } from '@/components/ui/panel-ui';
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
      className={clsx('block w-full rounded-[11px] py-[7px] pl-1.5 pr-2 text-left transition duration-tap', canChat ? 'hover:bg-p-hover' : 'cursor-not-allowed opacity-45')}
    >
      <div className="flex items-center gap-2.5">
        <IconTile name="chat" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12.5px] font-medium leading-[17px] text-p-text">{m.direct.teamChat}</span>
          <span className="block truncate text-[11px] leading-[15px] text-p-muted">{meta}</span>
        </span>
      </div>
      {preview && (
        <p className="ml-[42px] mt-1 line-clamp-2 text-[12px] leading-[16.5px] text-p-soft">
          {author && <span className="font-semibold text-p-text">{author}: </span>}
          {preview}
        </p>
      )}
      {(openReq > 0 || openDmg > 0) && (
        <p className="ml-[42px] mt-1 flex items-center gap-1.5 text-[11.5px] font-medium leading-4 text-p-amber">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
          <span className="truncate">
            {[
              openReq > 0 && (openReq === 1 ? m.panel.requestsOpenOne : interpolate(m.panel.requestsOpen, { count: openReq })),
              openDmg > 0 && (openDmg === 1 ? m.panel.damagesOpenOne : interpolate(m.panel.damagesOpen, { count: openDmg })),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </p>
      )}
    </button>
  );
}

/** Private messages: who has written, never what. */
function PrivateRow({ onOpen }: { onOpen: () => void }) {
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

  return <AreaRow icon="user" title={m.direct.private} info={meta} count={count} task disabled={!canChat} onClick={onOpen} />;
}

function AreaRow({
  icon,
  title,
  info,
  count,
  task,
  disabled,
  onClick,
}: {
  icon: IconName;
  title: string;
  info: ReactNode;
  count?: number;
  /** Work to do (counts black), not only information. */
  task?: boolean;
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
          'group flex w-full items-center gap-2.5 rounded-[11px] py-[7px] pl-1.5 pr-2 text-left transition duration-tap',
          disabled ? 'cursor-not-allowed opacity-45' : 'hover:bg-p-hover',
        )}
      >
        <IconTile name={icon} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12.5px] font-medium leading-[17px] text-p-text">{title}</span>
          <span className="block truncate text-[11px] leading-[15px] text-p-muted">{info}</span>
        </span>
        {count ? <Count info={!task}>{count}</Count> : null}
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
    <div className="flex h-full min-h-0 flex-col bg-p-canvas">
      <HomeHeader onEmmaDisplay={() => onOpen('emmaDisplay')} />
      <div className="panel-scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
        <ul className="home-list flex flex-col">
          <li>
            <ChatCard onOpen={() => onChat({ side: 'team', personId: null })} />
          </li>
          <PrivateRow onOpen={() => onChat({ side: 'private', personId: null })} />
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
            task
            disabled={!canTodo}
            onClick={() => onOpen('todo')}
          />
          <AreaRow
            icon="notes"
            title={m.nav.notesTitle}
            info={notes.info}
            count={notes.count}
            task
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
