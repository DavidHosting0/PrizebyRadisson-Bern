'use client';

import Link from 'next/link';
import type { ComponentType } from 'react';
import { useTranslations } from 'next-intl';
import { Count, type NavBadge } from '@/components/nav/CategorySidebar';

export type PhoneTab = { href: string; label: string; icon: ComponentType<{ className?: string }>; badge?: NavBadge | null };

/** Bar at the bottom of the phone views with the most used pages. Styles in phone-shell.css. */
export function PhoneTabs({ tabs, activeHref }: { tabs: PhoneTab[]; activeHref: string | null }) {
  const t = useTranslations('nav.phone');
  return (
    <nav className="fo-tabs" aria-label={t('main')} data-mobile-bottom-nav>
      {tabs.map(({ href, label, icon: Icon, badge }) => (
        <Link key={href} href={href} aria-current={href === activeHref ? 'page' : undefined}>
          <i>
            <Icon className="h-[22px] w-[22px]" />
            {badge && badge.tone !== 'info' && <Count badge={badge} />}
          </i>
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
