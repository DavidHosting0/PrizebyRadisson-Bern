'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { useAuth, usePermission } from '@/lib/auth-context';
import {
  canAccessFrontOffice,
  filterNavByPermission,
  getFirstAllowedPath,
  getReceptionRoutePermission,
  hasAnyReceptionPermission,
  hasPermission,
  RECEPTION_MOBILE_NAV,
  RECEPTION_NAV,
} from '@/lib/permission-routes';
import { RECEPTION_NAV_GROUPS } from '@/lib/nav-groups';
import { useSidebarGroups } from '@/lib/use-sidebar-groups';
import { BrandLogo } from '@/components/BrandLogo';
import { Button } from '@/components/ui/Button';
import { AppSidebar } from '@/components/nav/AppSidebar';
import { APP_TOP_BAR_CLASS } from '@/components/nav/app-top-bar';
import { IconPhone, RECEPTION_NAV_ICONS } from '@/components/nav/nav-icons';
import { ReceptionUiProvider, useReceptionUi } from '@/app/r/reception-context';
import { NewRequestModal } from '@/components/reception/NewRequestModal';
import { ReceptionRoomDetailPanel } from '@/components/reception/ReceptionRoomDetailPanel';
import { ReceptionMobileShell } from '@/components/reception/ReceptionMobileShell';
import { useReceptionRealtime } from '@/lib/hooks/useReceptionRealtime';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { NotificationsRuntime } from '@/components/notifications/NotificationsRuntime';
import { PushPermissionBanner } from '@/components/notifications/PushPermissionBanner';
import { EmmaSyncAlertBanner } from '@/components/emma/EmmaSyncAlertBanner';
import { useEmmaIntegrationStatus } from '@/lib/hooks/useEmmaIntegrationStatus';
import { formatUserWithTitlePrefix } from '@/lib/userTitlePrefix';
import { ReceptionMobileModeProvider, useReceptionMobileMode } from '@/lib/reception-mobile-context';
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher';
import { subscribeCommandBus } from '@/lib/command-bus';
import { CommandPaletteTrigger } from '@/components/command/CommandPaletteTrigger';
import { ProfilePhotoSheet } from '@/components/profile/ProfilePhotoSheet';
import { SidebarSettingsButton } from '@/components/nav/SidebarSettingsButton';
import { InstallAppBanner } from '@/components/InstallAppBanner';

/** Mobile reception routes live under `/r/m/` — not `/r/monitor-map` etc. */
function isReceptionMobilePath(path: string) {
  return path === '/r/m' || path.startsWith('/r/m/');
}

function ReceptionShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { user, loading, logout } = useAuth();
  const canCreateRequest = usePermission('SERVICE_REQUEST_CREATE');
  const t = useTranslations('common');
  const allowedNav = filterNavByPermission(user, RECEPTION_NAV);
  const { backupModeActive } = useEmmaIntegrationStatus(!!user);
  const backupHref = '/r/front-office/backup';
  const showBackup = canAccessFrontOffice(user, backupModeActive);
  let visibleNav = allowedNav.filter(
    (item) =>
      (item.href !== backupHref || showBackup) &&
      (item.href !== '/r/review-analyzer/settings' || user?.role === 'ADMIN'),
  );
  if (showBackup && !visibleNav.some((item) => item.href === backupHref)) {
    const backupItem = RECEPTION_NAV.find((item) => item.href === backupHref);
    if (backupItem) visibleNav = [...visibleNav, backupItem];
  }
  const sidebarGroups = useSidebarGroups(RECEPTION_NAV_GROUPS, visibleNav, RECEPTION_NAV_ICONS);
  const router = useRouter();
  const { newRequestOpen, openNewRequest, closeNewRequest, roomPanelId, openRoom } = useReceptionUi();
  const { mobileUi, hydrated, enterMobile } = useReceptionMobileMode();
  const [profileOpen, setProfileOpen] = useState(false);
  useReceptionRealtime();

  useEffect(() => {
    return subscribeCommandBus((e) => {
      if (e.type === 'reception:openNewRequest') openNewRequest();
      if (e.type === 'reception:openRoom') openRoom(e.roomId);
    });
  }, [openNewRequest, openRoom]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'RECEPTION' && user.role !== 'ADMIN') {
      router.replace('/');
      return;
    }
    if (user.role === 'RECEPTION' && !hasAnyReceptionPermission(user)) {
      router.replace('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (loading || !user) return;
    if (path.startsWith('/r/review-analyzer/settings') && user.role !== 'ADMIN') {
      router.replace('/r/review-analyzer');
    }
  }, [loading, user, path, router]);

  useEffect(() => {
    if (loading || !user || user.role === 'ADMIN') return;
    if (path.startsWith('/r/front-office/')) {
      if (!canAccessFrontOffice(user, backupModeActive)) {
        const fallback =
          getFirstAllowedPath(user, RECEPTION_NAV) ?? getFirstAllowedPath(user, RECEPTION_MOBILE_NAV) ?? '/r';
        if (fallback !== path) router.replace(fallback);
      }
      return;
    }
    const required = getReceptionRoutePermission(path);
    if (required && !hasPermission(user, required)) {
      const fallback =
        getFirstAllowedPath(user, RECEPTION_NAV) ?? getFirstAllowedPath(user, RECEPTION_MOBILE_NAV) ?? '/login';
      if (fallback !== path) router.replace(fallback);
    }
  }, [loading, user, path, router, backupModeActive]);

  useEffect(() => {
    if (!hydrated || !user) return;
    if (mobileUi && path.startsWith('/r') && !isReceptionMobilePath(path)) {
      router.replace(getFirstAllowedPath(user, RECEPTION_MOBILE_NAV) ?? '/r');
    }
  }, [hydrated, mobileUi, path, router, user]);

  useEffect(() => {
    if (!hydrated || !user) return;
    if (!mobileUi && isReceptionMobilePath(path)) {
      if (path.startsWith('/r/m/chat')) router.replace('/r/chat');
      else if (path.startsWith('/r/m/requests')) router.replace('/r/requests');
      else if (path.startsWith('/r/m/rooms')) router.replace('/r/rooms');
      else if (path.startsWith('/r/m/lost')) router.replace('/r/lost');
      else router.replace('/r');
    }
  }, [hydrated, mobileUi, path, router, user]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#121a26] p-4">
        <p className="text-sm text-sidebar-muted">{t('loading')}</p>
      </div>
    );
  }

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#121a26] p-4">
        <p className="text-sm text-sidebar-muted">{t('loading')}</p>
      </div>
    );
  }

  const redirectingMobile = mobileUi && path.startsWith('/r') && !isReceptionMobilePath(path);
  const redirectingDesktop = !mobileUi && isReceptionMobilePath(path);
  if (redirectingMobile || redirectingDesktop) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#121a26] p-4">
        <p className="text-sm text-sidebar-muted">{t('loading')}</p>
      </div>
    );
  }

  if (mobileUi) {
    return (
      <>
        <NotificationsRuntime />
        <PushPermissionBanner />
        <EmmaSyncAlertBanner />
        <ReceptionMobileShell userName={user.name} titlePrefix={user.titlePrefix}>
          {children}
        </ReceptionMobileShell>
        <NewRequestModal open={newRequestOpen} onClose={closeNewRequest} />
        <ReceptionRoomDetailPanel roomId={roomPanelId} open={!!roomPanelId} onClose={() => openRoom(null)} />
        <InstallAppBanner />
      </>
    );
  }

  const isChat = path === '/r/chat';

  return (
    <div
      className={clsx(
        'flex flex-col bg-sidebar md:h-dvh md:flex-row md:overflow-hidden',
        isChat ? 'h-dvh overflow-hidden' : 'min-h-screen',
      )}
    >
      <AppSidebar
        groups={sidebarGroups}
        path={path}
        className="md:sticky md:top-0 md:h-dvh md:self-start"
        header={<BrandLogo className="brightness-0 invert" />}
        footer={
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <SidebarSettingsButton onClick={() => setProfileOpen(true)} />
              <NotificationBell variant="onDark" />
            </div>
            <div>
              <p className="truncate text-sm font-medium text-white">
                {formatUserWithTitlePrefix(user.name, user.titlePrefix)}
              </p>
              <p className="truncate text-xs text-sidebar-muted">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                router.replace('/login');
              }}
              className="text-xs font-medium text-sidebar-muted transition-colors hover:text-white"
            >
              {t('signOut')}
            </button>
          </div>
        }
      />

      <div
        className={clsx(
          'flex min-h-0 min-w-0 flex-1 flex-col md:h-dvh',
          isChat ? 'h-full overflow-hidden' : 'md:overflow-hidden',
        )}
      >
        <header
          className={clsx(
            'flex items-center justify-between gap-3 px-4 py-3 md:hidden',
            APP_TOP_BAR_CLASS,
          )}
        >
          <BrandLogo compact className="shrink-0 brightness-0 invert" />
          {/* Phones (< sm): icon-only buttons (`!px-2` beats Button's base `px-4`) and
              "+ New request" lives in the floating "+" button below, so the bar never
              gets wider than the screen (fits in one row down to 320 px). */}
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
            <CommandPaletteTrigger onDark className="min-h-[36px] gap-2 px-2 text-xs max-sm:!px-2" />
            <LanguageSwitcher compact onDark />
            <NotificationBell variant="onDark" />
            <Button
              type="button"
              variant="ghostOnDark"
              className="min-h-[36px] whitespace-nowrap px-3 text-xs max-sm:!px-2"
              onClick={enterMobile}
              title={t('mobileView')}
            >
              <IconPhone className="h-4 w-4 sm:hidden" />
              <span className="sr-only sm:not-sr-only">{t('mobileView')}</span>
            </Button>
            {canCreateRequest && (
              <Button
                type="button"
                variant="action"
                className="hidden min-h-[36px] whitespace-nowrap px-3 text-xs sm:inline-flex"
                onClick={openNewRequest}
              >
                {t('newRequest')}
              </Button>
            )}
          </div>
        </header>

        <NotificationsRuntime />
        <PushPermissionBanner />
        <EmmaSyncAlertBanner />

        <main
          className={clsx(
            'sidebar-scroll flex min-h-0 min-w-0 flex-1 flex-col bg-[#121a26]',
            isChat
              ? 'h-full overflow-hidden'
              : 'overflow-y-auto pb-20 md:overflow-hidden md:pb-0',
          )}
        >
          {children}
          {canCreateRequest && !isChat && (
            <div className="fixed bottom-4 right-4 z-20 sm:hidden">
              <Button type="button" variant="action" className="min-h-[52px] rounded-full px-5 shadow-lift" onClick={openNewRequest}>
                +
              </Button>
            </div>
          )}
        </main>
      </div>

      <NewRequestModal open={newRequestOpen} onClose={closeNewRequest} />
      <ReceptionRoomDetailPanel roomId={roomPanelId} open={!!roomPanelId} onClose={() => openRoom(null)} />
      <ProfilePhotoSheet open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
}

export default function ReceptionLayout({ children }: { children: React.ReactNode }) {
  return (
    <ReceptionMobileModeProvider>
      <ReceptionUiProvider>
        <ReceptionShell>{children}</ReceptionShell>
      </ReceptionUiProvider>
    </ReceptionMobileModeProvider>
  );
}
