'use client';

import { useEffect, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { emitCommandBus } from '@/lib/command-bus';
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { PhonePageBar } from '@/components/nav/PhonePageBar';
import { ThemeToggle } from '@/components/nav/ThemeToggle';
import { DuoPhone, DuoSearch } from '@/components/nav/duotone-icons';
import type { PageBarSettings } from '@/components/nav/page-bar-context';

/** Longer titles, and titles with a status, truncate before the row wraps. */
const LONG_TITLE = 20;

function SearchButton() {
  const t = useTranslations('commandPalette');
  const tCommon = useTranslations('common');
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), []);
  return (
    <button
      type="button"
      className="fo-search"
      onClick={() => emitCommandBus({ type: 'palette:open' })}
      aria-label={t('title')}
      title={t('title')}
    >
      <DuoSearch className="h-5 w-5 shrink-0" />
      <span>{t('placeholder')}</span>
      <kbd>{mac ? '⌘K' : tCommon('searchShortcut')}</kbd>
    </button>
  );
}

/**
 * Top bar of the front office, supervisor and admin pages: icon, title, tools and the page's own
 * buttons on the page background, without an edge towards the sidebar. Styles in category-nav.css.
 * In the phone view the title goes into the header of PhoneShell instead.
 */
export function PageBar({
  settings,
  title,
  status,
  description,
  actions,
  toolbar,
  className,
}: {
  settings: PageBarSettings;
  title: string;
  status?: ReactNode;
  description?: string;
  actions?: ReactNode;
  toolbar?: ReactNode;
  className?: string;
}) {
  const t = useTranslations('common');
  if ('phoneTitle' in settings) {
    return (
      <PhonePageBar slot={settings.phoneTitle} title={title} status={status} description={description} actions={actions} toolbar={toolbar} />
    );
  }
  const Icon = settings.icon;
  return (
    <div className={clsx('fo-bar', className)}>
      <div className="fo-bar-row">
        <div className={clsx('fo-bar-title', (status || title.length > LONG_TITLE) && 'is-long')}>
          <span className="fo-tile is-here">
            <Icon className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2.5">
              <h1 title={title}>{title}</h1>
              {status}
            </div>
            {description ? <p title={description}>{description}</p> : null}
          </div>
          <ThemeToggle className="fo-tool" />
        </div>
        <div className="fo-bar-tools">
          <SearchButton />
          <LanguageSwitcher compact onDark />
          <ThemeToggle className="fo-tool" />
          {settings.onEnterMobile && (
            <button
              type="button"
              className="fo-tool"
              onClick={settings.onEnterMobile}
              title={t('mobileView')}
              aria-label={t('mobileView')}
            >
              <DuoPhone className="h-5 w-5" />
            </button>
          )}
          <NotificationBell variant="bar" />
        </div>
        <div className="fo-bar-actions">{actions}</div>
      </div>
      {toolbar ? <div className="fo-bar-toolbar">{toolbar}</div> : null}
    </div>
  );
}
