'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/lib/auth-context';
import {
  filterNavByPermission,
  getFirstAllowedPath,
  getTechnicianRoutePermission,
  hasAnyTechnicianPermission,
  hasPermission,
  TECHNICIAN_NAV,
} from '@/lib/permission-routes';
import { useTranslatedNav } from '@/lib/use-translated-nav';
import { DuoChat, DuoRack, DuoRooms, DuoWrench } from '@/components/nav/duotone-icons';
import { TabShell } from '@/components/nav/TabShell';

const TAB_ICONS: Record<string, typeof DuoWrench> = {
  '/t/maintenance': DuoWrench,
  '/t/rooms': DuoRooms,
  '/t/rack': DuoRack,
  '/t/chat': DuoChat,
};

export default function TechnicianLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { user, loading } = useAuth();
  const router = useRouter();
  const t = useTranslations('common');
  const translatedTabs = useTranslatedNav(filterNavByPermission(user, TECHNICIAN_NAV));

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'TECHNICIAN' && user.role !== 'ADMIN') {
      router.replace('/');
      return;
    }
    if (user.role === 'TECHNICIAN' && !hasAnyTechnicianPermission(user)) {
      router.replace('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (loading || !user || user.role === 'ADMIN') return;
    const required = getTechnicianRoutePermission(path);
    if (required && !hasPermission(user, required)) {
      const fallback = getFirstAllowedPath(user, TECHNICIAN_NAV) ?? '/login';
      if (fallback !== path) router.replace(fallback);
    }
  }, [loading, user, path, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#121a26] p-4">
        <p className="text-sm text-sidebar-muted">{t('loading')}</p>
      </div>
    );
  }

  const tabs = translatedTabs.map((tab) => ({ ...tab, icon: TAB_ICONS[tab.href] ?? DuoWrench }));

  return (
    <TabShell tabs={tabs} path={path} rootHref="/t" user={user}>
      {children}
    </TabShell>
  );
}
