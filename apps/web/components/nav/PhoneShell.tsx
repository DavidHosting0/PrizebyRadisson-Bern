'use client';

import Link from 'next/link';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type PointerEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { emitCommandBus } from '@/lib/command-bus';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import { matchNavHref } from '@/lib/nav-areas';
import { toPhonePath } from '@/lib/phone-mode';
import { InstallAppBanner } from '@/components/InstallAppBanner';
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { CategoryArea, Count, type CategorySidebarArea } from '@/components/nav/CategorySidebar';
import { DuoDesktop, DuoSearch, IconMenu, IconX } from '@/components/nav/duotone-icons';
import { PageBarProvider } from '@/components/nav/page-bar-context';
import { ThemeToggle } from '@/components/nav/ThemeToggle';
import './phone-shell.css';

export type PhoneTab = { href: string; label: string; icon: ComponentType<{ className?: string }> };

/** Pages that fill the screen and scroll inside: the chat, the map and the handover notes. */
const FULL_PAGE = /\/(chat|monitor-map|schichtuebergabe)$/;

/**
 * Phone view of the front office and the supervisor: a header with menu, title, search and
 * notifications, a menu from the left with all categories of the desktop sidebar, and a bar at
 * the bottom with the most used pages. Pages put their title into the header through AppPageChrome;
 * for the others the name from the menu stands there. Styles in phone-shell.css.
 */
export function PhoneShell({
  areas: allAreas,
  tabs,
  path,
  rootHref,
  card,
  user,
  banners,
  action,
  onExitPhone,
  children,
}: {
  /** The same categories as in the desktop sidebar. */
  areas: CategorySidebarArea[];
  tabs: PhoneTab[];
  path: string;
  /** Section root (`/r`, `/s`), which only matches exactly. */
  rootHref: string;
  /** Card with the numbers of the day. */
  card?: ReactNode;
  /** User row; gets a function that closes the menu. */
  user: (closeMenu: () => void) => ReactNode;
  /** Notices between header and page. */
  banners?: ReactNode;
  /** Round button above the bottom bar. */
  action?: ReactNode;
  onExitPhone: () => void;
  children: ReactNode;
}) {
  const t = useTranslations('nav.phone');
  const tCommon = useTranslations('common');
  const tSearch = useTranslations('commandPalette');
  const appRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const swipeFrom = useRef<{ x: number; y: number } | null>(null);
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openArea, setOpenArea] = useState<string | null>(null);

  const areas = useMemo(
    () =>
      allAreas
        .filter((area) => area.items.length > 0)
        .map((area) => ({ ...area, items: area.items.map((item) => ({ ...item, href: toPhonePath(item.href) })) })),
    [allAreas],
  );
  const items = areas.flatMap((area) => area.items);
  const activeHref = matchNavHref(path, items.map((item) => item.href), rootHref);
  const pageName = items.find((item) => item.href === activeHref)?.label ?? '';
  const full = FULL_PAGE.test(path);

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useEffect(closeMenu, [path, closeMenu]);
  useOverlayKeyboard({ open: menuOpen, onClose: closeMenu, containerRef: menuRef });

  useEffect(() => {
    if (!menuOpen) return;
    // All categories folded, so the whole list is in sight.
    setOpenArea(null);
    listRef.current?.scrollTo(0, 0);
    const app = appRef.current;
    const root = document.documentElement;
    if (app) app.inert = true;
    root.style.overflow = 'hidden';
    return () => {
      if (app) app.inert = false;
      root.style.overflow = '';
    };
  }, [menuOpen]);

  useEffect(() => {
    listRef.current?.querySelector('[aria-expanded="true"] + ul')?.scrollIntoView({ block: 'nearest' });
  }, [openArea]);

  const onSwipeEnd = (e: PointerEvent) => {
    const from = swipeFrom.current;
    swipeFrom.current = null;
    if (from && from.x - e.clientX > 60 && Math.abs(from.y - e.clientY) < 50) closeMenu();
  };

  const pageBar = useMemo(() => ({ phoneTitle: titleSlot }), [titleSlot]);

  const renderAreas = (placement: 'main' | 'bottom') =>
    areas
      .filter((area) => (area.placement ?? 'main') === placement)
      .map((area, i) => (
        <Fragment key={area.id}>
          {area.startsGroup && i > 0 && <div className="fo-gap" />}
          <CategoryArea
            area={area}
            activeHref={activeHref}
            expanded={openArea === area.id}
            onToggle={() => setOpenArea((prev) => (prev === area.id ? null : area.id))}
          />
        </Fragment>
      ));

  return (
    <div className={clsx('fo-phone', full && 'is-full', !!action && 'has-action')} {...(path.endsWith('/chat') ? { 'data-mobile-shell-chat': '' } : {})}>
      <div ref={appRef} className="fo-phone-app">
        <header className="fo-top">
          <button
            type="button"
            className="fo-tool"
            onClick={() => setMenuOpen(true)}
            title={t('open')}
            aria-label={t('open')}
            aria-expanded={menuOpen}
          >
            <IconMenu className="h-[22px] w-[22px]" />
          </button>
          <div className="fo-top-title">
            <div ref={setTitleSlot} className="fo-top-slot" />
            <h1 className="fo-top-name">{pageName}</h1>
          </div>
          <button
            type="button"
            className="fo-tool"
            onClick={() => emitCommandBus({ type: 'palette:open' })}
            title={tSearch('title')}
            aria-label={tSearch('title')}
          >
            <DuoSearch className="h-[22px] w-[22px]" />
          </button>
          <NotificationBell variant="bar" />
        </header>
        <div className="fo-banners">{banners}</div>
        <main className="fo-page-area">
          <PageBarProvider value={pageBar}>{children}</PageBarProvider>
        </main>
        {action}
        <nav className="fo-tabs" aria-label={t('main')} data-mobile-bottom-nav>
          {tabs.map(({ href, label, icon: Icon }) => {
            const badge = items.find((item) => item.href === href)?.badge;
            return (
              <Link key={href} href={href} aria-current={href === activeHref ? 'page' : undefined}>
                <i>
                  <Icon className="h-[22px] w-[22px]" />
                  {badge && badge.tone !== 'info' && <Count badge={badge} />}
                </i>
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
      {!full && <InstallAppBanner />}

      <div className={clsx('fo-shade', menuOpen && 'is-open')} onClick={closeMenu} aria-hidden />
      <aside
        ref={menuRef}
        className={clsx('fo-menu', menuOpen && 'is-open')}
        role="dialog"
        aria-modal
        aria-label={t('all')}
        onPointerDown={(e) => {
          swipeFrom.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={onSwipeEnd}
        // A tap on the page that is already open does not change the path.
        onClick={(e) => {
          if ((e.target as Element).closest('a')) closeMenu();
        }}
      >
        <div className="fo-brand">
          {/* eslint-disable-next-line @next/next/no-img-element -- 8 kB, same file as in the sidebar */}
          <img src="/prize-logo.png" alt="Prize by Radisson Bern" width={224} height={142} />
          <button type="button" className="fo-ghost" data-autofocus onClick={closeMenu} title={t('close')} aria-label={t('close')}>
            <IconX className="h-5 w-5" />
          </button>
        </div>
        <div ref={listRef} className="fo-list">
          <nav>{renderAreas('main')}</nav>
          {card}
          <nav>{renderAreas('bottom')}</nav>
        </div>
        <div className="fo-foot">
          <div className="fo-menu-tools">
            <ThemeToggle withLabel />
            <LanguageSwitcher named onDark touch />
            <button
              type="button"
              onClick={() => {
                closeMenu();
                onExitPhone();
              }}
              title={tCommon('desktopView')}
              aria-label={tCommon('desktopView')}
            >
              <DuoDesktop className="h-5 w-5" />
              <span>{tCommon('desktopShort')}</span>
            </button>
          </div>
          {user(closeMenu)}
        </div>
      </aside>
    </div>
  );
}
