'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { useTranslations } from 'next-intl';
import '@/components/nav/category-nav.css';
import { useAuth } from '@/lib/auth-context';
import { useIsPhone } from '@/lib/hooks/useIsPhone';
import { matchNavHref } from '@/lib/nav-areas';
import { CategorySidebar, type CategorySidebarArea } from '@/components/nav/CategorySidebar';
import { DuoBuildings, DuoChart, DuoGuests, DuoKey, DuoPlugs, DuoSetup } from '@/components/nav/duotone-icons';
import { NotificationsRuntime } from '@/components/notifications/NotificationsRuntime';
import { PageBarProvider } from '@/components/nav/page-bar-context';
import { PhoneShell } from '@/components/nav/PhoneShell';
import { UserRow } from '@/components/nav/UserRow';
import {
  IconArrivalCheck,
  IconBuilding,
  IconCalendar,
  IconClipboard,
  IconDash,
  IconGuide,
  IconKey,
  IconMonitor,
  IconEventRadar,
  IconPackage,
  IconPerformance,
  IconPrinter,
  IconPuzzle,
  IconReservations,
  IconReviewAnalyzer,
  IconTicket,
  type NavIcon,
} from '@/components/nav/nav-icons';
import { ProfilePhotoSheet } from '@/components/profile/ProfilePhotoSheet';

/** Icon of each page, for the top bar. */
const ADMIN_NAV_ICONS: Record<string, NavIcon> = {
  '/a': IconDash,
  '/a/roles': IconBuilding,
  '/a/floor-plans': IconBuilding,
  '/a/guides': IconGuide,
  '/a/guide-access': IconGuide,
  '/a/schichtuebergabe': IconClipboard,
  '/a/leihartikel': IconPackage,
  '/a/drucker': IconPrinter,
  '/a/zimmerzuteilung': IconReservations,
  '/a/reservations-stats': IconReservations,
  '/a/arrival-check': IconArrivalCheck,
  '/a/activity-log': IconClipboard,
  '/a/integrations': IconPuzzle,
  '/a/emma': IconMonitor,
  '/a/puzzle': IconPuzzle,
  '/a/bernticket': IconTicket,
  '/a/ai': IconPerformance,
  '/a/booking-antworten': IconReviewAnalyzer,
  '/a/monitor-map': IconMonitor,
  '/a/event-radar': IconEventRadar,
  '/a/data-keys': IconKey,
};

const AREA_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  people: DuoGuests,
  property: DuoBuildings,
  analytics: DuoChart,
  integrations: DuoPlugs,
  'data-keys': DuoKey,
};

type AdminNavDef = {
  id: string;
  /** Shown as it is when `admin.nav` has no text for the entry. */
  label: string;
  items: Array<{ href: string; label: string }>;
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const phone = useIsPhone();
  const t = useTranslations('common');
  const tAdmin = useTranslations('admin');
  const tNav = useTranslations('admin.nav');
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
    else if (user.role !== 'ADMIN') router.replace('/');
  }, [user, loading, router]);

  const areas: CategorySidebarArea[] = useMemo(() => {
    const defs: AdminNavDef[] = [
      {
        id: 'people',
        label: 'People',
        items: [
          { href: '/a', label: tAdmin('users') },
          { href: '/a/roles', label: tAdmin('roles') },
        ],
      },
      {
        id: 'property',
        label: 'Property',
        items: [
          { href: '/a/floor-plans', label: 'Floor plans' },
          { href: '/a/guides', label: 'Guides' },
          { href: '/a/guide-access', label: 'Anleitungen: Zugriff' },
          { href: '/a/schichtuebergabe', label: 'To-Do-Vorlagen' },
          { href: '/a/leihartikel', label: 'Leihartikel' },
          { href: '/a/drucker', label: 'Drucker' },
          { href: '/a/zimmerzuteilung', label: 'Zimmer-Zuteilung' },
        ],
      },
      {
        id: 'analytics',
        label: tAdmin('analytics'),
        items: [
          { href: '/a/reservations-stats', label: tAdmin('reservationStats') },
          { href: '/a/arrival-check', label: 'Anreise-Check Vorschau' },
          { href: '/a/activity-log', label: 'Aktivitätsprotokoll' },
        ],
      },
      {
        id: 'integrations',
        label: tAdmin('integrations'),
        items: [
          { href: '/a/integrations', label: tAdmin('integrations') },
          { href: '/a/emma', label: 'EMMA' },
          { href: '/a/puzzle', label: 'Puzzle' },
          { href: '/a/bernticket', label: 'BernTicket' },
          { href: '/a/ai', label: 'KI' },
          { href: '/a/booking-antworten', label: 'Booking-Antworten' },
          { href: '/a/monitor-map', label: 'Monitor Map' },
          { href: '/a/event-radar', label: 'Event-Radar' },
        ],
      },
      {
        id: 'data-keys',
        label: 'Daten-Keys',
        items: [{ href: '/a/data-keys', label: 'API-Schlüssel' }],
      },
    ];

    // Names in the reader's language: by area id, and by the last part of the address of a page.
    const text = (key: string, label: string) => (tNav.has(key) ? tNav(key) : label);
    return defs.map((def) => ({
      ...def,
      label: text(def.id === 'data-keys' ? 'data-area' : def.id, def.label),
      items: def.items.map((item) => ({ ...item, label: text(item.href.replace('/a/', ''), item.label) })),
      icon: AREA_ICONS[def.id] ?? DuoSetup,
    }));
  }, [tAdmin, tNav]);

  const pageBar = useMemo(() => {
    const href = matchNavHref(pathname, areas.flatMap((area) => area.items.map((item) => item.href)), '/a');
    return { icon: ADMIN_NAV_ICONS[href ?? '/a'] ?? IconDash };
  }, [pathname, areas]);

  if (loading || !user) {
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
  const profile = <ProfilePhotoSheet open={profileOpen} onClose={() => setProfileOpen(false)} />;

  if (phone) {
    return (
      <>
        <NotificationsRuntime />
        <PhoneShell
          areas={areas}
          path={pathname}
          rootHref="/a"
          user={(closeMenu) => (
            <UserRow
              user={user}
              onOpenProfile={() => {
                closeMenu();
                setProfileOpen(true);
              }}
              onSignOut={signOut}
            />
          )}
        >
          {children}
        </PhoneShell>
        {profile}
      </>
    );
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-[#121a26]">
      <NotificationsRuntime />
      <CategorySidebar
        areas={areas}
        path={pathname}
        rootHref="/a"
        storageKey="admin"
        user={<UserRow user={user} onOpenProfile={() => setProfileOpen(true)} onSignOut={signOut} />}
      />
      <main className="sidebar-scroll flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#121a26]">
        <PageBarProvider value={pageBar}>{children}</PageBarProvider>
      </main>
      {profile}
    </div>
  );
}
