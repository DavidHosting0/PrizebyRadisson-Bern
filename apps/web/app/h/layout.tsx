'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/lib/auth-context';
import {
  filterNavByPermission,
  getFirstAllowedPath,
  getHousekeeperRoutePermission,
  hasAnyHousekeeperPermission,
  hasPermission,
  HOUSEKEEPER_NAV,
} from '@/lib/permission-routes';
import { useServiceRequestsRealtime } from '@/lib/hooks/useServiceRequestsRealtime';
import { useTranslatedNav } from '@/lib/use-translated-nav';
import { DuoChat, DuoRooms, DuoService } from '@/components/nav/duotone-icons';
import { TabShell } from '@/components/nav/TabShell';

const TAB_ICONS: Record<string, typeof DuoRooms> = {
  '/h': DuoRooms,
  '/h/requests': DuoService,
  '/h/chat': DuoChat,
};

export default function HousekeeperLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { user, loading } = useAuth();
  const router = useRouter();
  const tCommon = useTranslations('common');
  const translatedTabs = useTranslatedNav(filterNavByPermission(user, HOUSEKEEPER_NAV));
  useServiceRequestsRealtime();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'HOUSEKEEPER' && user.role !== 'ADMIN') {
      router.replace('/');
      return;
    }
    if (user.role === 'HOUSEKEEPER' && !hasAnyHousekeeperPermission(user)) {
      router.replace('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (loading || !user || user.role === 'ADMIN') return;
    const required = getHousekeeperRoutePermission(path);
    if (required && !hasPermission(user, required)) {
      const fallback = getFirstAllowedPath(user, HOUSEKEEPER_NAV) ?? '/login';
      if (fallback !== path) router.replace(fallback);
    }
  }, [loading, user, path, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#121a26] p-4">
        <p className="text-sm text-sidebar-muted">{tCommon('loading')}</p>
      </div>
    );
  }

  const tabs = translatedTabs.map((tab) => ({ ...tab, icon: TAB_ICONS[tab.href] ?? DuoRooms }));

  return (
    <TabShell tabs={tabs} path={path} rootHref="/h" user={user}>
      {children}
    </TabShell>
  );
}
