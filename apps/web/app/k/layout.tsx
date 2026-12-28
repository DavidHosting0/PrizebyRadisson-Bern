'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/lib/auth-context';
import {
  filterNavByPermission,
  getFirstAllowedPath,
  getKitchenRoutePermission,
  hasAnyKitchenPermission,
  hasPermission,
  KITCHEN_NAV,
} from '@/lib/permission-routes';
import { useTranslatedNav } from '@/lib/use-translated-nav';
import { DuoChart, DuoChat, DuoCoffee } from '@/components/nav/duotone-icons';
import { TabShell } from '@/components/nav/TabShell';

const TAB_ICONS: Record<string, typeof DuoCoffee> = {
  '/k/breakfast': DuoCoffee,
  '/k/forecast': DuoChart,
  '/k/chat': DuoChat,
};

export default function KitchenLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { user, loading } = useAuth();
  const router = useRouter();
  const t = useTranslations('common');
  const translatedTabs = useTranslatedNav(filterNavByPermission(user, KITCHEN_NAV));

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'KITCHEN' && user.role !== 'ADMIN') {
      router.replace('/');
      return;
    }
    if (user.role === 'KITCHEN' && !hasAnyKitchenPermission(user)) {
      router.replace('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (loading || !user || user.role === 'ADMIN') return;
    if (path === '/k' || path === '/k/') {
      const first = getFirstAllowedPath(user, KITCHEN_NAV) ?? '/k/breakfast';
      router.replace(first);
      return;
    }
    const required = getKitchenRoutePermission(path);
    if (required && !hasPermission(user, required)) {
      const fallback = getFirstAllowedPath(user, KITCHEN_NAV) ?? '/login';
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

  const tabs = translatedTabs.map((tab) => ({ ...tab, icon: TAB_ICONS[tab.href] ?? DuoCoffee }));

  return (
    // The breakfast board scrolls inside its own panes, so the numpad never leaves the screen.
    <TabShell tabs={tabs} path={path} rootHref="/k" user={user} full={path === '/k/breakfast'}>
      {children}
    </TabShell>
  );
}
