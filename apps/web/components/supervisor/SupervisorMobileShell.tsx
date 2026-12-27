'use client';

import { useMemo, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { NavCountsDto } from '@housekeeping/shared';
import type { Me } from '@/lib/api';
import { hasPermission, type NavItem } from '@/lib/permission-routes';
import type { SupervisorAreaId } from '@/lib/supervisor-areas';
import { useSupervisorMobileMode } from '@/lib/supervisor-mobile-context';
import { DuoChat, DuoRack, DuoRooms, DuoTasks, SUPERVISOR_PHONE_ICONS } from '@/components/nav/duotone-icons';
import { PhoneShell } from '@/components/nav/PhoneShell';
import { UserRow } from '@/components/nav/ReceptionSidebar';
import { PhoneHouseToday, useSupervisorAreas } from '@/components/nav/SupervisorSidebar';

/** Areas that begin a new group in the menu. */
const GROUP_STARTS: ReadonlySet<string> = new Set<SupervisorAreaId>(['board', 'team']);

/** Phone view of the housekeeping supervisor. */
export function SupervisorMobileShell({
  nav,
  counts,
  user,
  banners,
  onOpenProfile,
  onSignOut,
  children,
}: {
  /** Supervisor pages the user may open (already permission-filtered). */
  nav: NavItem[];
  counts: NavCountsDto | undefined;
  user: Me;
  banners?: ReactNode;
  onOpenProfile: () => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const path = usePathname();
  const { exitMobile } = useSupervisorMobileMode();
  const tNav = useTranslations('nav');
  const tHousekeeper = useTranslations('housekeeper');
  const canReadRooms = hasPermission(user, 'ROOMS_READ');
  const desktopAreas = useSupervisorAreas({
    nav,
    counts,
    canReadReservations: hasPermission(user, 'RESERVATIONS_READ'),
  });

  // Two pages exist only in the phone view: the own rooms and the rack.
  const areas = useMemo(
    () =>
      desktopAreas.map((area) => {
        const own =
          area.id === 'cleaning'
            ? [{ href: '/s/m', label: tHousekeeper('myRooms'), badge: null }]
            : area.id === 'rooms' && canReadRooms
              ? [{ href: '/s/m/rack', label: tNav('rack'), badge: null }]
              : [];
        return {
          ...area,
          icon: SUPERVISOR_PHONE_ICONS[area.id as SupervisorAreaId],
          items: [...own, ...area.items],
          startsGroup: GROUP_STARTS.has(area.id),
        };
      }),
    [desktopAreas, canReadRooms, tNav, tHousekeeper],
  );

  const tabs = [
    { href: '/s/m', label: tNav('rooms'), icon: DuoRooms },
    { href: '/s/m/tasks', label: tNav('phone.tasks'), icon: DuoTasks },
    ...(canReadRooms ? [{ href: '/s/m/rack', label: tNav('rack'), icon: DuoRack }] : []),
    { href: '/s/m/chat', label: tNav('chat'), icon: DuoChat },
  ];

  return (
    <PhoneShell
      areas={areas}
      tabs={tabs}
      path={path}
      rootHref="/s"
      card={
        <PhoneHouseToday
          rooms={counts?.rooms}
          boardHref={nav.some((item) => item.href === '/s/board') ? '/s/board' : undefined}
        />
      }
      user={(closeMenu) => (
        <UserRow
          user={user}
          onOpenProfile={() => {
            closeMenu();
            onOpenProfile();
          }}
          onSignOut={onSignOut}
        />
      )}
      banners={banners}
      onExitPhone={exitMobile}
    >
      {children}
    </PhoneShell>
  );
}
