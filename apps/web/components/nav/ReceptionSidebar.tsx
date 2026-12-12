'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import type { NavCountsDto, ReservationOverview, ShiftHandoverStateDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { useLocale } from '@/lib/locale-context';
import type { NavItem } from '@/lib/permission-routes';
import { matchNavHref, RECEPTION_AREAS, type ReceptionAreaId } from '@/lib/reception-areas';
import { RECEPTION_AREA_ICONS } from '@/components/nav/area-icons';
import { IconChevronLeft, IconChevronRight } from '@/components/nav/nav-icons';

type BadgeTone = 'urgent' | 'attention' | 'info';
type NavBadge = { count: number; tone: BadgeTone; title: string };
type SidebarItem = { href: string; label: string; badge: NavBadge | null };
type SidebarArea = {
  id: ReceptionAreaId;
  label: string;
  description: string;
  items: SidebarItem[];
  badge: NavBadge | null;
};

const COLLAPSED_KEY = 'reception.sidebar.collapsed';
const LAST_PAGE_KEY = 'reception.sidebar.lastPage';
const HOTEL_TZ = 'Europe/Zurich';

const BADGE_TONE_CLASS: Record<BadgeTone, string> = {
  urgent: 'bg-[#C2413A] text-white',
  attention: 'bg-action text-white',
  info: 'bg-[#33435A] text-slate-200',
};

function Badge({ badge, className }: { badge: NavBadge; className?: string }) {
  return (
    <span
      title={badge.title}
      className={clsx(
        'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] font-medium tabular-nums leading-none',
        BADGE_TONE_CLASS[badge.tone],
        className,
      )}
    >
      {badge.count > 99 ? '99+' : badge.count}
    </span>
  );
}

function readLastPages(): Partial<Record<ReceptionAreaId, string>> {
  try {
    const raw = window.sessionStorage.getItem(LAST_PAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<Record<ReceptionAreaId, string>>) : {};
  } catch {
    return {};
  }
}

/** Ticks once a minute so the date in the desk card rolls over at midnight. */
function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function DeskNumber({ value, label, href }: { value: number; label: string; href?: string }) {
  const body = (
    <>
      <span className="block text-[17px] font-semibold leading-tight text-white tabular-nums">{value}</span>
      <span className="block text-[11px] text-[#7C8AA0]">{label}</span>
    </>
  );
  return href ? (
    <Link href={href} className="rounded-md transition-colors hover:text-white">
      {body}
    </Link>
  ) : (
    <div>{body}</div>
  );
}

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
          <DeskNumber
            value={overview.arrivals || overview.checkInPending}
            label={t('arrivals')}
            href="/r/arrivals"
          />
          <DeskNumber value={overview.departures} label={t('departures')} />
          <DeskNumber value={overview.inHouse} label={t('inHouse')} href="/r/in-house" />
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
  const [collapsed, setCollapsed] = useState(false);
  const [lastPages, setLastPages] = useState<Partial<Record<ReceptionAreaId, string>>>({});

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

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === '1');
    setLastPages(readLastPages());
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
      return next;
    });
  };

  const areas = useMemo<SidebarArea[]>(() => {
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

    return RECEPTION_AREAS.map((def) => {
      const items = def.hrefs
        .filter((href) => allowed.has(href))
        .map((href) => ({ href, label: label(href), badge: badge(href) }));
      // The rail only sums what is waiting for the team; plain info numbers stay in the list.
      const waiting = items.filter((i) => i.badge && i.badge.tone !== 'info');
      const total = waiting.reduce((n, i) => n + (i.badge?.count ?? 0), 0);
      const areaBadge: NavBadge | null = total
        ? {
            count: total,
            tone: waiting.some((i) => i.badge?.tone === 'urgent') ? 'urgent' : 'attention',
            title: tNav('counts.open', { count: total }),
          }
        : null;
      return {
        id: def.id,
        label: tNav(`areas.${def.id}`),
        description: tNav(`areaDescriptions.${def.id}`),
        items,
        badge: areaBadge,
      };
    }).filter((area) => area.items.length > 0);
  }, [nav, counts, overview, tNav, tReception]);

  const activeHref = matchNavHref(
    path,
    areas.flatMap((a) => a.items.map((i) => i.href)),
  );
  const activeArea =
    areas.find((a) => a.items.some((i) => i.href === activeHref)) ?? areas[0] ?? null;

  useEffect(() => {
    if (!activeHref || !activeArea) return;
    setLastPages((prev) => {
      if (prev[activeArea.id] === activeHref) return prev;
      const next = { ...prev, [activeArea.id]: activeHref };
      try {
        window.sessionStorage.setItem(LAST_PAGE_KEY, JSON.stringify(next));
      } catch {
        /* storage full or blocked: only the "last page" convenience is lost */
      }
      return next;
    });
  }, [activeHref, activeArea]);

  const areaHref = (area: SidebarArea) => {
    const last = lastPages[area.id];
    return last && area.items.some((i) => i.href === last) ? last : area.items[0].href;
  };

  const mainAreas = areas.filter((a) => a.id !== 'backup');
  const backupArea = areas.find((a) => a.id === 'backup') ?? null;

  const railButton = (area: SidebarArea, warning = false) => {
    const Icon = RECEPTION_AREA_ICONS[area.id];
    const active = activeArea?.id === area.id;
    return (
      <Link
        key={area.id}
        href={areaHref(area)}
        title={area.label}
        aria-current={active ? 'true' : undefined}
        className={clsx(
          'relative flex w-[60px] flex-col items-center gap-1 rounded-[10px] px-1 py-2 text-[11px] font-medium leading-none transition-colors duration-panel ease-panel',
          active
            ? 'bg-[#2B3B52] text-white'
            : warning
              ? 'text-[#E0A04A] hover:bg-white/5'
              : 'text-[#8A98AD] hover:bg-white/5 hover:text-white',
        )}
      >
        <Icon className="h-[22px] w-[22px]" />
        <span className="max-w-full truncate">{area.label}</span>
        {area.badge && (
          <Badge
            badge={area.badge}
            className="absolute right-1 top-0.5 h-[17px] min-w-[17px] border-2 border-[#141C29] px-1"
          />
        )}
      </Link>
    );
  };

  return (
    <aside className="hidden shrink-0 shadow-sidebar md:sticky md:top-0 md:flex md:h-dvh md:self-start">
      <nav
        className="sidebar-scroll flex w-[72px] shrink-0 flex-col items-center gap-1 overflow-y-auto overflow-x-hidden bg-[#141C29] py-3"
      >
        <Link
          href="/r"
          className="mb-2 block h-10 w-10 shrink-0 overflow-hidden rounded-[10px] bg-white"
          title="Prize by Radisson Bern"
        >
          <Image src="/icons/icon-192.png" alt="Prize by Radisson Bern" width={40} height={40} />
        </Link>
        {mainAreas.map((area) => railButton(area))}
        <div className="mt-auto flex flex-col items-center gap-2 pt-3">
          {backupArea && railButton(backupArea, true)}
          {railTools}
          <button
            type="button"
            onClick={toggleCollapsed}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-white/10 hover:text-white"
            aria-label={collapsed ? tNav('expandSidebar') : tNav('collapseSidebar')}
            title={collapsed ? tNav('expandSidebar') : tNav('collapseSidebar')}
          >
            {collapsed ? <IconChevronRight className="h-4 w-4" /> : <IconChevronLeft className="h-4 w-4" />}
          </button>
        </div>
      </nav>

      {!collapsed && activeArea && (
        <div className="flex w-56 flex-col bg-sidebar text-white">
          <div className="shrink-0 px-3 pt-3">
            <ReceptionDesk overview={overview} shift={shift} />
          </div>
          <div className="shrink-0 px-4 pb-2 pt-4">
            <h2 className="text-[15px] font-semibold text-white">{activeArea.label}</h2>
            <p className="mt-0.5 text-xs text-[#7C8AA0]">{activeArea.description}</p>
          </div>
          <ul className="sidebar-scroll flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-3">
            {activeArea.items.map((item) => {
              const active = item.href === activeHref;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={clsx(
                      'flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors duration-panel ease-panel',
                      active
                        ? 'bg-[#E8EDF3] font-medium text-sidebar'
                        : 'text-slate-300 hover:bg-sidebar-hover hover:text-white',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.badge && <Badge badge={item.badge} />}
                  </Link>
                </li>
              );
            })}
          </ul>
          {footer && <div className="shrink-0 border-t border-sidebar-border px-4 py-4">{footer}</div>}
        </div>
      )}
    </aside>
  );
}
