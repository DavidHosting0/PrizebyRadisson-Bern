'use client';

import Link from 'next/link';
import { Fragment, useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { matchNavHref } from '@/lib/nav-areas';
import { CaretRight, DuoSidebar } from '@/components/nav/duotone-icons';

export type BadgeTone = 'urgent' | 'attention' | 'info';
export type NavBadge = { count: number; tone: BadgeTone; title: string };

export type CategorySidebarArea = {
  id: string;
  label: string;
  description?: string;
  icon: ComponentType<{ className?: string }>;
  /** Pages the user may open (already permission-filtered). Areas without pages are hidden. */
  items: Array<{ href: string; label: string; badge?: NavBadge | null }>;
  /** `bottom` areas sit at the foot of the sidebar (backup, settings pages). */
  placement?: 'main' | 'bottom';
  /** Icon in amber (front office backup). */
  warning?: boolean;
  /** Leaves a small gap above, so related areas read as one group. */
  startsGroup?: boolean;
  /** One wide page (the assignment board): the sidebar folds to icons while it is open. */
  wide?: boolean;
};

export function Count({ badge }: { badge: NavBadge }) {
  return (
    <span className={clsx('fo-count', badge.tone === 'urgent' && 'is-urgent', badge.tone === 'info' && 'is-info')} title={badge.title}>
      {badge.count > 99 ? '99+' : badge.count}
    </span>
  );
}

/** Sums what is waiting for the team; plain info numbers stay with their page. */
function waitingIn(area: CategorySidebarArea, title: (count: number) => string): NavBadge | null {
  const waiting = area.items.filter((i) => i.badge && i.badge.tone !== 'info');
  const count = waiting.reduce((n, i) => n + (i.badge?.count ?? 0), 0);
  if (!count) return null;
  return {
    count,
    tone: waiting.some((i) => i.badge?.tone === 'urgent') ? 'urgent' : 'attention',
    title: title(count),
  };
}

/** One category: a link when it has one page, otherwise a button with its pages below. */
export function CategoryArea({
  area,
  activeHref,
  expanded,
  rail = false,
  onToggle,
}: {
  area: CategorySidebarArea;
  /** Page that is open now, in any category. */
  activeHref: string | null;
  expanded: boolean;
  /** Only the icon is shown. */
  rail?: boolean;
  onToggle: () => void;
}) {
  const tNav = useTranslations('nav');
  const pagesId = useId();
  const Icon = area.icon;
  const here = area.items.some((i) => i.href === activeHref);
  const single = area.items.length === 1;
  const open = expanded && !single;
  const badge = open ? null : waitingIn(area, (count) => tNav('counts.open', { count }));
  const rowClass = clsx('fo-area', here && 'is-here', area.warning && 'is-warning');
  const row = (
    <>
      <span className="fo-tile">
        <Icon className="fo-icon" />
      </span>
      <span className="fo-label">{area.label}</span>
      {badge && <Count badge={badge} />}
      {!single && <CaretRight className="fo-caret" />}
    </>
  );
  const title = rail ? area.label : area.description;

  if (single) {
    return (
      <Link href={area.items[0].href} className={rowClass} title={title} aria-label={area.label} aria-current={here ? 'page' : undefined}>
        {row}
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        className={rowClass}
        title={title}
        aria-label={area.label}
        aria-expanded={open}
        aria-controls={open ? pagesId : undefined}
        onClick={onToggle}
      >
        {row}
      </button>
      {open && (
        <ul id={pagesId} className="fo-pages">
          {area.items.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="fo-page" title={item.label} aria-current={item.href === activeHref ? 'page' : undefined}>
                <span className="fo-label">{item.label}</span>
                {item.badge && <Count badge={item.badge} />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * Desktop sidebar of the front office, the supervisor and the administration: one floating card
 * with all categories. Categories with several pages fold open in place, categories with one page
 * are links. It can be folded to icons; a click on a category then opens the card until a page is
 * chosen.
 * Styles in category-nav.css.
 */
export function CategorySidebar({
  areas: allAreas,
  path,
  rootHref,
  storageKey,
  card,
  user,
}: {
  areas: CategorySidebarArea[];
  path: string;
  /** Section root (`/r`): the logo links here and it only matches exactly. */
  rootHref: string;
  /** Prefix for the folded state in localStorage. */
  storageKey: string;
  /** Card above the user row (date, shift, numbers of the day). */
  card?: ReactNode;
  /** User row at the bottom. */
  user?: ReactNode;
}) {
  const tNav = useTranslations('nav');
  const asideRef = useRef<HTMLElement>(null);
  const collapsedKey = `${storageKey}.sidebar.collapsed`;

  const areas = allAreas.filter((area) => area.items.length > 0);
  const activeHref = matchNavHref(
    path,
    areas.flatMap((a) => a.items.map((i) => i.href)),
    rootHref,
  );
  const activeArea = areas.find((a) => a.items.some((i) => i.href === activeHref));
  const activeId = activeArea?.id ?? null;
  const wide = !!activeArea?.wide;

  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.localStorage.getItem(collapsedKey) === '1',
  );
  /** Folded sidebar that is open for a moment to choose a page. */
  const [peek, setPeek] = useState(false);
  const [open, setOpen] = useState<string[]>(activeId ? [activeId] : []);
  const rail = (collapsed || wide) && !peek;

  useEffect(() => {
    if (activeId) setOpen([activeId]);
  }, [activeId]);

  useEffect(() => setPeek(false), [path]);

  // Long lists: keep the open page in sight.
  useEffect(() => {
    asideRef.current?.querySelector('.fo-list [aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [activeHref, open]);

  useEffect(() => {
    if (!peek) return;
    const onPointer = (e: PointerEvent) => {
      if (!asideRef.current?.contains(e.target as Node)) setPeek(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPeek(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [peek]);

  const fold = () => {
    if (wide) {
      setPeek(rail);
      return;
    }
    const next = !rail;
    setPeek(false);
    setCollapsed(next);
    window.localStorage.setItem(collapsedKey, next ? '1' : '0');
  };

  const toggleArea = (id: string) => {
    if (rail) {
      setPeek(true);
      setOpen((prev) => (prev.includes(id) ? prev : [...prev, id]));
    } else {
      setOpen((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    }
  };

  const main = areas.filter((a) => a.placement !== 'bottom');
  const bottom = areas.filter((a) => a.placement === 'bottom');
  const renderArea = (area: CategorySidebarArea) => (
    <CategoryArea
      area={area}
      activeHref={activeHref}
      expanded={!rail && open.includes(area.id)}
      rail={rail}
      onToggle={() => toggleArea(area.id)}
    />
  );
  const foldLabel = rail ? tNav('expandSidebar') : tNav('collapseSidebar');

  return (
    <aside ref={asideRef} className={clsx('fo-side', rail && 'is-rail')}>
      <div className="fo-brand">
        <Link href={rootHref} title="Prize by Radisson Bern">
          {/* eslint-disable-next-line @next/next/no-img-element -- 8 kB, shown at once on every page */}
          <img src="/prize-logo.png" alt="Prize by Radisson Bern" width={224} height={142} />
        </Link>
        <button type="button" className="fo-ghost" onClick={fold} title={foldLabel} aria-label={foldLabel} aria-expanded={!rail}>
          <DuoSidebar className="h-5 w-5" />
        </button>
      </div>
      <nav className="fo-list">
        {main.map((area, i) => (
          <Fragment key={area.id}>
            {area.startsGroup && i > 0 && <div className="fo-gap" />}
            {renderArea(area)}
          </Fragment>
        ))}
      </nav>
      <div className="fo-foot">
        {!rail && card}
        {bottom.map((area) => (
          <Fragment key={area.id}>{renderArea(area)}</Fragment>
        ))}
        {user}
      </div>
    </aside>
  );
}
