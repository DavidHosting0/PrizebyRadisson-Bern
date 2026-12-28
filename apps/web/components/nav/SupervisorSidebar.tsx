'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import type { NavCountsDto, NavRoomStatusCounts, ReservationOverview } from '@housekeeping/shared';
import { useDirectChatBadge } from '@/lib/hooks/useDirectChatBadge';
import { api, type Me } from '@/lib/api';
import { useMinuteClock } from '@/lib/hooks/useMinuteClock';
import { useLocale } from '@/lib/locale-context';
import type { NavItem } from '@/lib/permission-routes';
import { SUPERVISOR_AREAS, type SupervisorAreaId } from '@/lib/supervisor-areas';
import { CategorySidebar, type BadgeTone, type CategorySidebarArea, type NavBadge } from '@/components/nav/CategorySidebar';
import { supervisorAreaIcon } from '@/components/nav/duotone-icons';
import { UserRow } from '@/components/nav/UserRow';

const HOTEL_TZ = 'Europe/Zurich';

/** Areas that begin a new group in the list. */
const GROUP_STARTS: ReadonlySet<SupervisorAreaId> = new Set(['board', 'team']);

/** Date and today's rooms by board status, with how many are done; for the sidebar and the phone menu. */
export function HouseToday({ rooms, boardHref }: { rooms: NavRoomStatusCounts | null | undefined; boardHref?: string }) {
  const t = useTranslations('nav.house');
  const { locale } = useLocale();
  const now = useMinuteClock();
  const date = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: HOTEL_TZ,
  }).format(now);
  const percent = rooms && rooms.total > 0 ? Math.round((rooms.done / rooms.total) * 100) : 0;
  const number = (value: number, label: string, href?: string) => {
    const text = (
      <>
        <b>{value}</b>
        {label}
      </>
    );
    return href ? <Link href={href}>{text}</Link> : <span>{text}</span>;
  };

  return (
    <div className="fo-desk">
      <p>
        {date} · {t('title')}
      </p>
      {rooms && (
        <>
          <div>
            {number(rooms.dirty, t('dirty'), boardHref)}
            {number(rooms.inProgress, t('inProgress'), boardHref)}
            {number(rooms.toInspect, t('toInspect'))}
          </div>
          <div className="fo-done" aria-hidden>
            <i style={{ width: `${percent}%` }} />
          </div>
          <p>{t('roomsDone', { done: rooms.done, total: rooms.total })}</p>
        </>
      )}
    </div>
  );
}

type SupervisorMenuSource = {
  /** Supervisor pages the user may open (already permission-filtered). */
  nav: NavItem[];
  counts: NavCountsDto | undefined;
  canReadReservations: boolean;
};

/** Areas with their pages and counters, for the sidebar and the phone menu. */
export function useSupervisorAreas({ nav, counts, canReadReservations }: SupervisorMenuSource) {
  const tNav = useTranslations('nav');
  const chatBadge = useDirectChatBadge();

  const { data: overview } = useQuery({
    queryKey: ['reservations', 'overview'],
    queryFn: () => api<ReservationOverview>('/reservations/overview'),
    enabled: canReadReservations,
    refetchInterval: 60_000,
  });

  return useMemo<CategorySidebarArea[]>(() => {
    const allowed = new Set(nav.map((item) => item.href));
    const byHref = new Map(nav.map((item) => [item.href, item]));
    const label = (href: string): string => {
      const item = byHref.get(href);
      return item ? tNav(item.labelKey) : href;
    };

    const open = (count: number | null | undefined, tone: BadgeTone): NavBadge | null =>
      count ? { count, tone, title: tNav('counts.open', { count }) } : null;

    const badge = (href: string): NavBadge | null => {
      switch (href) {
        case '/s/chat':
          return chatBadge;
        case '/s/board': {
          const n = counts?.roomsUnassigned ?? 0;
          return n ? { count: n, tone: 'attention', title: tNav('counts.unassigned', { count: n }) } : null;
        }
        case '/s/requests': {
          const urgent = counts?.serviceRequestsUrgent ?? 0;
          const b = open(counts?.serviceRequestsOpen, urgent > 0 ? 'urgent' : 'attention');
          return b && urgent > 0
            ? { ...b, title: `${b.title} · ${tNav('counts.urgent', { count: urgent })}` }
            : b;
        }
        case '/s/damages':
          return open(counts?.damageReportsOpen, 'info');
        case '/s/open-tasks': {
          const rooms = counts?.rooms;
          return rooms ? open(rooms.dirty + rooms.inProgress, 'info') : null;
        }
        case '/s/departures': {
          const n = overview?.departures ?? 0;
          return n ? { count: n, tone: 'info', title: `${n} ${tNav('desk.departures')}` } : null;
        }
        default:
          return null;
      }
    };

    return SUPERVISOR_AREAS.map((def) => ({
      id: def.id,
      label: tNav(`supervisorAreas.${def.id}`),
      description: tNav(`supervisorAreaDescriptions.${def.id}`),
      icon: supervisorAreaIcon(def.id),
      items: def.hrefs
        .filter((href) => allowed.has(href))
        .map((href) => ({ href, label: label(href), badge: badge(href) })),
      placement: def.id === 'setup' ? 'bottom' : 'main',
      startsGroup: GROUP_STARTS.has(def.id),
      wide: def.id === 'board',
    }));
  }, [nav, counts, overview, chatBadge, tNav]);
}

export function SupervisorSidebar({
  path,
  user,
  onOpenProfile,
  onSignOut,
  ...source
}: SupervisorMenuSource & {
  path: string;
  user: Me;
  onOpenProfile: () => void;
  onSignOut: () => void;
}) {
  const { nav, counts } = source;
  const areas = useSupervisorAreas(source);
  const canOpenBoard = nav.some((item) => item.href === '/s/board');

  return (
    <CategorySidebar
      areas={areas}
      path={path}
      rootHref="/s"
      storageKey="supervisor"
      card={<HouseToday rooms={counts?.rooms} boardHref={canOpenBoard ? '/s/board' : undefined} />}
      user={<UserRow user={user} onOpenProfile={onOpenProfile} onSignOut={onSignOut} />}
    />
  );
}
