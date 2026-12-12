'use client';

import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import type { NavCountsDto, ReservationOverview, ShiftHandoverStateDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { useLocale } from '@/lib/locale-context';
import type { NavItem } from '@/lib/permission-routes';
import { RECEPTION_AREAS } from '@/lib/reception-areas';
import { RECEPTION_AREA_ICONS } from '@/components/nav/area-icons';
import {
  AreaSidebar,
  SidebarCardNumber,
  useMinuteClock,
  type AreaSidebarArea,
  type BadgeTone,
  type NavBadge,
} from '@/components/nav/AreaSidebar';

const HOTEL_TZ = 'Europe/Zurich';

/** Date, active shift and today's arrivals / departures / in-house numbers. */
function ReceptionDesk({
  overview,
  shift,
}: {
  overview: ReservationOverview | undefined;
  shift: ShiftHandoverStateDto | undefined;
}) {
  const t = useTranslations('nav.desk');
  const { locale } = useLocale();
  const now = useMinuteClock();
  const date = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: HOTEL_TZ,
  }).format(now);
  const shiftLabel = shift
    ? t.has(shift.activeShift)
      ? t(shift.activeShift)
      : shift.activeShiftLabel
    : null;

  return (
    <div className="rounded-[10px] bg-[#212C3D] px-3 py-2.5">
      <p className="truncate text-xs text-sidebar-muted">
        {date}
        {shiftLabel ? ` · ${shiftLabel}` : ''}
      </p>
      {overview && (
        <div className="mt-2 flex gap-4">
          <SidebarCardNumber
            value={overview.arrivals || overview.checkInPending}
            label={t('arrivals')}
            href="/r/arrivals"
          />
          <SidebarCardNumber value={overview.departures} label={t('departures')} />
          <SidebarCardNumber value={overview.inHouse} label={t('inHouse')} href="/r/in-house" />
        </div>
      )}
    </div>
  );
}

export function ReceptionSidebar({
  nav,
  path,
  counts,
  canReadReservations,
  canReadShift,
  railTools,
  footer,
}: {
  /** Reception pages the user may open (already permission-filtered). */
  nav: NavItem[];
  path: string;
  counts: NavCountsDto | undefined;
  canReadReservations: boolean;
  canReadShift: boolean;
  /** Buttons at the bottom of the rail (notifications, settings). */
  railTools?: ReactNode;
  /** User block at the bottom of the panel. */
  footer?: ReactNode;
}) {
  const tNav = useTranslations('nav');
  const tReception = useTranslations('reception');

  const { data: overview } = useQuery({
    queryKey: ['reservations', 'overview'],
    queryFn: () => api<ReservationOverview>('/reservations/overview'),
    enabled: canReadReservations,
    refetchInterval: 60_000,
  });
  const { data: shift } = useQuery({
    queryKey: ['shift-handover'],
    queryFn: () => api<ShiftHandoverStateDto>('/shift-handover'),
    enabled: canReadShift,
    refetchInterval: 5 * 60_000,
  });

  const areas = useMemo<AreaSidebarArea[]>(() => {
    const allowed = new Set(nav.map((item) => item.href));
    const byHref = new Map(nav.map((item) => [item.href, item]));

    const label = (href: string): string => {
      if (href === '/r') return tNav('groups.overview');
      if (href === '/r/rooms') return tReception('dashboard.roomBoard');
      if (href === '/r/review-analyzer') return tNav('reviewAnalyzerOverview');
      const item = byHref.get(href);
      return item ? tNav(item.labelKey) : href;
    };

    const open = (count: number | null | undefined, tone: BadgeTone): NavBadge | null =>
      count ? { count, tone, title: tNav('counts.open', { count }) } : null;

    const badge = (href: string): NavBadge | null => {
      switch (href) {
        case '/r/requests': {
          const urgent = counts?.serviceRequestsUrgent ?? 0;
          const b = open(counts?.serviceRequestsOpen, urgent > 0 ? 'urgent' : 'attention');
          return b && urgent > 0
            ? { ...b, title: `${b.title} · ${tNav('counts.urgent', { count: urgent })}` }
            : b;
        }
        case '/r/puzzle':
          return open(counts?.puzzelOpen, 'attention');
        case '/r/beschwerden':
          return open(counts?.complaintsOpen, 'attention');
        case '/r/damages':
          return open(counts?.damageReportsOpen, 'info');
        case '/r/fruehstueck-sonderwuensche':
          return open(counts?.breakfastWishesOpenToday, 'info');
        case '/r/leihartikel':
          return open(counts?.loansActive, 'info');
        case '/r/arrivals': {
          const n = overview ? overview.arrivals || overview.checkInPending : 0;
          return n ? { count: n, tone: 'info', title: `${n} ${tNav('desk.arrivals')}` } : null;
        }
        case '/r/in-house': {
          const n = overview?.inHouse ?? 0;
          return n ? { count: n, tone: 'info', title: `${n} ${tNav('desk.inHouse')}` } : null;
        }
        default:
          return null;
      }
    };

    return RECEPTION_AREAS.map((def) => ({
      id: def.id,
      label: tNav(`areas.${def.id}`),
      description: tNav(`areaDescriptions.${def.id}`),
      icon: RECEPTION_AREA_ICONS[def.id],
      items: def.hrefs
        .filter((href) => allowed.has(href))
        .map((href) => ({ href, label: label(href), badge: badge(href) })),
      placement: def.id === 'backup' ? 'bottom' : 'main',
      warning: def.id === 'backup',
    }));
  }, [nav, counts, overview, tNav, tReception]);

  return (
    <AreaSidebar
      areas={areas}
      path={path}
      rootHref="/r"
      storageKey="reception"
      card={<ReceptionDesk overview={overview} shift={shift} />}
      railTools={railTools}
      footer={footer}
    />
  );
}
