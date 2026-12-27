'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import type { NavCountsDto, ReservationOverview, ShiftHandoverStateDto } from '@housekeeping/shared';
import { api, type Me } from '@/lib/api';
import { useLocale } from '@/lib/locale-context';
import type { NavItem } from '@/lib/permission-routes';
import { RECEPTION_AREAS, type ReceptionAreaId } from '@/lib/reception-areas';
import { resolveChatTitlePrefix, userTitlePrefixLabel } from '@/lib/userTitlePrefix';
import { useMinuteClock, type BadgeTone, type NavBadge } from '@/components/nav/AreaSidebar';
import { CategorySidebar, type CategorySidebarArea } from '@/components/nav/CategorySidebar';
import { DuoSettings, DuoSignOut, receptionAreaIcon } from '@/components/nav/duotone-icons';

const HOTEL_TZ = 'Europe/Zurich';

/** Areas that begin a new group in the list. */
const GROUP_STARTS: ReadonlySet<ReceptionAreaId> = new Set(['guests', 'service', 'guides']);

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
    <div className="fo-desk">
      <p>
        {date}
        {shiftLabel ? ` · ${shiftLabel}` : ''}
      </p>
      {overview && (
        <div>
          <Link href="/r/arrivals">
            <b>{overview.arrivals || overview.checkInPending}</b>
            {t('arrivals')}
          </Link>
          <span>
            <b>{overview.departures}</b>
            {t('departures')}
          </span>
          <Link href="/r/in-house">
            <b>{overview.inHouse}</b>
            {t('inHouse')}
          </Link>
        </div>
      )}
    </div>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return (parts[0] ?? '?').slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Photo or initials, name and role; the buttons open the profile and sign out. */
export function UserRow({ user, onOpenProfile, onSignOut }: { user: Me; onOpenProfile: () => void; onSignOut: () => void }) {
  const t = useTranslations('common');
  const tProfile = useTranslations('profile');
  const role = userTitlePrefixLabel(resolveChatTitlePrefix(user));
  const profile = tProfile('openProfile');
  return (
    <div className="fo-user">
      <button type="button" className="fo-photo" onClick={onOpenProfile} title={profile} aria-label={profile}>
        {user.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
          <img src={user.avatarUrl} alt="" />
        ) : (
          initials(user.name)
        )}
      </button>
      <span title={user.email}>
        {user.name}
        <small>{role || user.email}</small>
      </span>
      <button type="button" className="fo-ghost" onClick={onOpenProfile} title={profile} aria-label={profile}>
        <DuoSettings className="h-5 w-5" />
      </button>
      <button type="button" className="fo-ghost" onClick={onSignOut} title={t('signOut')} aria-label={t('signOut')}>
        <DuoSignOut className="h-5 w-5" />
      </button>
    </div>
  );
}

type ReceptionMenuSource = {
  /** Reception pages the user may open (already permission-filtered). */
  nav: NavItem[];
  counts: NavCountsDto | undefined;
  canReadReservations: boolean;
  canReadShift: boolean;
};

/** Categories with their pages and counters, and the card of the day; for the sidebar and the phone menu. */
export function useReceptionMenu({ nav, counts, canReadReservations, canReadShift }: ReceptionMenuSource) {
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

  const areas = useMemo<CategorySidebarArea[]>(() => {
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
      icon: receptionAreaIcon(def.id),
      items: def.hrefs
        .filter((href) => allowed.has(href))
        .map((href) => ({ href, label: label(href), badge: badge(href) })),
      placement: def.id === 'backup' ? 'bottom' : 'main',
      warning: def.id === 'backup',
      startsGroup: GROUP_STARTS.has(def.id),
    }));
  }, [nav, counts, overview, tNav, tReception]);

  return { areas, card: <ReceptionDesk overview={overview} shift={shift} /> };
}

export function ReceptionSidebar({
  path,
  user,
  onOpenProfile,
  onSignOut,
  ...source
}: ReceptionMenuSource & {
  path: string;
  user: Me;
  onOpenProfile: () => void;
  onSignOut: () => void;
}) {
  const { areas, card } = useReceptionMenu(source);
  return (
    <CategorySidebar
      areas={areas}
      path={path}
      rootHref="/r"
      storageKey="reception"
      card={card}
      user={<UserRow user={user} onOpenProfile={onOpenProfile} onSignOut={onSignOut} />}
    />
  );
}
