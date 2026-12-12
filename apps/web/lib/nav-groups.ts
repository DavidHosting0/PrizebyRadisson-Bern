import type { ComponentType } from 'react';
import type { NavItem } from '@/lib/permission-routes';

/** Grouped sidebar used by the admin layout (/a). Reception and supervisor use AreaSidebar. */

export type SidebarNavItem = NavItem & {
  label?: string;
  icon: ComponentType<{ className?: string }>;
};

export type SidebarNavGroup = {
  id: string;
  labelKey: string;
  label?: string;
  items: SidebarNavItem[];
};
