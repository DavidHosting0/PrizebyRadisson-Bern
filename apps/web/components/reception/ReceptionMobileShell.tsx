'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { NavCountsDto } from '@housekeeping/shared';
import type { Me } from '@/lib/api';
import { filterNavByPermission, hasPermission, RECEPTION_MOBILE_NAV, type NavItem } from '@/lib/permission-routes';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';
import { DuoChat, DuoLost, DuoRooms, DuoService, IconPlus } from '@/components/nav/duotone-icons';
import { PhoneShell } from '@/components/nav/PhoneShell';
import { useReceptionMenu } from '@/components/nav/ReceptionSidebar';
import { UserRow } from '@/components/nav/UserRow';

const TAB_ICONS: Record<string, typeof DuoService> = {
  '/r/m/requests': DuoService,
  '/r/m/rooms': DuoRooms,
  '/r/m/chat': DuoChat,
  '/r/m/lost': DuoLost,
};

/** Pages without the round "new request" button: it would cover their own controls. */
const NO_NEW_REQUEST = /\/(chat|lost|monitor-map|schichtuebergabe)$/;

/** Phone view of the front office. */
export function ReceptionMobileShell({
  nav,
  counts,
  user,
  banners,
  onNewRequest,
  onOpenProfile,
  onSignOut,
  children,
}: {
  /** Reception pages the user may open (already permission-filtered). */
  nav: NavItem[];
  counts: NavCountsDto | undefined;
  user: Me;
  banners?: ReactNode;
  /** Missing when the user may not create requests. */
  onNewRequest?: () => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const path = usePathname();
  const { exitMobile } = useReceptionMobileMode();
  const tNav = useTranslations('nav');
  const tCommon = useTranslations('common');
  const { areas, card } = useReceptionMenu({
    nav,
    counts,
    canReadReservations: hasPermission(user, 'RESERVATIONS_READ'),
    canReadShift: hasPermission(user, 'SHIFT_HANDOVER_READ'),
  });
  const tabs = filterNavByPermission(user, RECEPTION_MOBILE_NAV).map((item) => ({
    href: item.href,
    label: tNav(item.labelKey),
    icon: TAB_ICONS[item.href] ?? DuoService,
  }));

  return (
    <PhoneShell
      areas={areas}
      tabs={tabs}
      path={path}
      rootHref="/r"
      card={card}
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
      action={
        onNewRequest && !NO_NEW_REQUEST.test(path) ? (
          <button type="button" className="fo-plus" onClick={onNewRequest} title={tCommon('newRequest')} aria-label={tCommon('newRequest')}>
            <IconPlus className="h-[21px] w-[21px]" />
          </button>
        ) : undefined
      }
      onExitPhone={exitMobile}
    >
      {children}
    </PhoneShell>
  );
}
