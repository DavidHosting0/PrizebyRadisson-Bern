'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import '@/components/nav/category-nav.css';
import { useAuth } from '@/lib/auth-context';
import {
  filterNavByPermission,
  getFirstAllowedPath,
  getSupervisorRoutePermission,
  hasAnySupervisorPermission,
  hasPermission,
  SUPERVISOR_NAV,
} from '@/lib/permission-routes';
import { findNavArea } from '@/lib/nav-areas';
import { toDesktopPath, toPhonePath } from '@/lib/phone-mode';
import { SUPERVISOR_AREAS } from '@/lib/supervisor-areas';
import { BrandLogo } from '@/components/BrandLogo';
import { Button } from '@/components/ui/Button';
import { SupervisorSidebar } from '@/components/nav/SupervisorSidebar';
import { APP_TOP_BAR_CLASS } from '@/components/nav/app-top-bar';
import { supervisorAreaIcon } from '@/components/nav/duotone-icons';
import { PageBarProvider } from '@/components/nav/page-bar-context';
import { SupervisorMobileModeProvider, useSupervisorMobileMode } from '@/lib/supervisor-mobile-context';
import { SupervisorMobileShell } from '@/components/supervisor/SupervisorMobileShell';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { NotificationsRuntime } from '@/components/notifications/NotificationsRuntime';
import { PushPermissionBanner } from '@/components/notifications/PushPermissionBanner';
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher';
import { CommandPaletteTrigger } from '@/components/command/CommandPaletteTrigger';
import { ProfilePhotoSheet } from '@/components/profile/ProfilePhotoSheet';
import { useRoomsRealtime } from '@/lib/hooks/useRoomsRealtime';
import { useServiceRequestsRealtime } from '@/lib/hooks/useServiceRequestsRealtime';
import { useNavCounts } from '@/lib/hooks/useNavCounts';

const baseNav = SUPERVISOR_NAV;

/** Icon of the category a page belongs to, for the top bar. */
function iconForPath(path: string) {
  return supervisorAreaIcon(findNavArea(path, SUPERVISOR_AREAS, '/s')?.id ?? 'start');
}

export default function SupervisorLayout({ children }: { children: React.ReactNode }) {
  return (
    <SupervisorMobileModeProvider>
      <SupervisorLayoutInner>{children}</SupervisorLayoutInner>
    </SupervisorMobileModeProvider>
  );
}

function SupervisorLayoutInner({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const t = useTranslations('common');
  const nav = filterNavByPermission(user, baseNav);
  const { mobileUi, hydrated, enterMobile } = useSupervisorMobileMode();
  const { data: navCounts } = useNavCounts(!!user && hydrated);
  const [profileOpen, setProfileOpen] = useState(false);
  const pageBar = useMemo(() => ({ icon: iconForPath(path), onEnterMobile: enterMobile }), [path, enterMobile]);
  useRoomsRealtime();
  useServiceRequestsRealtime();

  // A few pages have an own phone version; all others are the same in both views.
  const viewPath = mobileUi ? toPhonePath(path) : toDesktopPath(path);
  const redirecting = hydrated && viewPath !== path;
  useEffect(() => {
    if (redirecting && user) router.replace(viewPath + window.location.search);
  }, [redirecting, viewPath, router, user]);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
    else if (user.role !== 'SUPERVISOR' && user.role !== 'ADMIN') router.replace('/');
    else if (user.role === 'SUPERVISOR' && !hasAnySupervisorPermission(user)) router.replace('/login');
  }, [user, loading, router]);

  useEffect(() => {
    if (loading || !user || user.role === 'ADMIN') return;
    const required = getSupervisorRoutePermission(path);
    if (required && !hasPermission(user, required)) {
      const fallback = getFirstAllowedPath(user, baseNav) ?? '/login';
      if (fallback !== path) router.replace(fallback);
    }
  }, [loading, user, path, router]);

  if (loading || !user || !hydrated || redirecting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#121a26] p-4">
        <p className="text-sm text-sidebar-muted">{t('loading')}</p>
      </div>
    );
  }

  const signOut = () => {
    logout();
    router.replace('/login');
  };

  if (mobileUi) {
    return (
      <>
        <NotificationsRuntime />
        <SupervisorMobileShell
          nav={nav}
          counts={navCounts}
          user={user}
          banners={<PushPermissionBanner />}
          onOpenProfile={() => setProfileOpen(true)}
          onSignOut={signOut}
        >
          {children}
        </SupervisorMobileShell>
        <ProfilePhotoSheet open={profileOpen} onClose={() => setProfileOpen(false)} />
      </>
    );
  }

  const isChat = path === '/s/chat';

  return (
    <div
      className={clsx(
        'flex flex-col bg-[#121a26] md:h-dvh md:flex-row md:overflow-hidden',
        isChat ? 'h-dvh overflow-hidden' : 'min-h-screen',
      )}
    >
      <NotificationsRuntime />
      <SupervisorSidebar
        nav={nav}
        path={path}
        counts={navCounts}
        canReadReservations={hasPermission(user, 'RESERVATIONS_READ')}
        user={user}
        onOpenProfile={() => setProfileOpen(true)}
        onSignOut={signOut}
      />

      <div
        className={clsx(
          'flex min-h-0 min-w-0 flex-1 flex-col md:h-dvh',
          isChat ? 'h-full overflow-hidden' : 'md:overflow-hidden',
        )}
      >
        <header
          className={clsx(
            'flex items-center justify-between gap-3 px-5 py-3 md:hidden',
            APP_TOP_BAR_CLASS,
          )}
        >
          <BrandLogo compact className="brightness-0 invert" />
          <div className="flex items-center gap-2">
            <CommandPaletteTrigger onDark className="min-h-[36px] gap-2 px-2 text-xs" />
            <LanguageSwitcher compact onDark />
            <NotificationBell variant="onDark" />
            <Button type="button" variant="ghostOnDark" className="min-h-[36px] px-3 text-xs" onClick={enterMobile}>
              {t('mobileView')}
            </Button>
          </div>
        </header>
        <PushPermissionBanner />
        <main
          className={clsx(
            'sidebar-scroll flex min-h-0 min-w-0 flex-1 flex-col bg-[#121a26]',
            isChat ? 'h-full overflow-hidden' : 'overflow-y-auto md:overflow-hidden',
          )}
        >
          <PageBarProvider value={pageBar}>{children}</PageBarProvider>
        </main>
      </div>
      <ProfilePhotoSheet open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
}
