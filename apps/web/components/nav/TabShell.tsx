'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import clsx from 'clsx';
import type { Me } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { matchNavHref } from '@/lib/nav-areas';
import { getHomePath } from '@/lib/permission-routes';
import { resolveChatTitlePrefix, userTitlePrefixLabel } from '@/lib/userTitlePrefix';
import { InstallAppBanner } from '@/components/InstallAppBanner';
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { NotificationsRuntime } from '@/components/notifications/NotificationsRuntime';
import { PushPermissionBanner } from '@/components/notifications/PushPermissionBanner';
import { CaretRight } from '@/components/nav/duotone-icons';
import { PhoneTabs, type PhoneTab } from '@/components/nav/PhoneTabs';
import { ThemeToggle } from '@/components/nav/ThemeToggle';
import { UserPhoto } from '@/components/nav/UserPhoto';
import { ProfilePhotoSheet } from '@/components/profile/ProfilePhotoSheet';
import './category-nav.css';
import './phone-shell.css';

/**
 * Frame of housekeeping, technicians and kitchen: a header with the sign from the logo, the
 * signed-in person (opens the profile with the sign-out), language, light/dark and notifications,
 * and a bar at the bottom with all pages. Same look as PhoneShell; on tablets the bar stays in the
 * middle.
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
  const { logout } = useAuth();
  const router = useRouter();
  const tProfile = useTranslations('profile');
  const [profileOpen, setProfileOpen] = useState(false);
  const chat = path === `${rootHref}/chat` || path.startsWith(`${rootHref}/chat/`);
  const fills = full || chat;
  const activeHref = matchNavHref(path, tabs.map((tab) => tab.href), rootHref);

  return (
    <div className={clsx('fo-phone fo-staff', fills && 'is-full')} {...(chat ? { 'data-mobile-shell-chat': '' } : {})}>
      <div className="fo-phone-app">
        <header className="fo-top">
          <Link href={getHomePath(user)} className="fo-top-brand" title="Prize by Radisson Bern">
            {/* eslint-disable-next-line @next/next/no-img-element -- small, cut from PrizeByRadisson.png */}
            <img src="/prize-sign.png" alt="Prize by Radisson Bern" width={130} height={176} />
          </Link>
          <button
            type="button"
            className="fo-top-user"
            onClick={() => setProfileOpen(true)}
            title={tProfile('openProfile')}
            aria-haspopup="dialog"
          >
            <span className="fo-photo">
              <UserPhoto user={user} />
            </span>
            <span className="fo-top-name">
              {user.name}
              <small>{userTitlePrefixLabel(resolveChatTitlePrefix(user))}</small>
            </span>
            <CaretRight className="fo-caret" />
          </button>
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
      <ProfilePhotoSheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        onSignOut={() => {
          logout();
          router.replace('/login');
        }}
      />
    </div>
  );
}
