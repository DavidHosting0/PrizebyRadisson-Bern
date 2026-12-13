'use client';

import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import type { NavCountsDto, NavRoomStatusCounts, ReservationOverview } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { useLocale } from '@/lib/locale-context';
import type { NavItem } from '@/lib/permission-routes';
import { SUPERVISOR_AREAS } from '@/lib/supervisor-areas';
import { SUPERVISOR_AREA_ICONS } from '@/components/nav/area-icons';
import {
  AreaSidebar,
  SidebarCardNumber,
  useMinuteClock,
  type AreaSidebarArea,
  type BadgeTone,
  type NavBadge,
} from '@/components/nav/AreaSidebar';

const HOTEL_TZ = 'Europe/Zurich';

/** Date and today's rooms by board status, with how many are done. */
function HouseToday({
  rooms,
  boardHref,
}: {
  rooms: NavRoomStatusCounts | null | undefined;
  boardHref?: string;
}) {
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

  return (
    <div className="rounded-[10px] bg-[#212C3D] px-3 py-2.5">
      <p className="truncate text-xs text-sidebar-muted">
        {date} · {t('title')}
      </p>
      {rooms && (
        <>
          <div className="mt-2 flex justify-between gap-2">
            <SidebarCardNumber value={rooms.dirty} label={t('dirty')} href={boardHref} />
            <SidebarCardNumber value={rooms.inProgress} label={t('inProgress')} href={boardHref} />
            <SidebarCardNumber value={rooms.toInspect} label={t('toInspect')} highlight={rooms.toInspect > 0} />
          </div>
          <div
            className="mt-2.5 h-1 overflow-hidden rounded-full bg-[#33435A]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={rooms.total}
            aria-valuenow={rooms.done}
            aria-label={t('roomsDone', { done: rooms.done, total: rooms.total })}
          >
            <div className="h-full rounded-full bg-[#3D9A6A]" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-1 text-[11px] text-[#7C8AA0]">
            {t('roomsDone', { done: rooms.done, total: rooms.total })}
          </p>
        </>
      )}
    </div>
  );
}

export function SupervisorSidebar({
  nav,
  path,
  counts,
  canReadReservations,
  railTools,
  footer,
}: {
  /** Supervisor pages the user may open (already permission-filtered). */
  nav: NavItem[];
  path: string;
  counts: NavCountsDto | undefined;
  canReadReservations: boolean;
  /** Buttons at the bottom of the rail (notifications, settings). */
  railTools?: ReactNode;
  /** User block at the bottom of the panel. */
  footer?: ReactNode;
}) {
  const tNav = useTranslations('nav');

  const { data: overview } = useQuery({
    queryKey: ['reservations', 'overview'],
    queryFn: () => api<ReservationOverview>('/reservations/overview'),
    enabled: canReadReservations,
    refetchInterval: 60_000,
  });

  const canOpenBoard = nav.some((item) => item.href === '/s/board');

  const areas = useMemo<AreaSidebarArea[]>(() => {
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
      icon: SUPERVISOR_AREA_ICONS[def.id],
      items: def.hrefs
        .filter((href) => allowed.has(href))
        .map((href) => ({ href, label: label(href), badge: badge(href) })),
      placement: def.id === 'setup' ? 'bottom' : 'main',
      hidePanel: def.id === 'board',
    }));
  }, [nav, counts, overview, tNav]);

  return (
    <AreaSidebar
      areas={areas}
      path={path}
      rootHref="/s"
      storageKey="supervisor"
      card={<HouseToday rooms={counts?.rooms} boardHref={canOpenBoard ? '/s/board' : undefined} />}
      railTools={railTools}
      footer={footer}
    />
  );
}
