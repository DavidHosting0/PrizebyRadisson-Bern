'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { matchNavHref } from '@/lib/nav-areas';
import { IconChevronLeft, IconChevronRight } from '@/components/nav/nav-icons';

/**
 * Two-part desktop sidebar: a narrow rail with one button per area, and a panel with the
 * pages of the open area. Used by the reception (/r) and supervisor (/s) layouts.
 */

export type BadgeTone = 'urgent' | 'attention' | 'info';
export type NavBadge = { count: number; tone: BadgeTone; title: string };
export type AreaSidebarItem = { href: string; label: string; badge: NavBadge | null };
export type AreaSidebarArea = {
  id: string;
  label: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  /** Pages the user may open (already permission-filtered). Areas without pages are hidden. */
  items: AreaSidebarItem[];
  /** `bottom` areas sit at the foot of the rail (backup, settings pages). */
  placement?: 'main' | 'bottom';
  /** Rail button in amber (reception backup). */
  warning?: boolean;
  /** One wide page (the assignment board): hide the page list while this area is open. */
  hidePanel?: boolean;
};

const BADGE_TONE_CLASS: Record<BadgeTone, string> = {
  urgent: 'bg-[#C2413A] text-white',
  attention: 'bg-action text-white',
  info: 'bg-[#33435A] text-slate-200',
};

export function NavCountBadge({ badge, className }: { badge: NavBadge; className?: string }) {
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

/** A small number with a label below, for the card at the top of the panel. */
export function SidebarCardNumber({
  value,
  label,
  href,
  highlight = false,
}: {
  value: number;
  label: string;
  href?: string;
  highlight?: boolean;
}) {
  const body = (
    <>
      <span
        className={clsx(
          'block text-[17px] font-semibold leading-tight tabular-nums',
          highlight ? 'text-[#F5C27A]' : 'text-white',
        )}
      >
        {value}
      </span>
      <span className="block whitespace-nowrap text-[11px] text-[#7C8AA0]">{label}</span>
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

/** Ticks once a minute so a date shown in the sidebar card rolls over at midnight. */
export function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function readLastPages(key: string): Record<string, string> {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function AreaSidebar({
  areas: allAreas,
  path,
  rootHref,
  storageKey,
  card,
  railTools,
  footer,
}: {
  areas: AreaSidebarArea[];
  path: string;
  /** Section root (`/r`, `/s`): the logo links here and it only matches exactly. */
  rootHref: string;
  /** Prefix for the collapsed state (localStorage) and last page per area (sessionStorage). */
  storageKey: string;
  /** Card at the top of the panel (reception desk, house today). */
  card?: ReactNode;
  /** Buttons at the bottom of the rail (notifications, settings). */
  railTools?: ReactNode;
  /** User block at the bottom of the panel. */
  footer?: ReactNode;
}) {
  const tNav = useTranslations('nav');
  const collapsedKey = `${storageKey}.sidebar.collapsed`;
  const lastPageKey = `${storageKey}.sidebar.lastPage`;
  const [collapsed, setCollapsed] = useState(false);
  const [lastPages, setLastPages] = useState<Record<string, string>>({});

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(collapsedKey) === '1');
    setLastPages(readLastPages(lastPageKey));
  }, [collapsedKey, lastPageKey]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem(collapsedKey, next ? '1' : '0');
      return next;
    });
  };

  const areas = allAreas.filter((area) => area.items.length > 0);

  const activeHref = matchNavHref(
    path,
    areas.flatMap((a) => a.items.map((i) => i.href)),
    rootHref,
  );
  const activeArea =
    areas.find((a) => a.items.some((i) => i.href === activeHref)) ?? areas[0] ?? null;

  useEffect(() => {
    if (!activeHref || !activeArea) return;
    setLastPages((prev) => {
      if (prev[activeArea.id] === activeHref) return prev;
      const next = { ...prev, [activeArea.id]: activeHref };
      try {
        window.sessionStorage.setItem(lastPageKey, JSON.stringify(next));
      } catch {
        /* storage full or blocked: only the "last page" convenience is lost */
      }
      return next;
    });
  }, [activeHref, activeArea, lastPageKey]);

  const areaHref = (area: AreaSidebarArea) => {
    const last = lastPages[area.id];
    return last && area.items.some((i) => i.href === last) ? last : area.items[0].href;
  };

  /** The rail only sums what is waiting for the team; plain info numbers stay in the list. */
  const areaBadge = (area: AreaSidebarArea): NavBadge | null => {
    const waiting = area.items.filter((i) => i.badge && i.badge.tone !== 'info');
    const total = waiting.reduce((n, i) => n + (i.badge?.count ?? 0), 0);
    if (!total) return null;
    return {
      count: total,
      tone: waiting.some((i) => i.badge?.tone === 'urgent') ? 'urgent' : 'attention',
      title: tNav('counts.open', { count: total }),
    };
  };

  const mainAreas = areas.filter((a) => a.placement !== 'bottom');
  const bottomAreas = areas.filter((a) => a.placement === 'bottom');
  const panelHiddenByArea = activeArea?.hidePanel === true;
  const showPanel = !collapsed && !panelHiddenByArea && activeArea !== null;

  const railButton = (area: AreaSidebarArea) => {
    const Icon = area.icon;
    const active = activeArea?.id === area.id;
    const badge = areaBadge(area);
    return (
      <Link
        key={area.id}
        href={areaHref(area)}
        title={area.label}
        aria-current={active ? 'true' : undefined}
        className={clsx(
          'relative flex w-[64px] flex-col items-center gap-1 rounded-[10px] px-0.5 py-1.5 text-[11px] font-medium leading-none transition-colors duration-panel ease-panel',
          active
            ? 'bg-[#2B3B52] text-white'
            : area.warning
              ? 'text-[#E0A04A] hover:bg-white/5'
              : 'text-[#8A98AD] hover:bg-white/5 hover:text-white',
        )}
      >
        <Icon className="h-[22px] w-[22px]" />
        {/* Two-word labels ("Arrival Check") may wrap to a second line; single words truncate. */}
        <span
          className={clsx(
            'max-w-full',
            area.label.includes(' ') ? 'line-clamp-2 text-center leading-[1.15]' : 'truncate',
          )}
        >
          {area.label}
        </span>
        {badge && (
          <NavCountBadge
            badge={badge}
            className="absolute right-1 top-0.5 h-[17px] min-w-[17px] border-2 border-[#141C29] px-1"
          />
        )}
      </Link>
    );
  };

  return (
    <aside className="hidden shrink-0 shadow-sidebar md:sticky md:top-0 md:flex md:h-dvh md:self-start">
      <nav className="flex w-[72px] shrink-0 flex-col items-center bg-[#141C29] py-3">
        <Link
          href={rootHref}
          className="mb-2 block h-10 w-10 shrink-0 overflow-hidden rounded-[10px] bg-white"
          title="Prize by Radisson Bern"
        >
          <Image src="/icons/icon-192.png" alt="Prize by Radisson Bern" width={40} height={40} />
        </Link>
        {/* Only the areas scroll on short screens; backup, notifications and settings stay at the bottom. */}
        <div className="sidebar-scroll flex min-h-0 w-full flex-1 flex-col items-center gap-0.5 overflow-y-auto overflow-x-hidden">
          {mainAreas.map(railButton)}
        </div>
        <div className="flex shrink-0 flex-col items-center gap-1.5 pt-3">
          {bottomAreas.map(railButton)}
          {railTools}
          {!panelHiddenByArea && (
            <button
              type="button"
              onClick={toggleCollapsed}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-white/10 hover:text-white"
              aria-label={collapsed ? tNav('expandSidebar') : tNav('collapseSidebar')}
              title={collapsed ? tNav('expandSidebar') : tNav('collapseSidebar')}
            >
              {collapsed ? <IconChevronRight className="h-4 w-4" /> : <IconChevronLeft className="h-4 w-4" />}
            </button>
          )}
        </div>
      </nav>

      {showPanel && activeArea && (
        <div className="flex w-56 flex-col bg-sidebar text-white">
          {card && <div className="shrink-0 px-3 pt-3">{card}</div>}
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
                    {item.badge && <NavCountBadge badge={item.badge} />}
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
