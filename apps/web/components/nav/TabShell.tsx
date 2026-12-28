'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import clsx from 'clsx';
import type { Me } from '@/lib/api';
import { matchNavHref } from '@/lib/nav-areas';
import { getHomePath } from '@/lib/permission-routes';
import { resolveChatTitlePrefix, userTitlePrefixLabel } from '@/lib/userTitlePrefix';
import { InstallAppBanner } from '@/components/InstallAppBanner';
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { NotificationsRuntime } from '@/components/notifications/NotificationsRuntime';
import { PushPermissionBanner } from '@/components/notifications/PushPermissionBanner';
import { PhoneTabs, type PhoneTab } from '@/components/nav/PhoneTabs';
import { ThemeToggle } from '@/components/nav/ThemeToggle';
import './category-nav.css';
import './phone-shell.css';

/**
 * Frame of housekeeping, technicians and kitchen: a header with logo, name, language, light/dark
 * and notifications, and a bar at the bottom with all pages. Same look as PhoneShell; on tablets
 * the bar is lower and stays in the middle.
 */
export function TabShell({
  tabs,
  path,
  rootHref,
  user,
  full = false,
  children,
}: {
  tabs: PhoneTab[];
  path: string;
  /** Start page of the area (`/h`, `/t`, `/k`), which only matches exactly. */
  rootHref: string;
  user: Me;
  /** The page fills the screen and scrolls inside. */
  full?: boolean;
  children: ReactNode;
}) {
  const chat = path === `${rootHref}/chat` || path.startsWith(`${rootHref}/chat/`);
  const fills = full || chat;
  const activeHref = matchNavHref(path, tabs.map((tab) => tab.href), rootHref);

  return (
    <div className={clsx('fo-phone fo-staff', fills && 'is-full')} {...(chat ? { 'data-mobile-shell-chat': '' } : {})}>
      <div className="fo-phone-app">
        <header className="fo-top">
          <Link href={getHomePath(user)} className="fo-top-brand" title="Prize by Radisson Bern">
            {/* eslint-disable-next-line @next/next/no-img-element -- 8 kB, same file as in the sidebar */}
            <img src="/prize-logo.png" alt="Prize by Radisson Bern" width={224} height={142} />
          </Link>
          <span className="fo-top-user">
            {user.name}
            <small>{userTitlePrefixLabel(resolveChatTitlePrefix(user))}</small>
          </span>
          <LanguageSwitcher touch onDark />
          <ThemeToggle className="fo-tool" />
          <NotificationBell variant="bar" />
        </header>
        <NotificationsRuntime />
        <div className="fo-banners">
          <PushPermissionBanner />
        </div>
        <main className="fo-page-area">{children}</main>
        <PhoneTabs tabs={tabs} activeHref={activeHref} />
      </div>
      {!chat && <InstallAppBanner />}
    </div>
  );
}
