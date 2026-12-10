'use client';

import { useTranslations } from 'next-intl';
import { AppPageChrome, AppPageBody, APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';

/** Placeholder while the Puzzel integration is rebuilt (docs/PUZZEL-API.md). */
export default function PuzzleTicketsPage() {
  const tNav = useTranslations('nav');

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome title={tNav('puzzleTickets')} actions={<AppChromeTools />} />
      <AppPageBody>
        <div className="p-4 md:p-6">
          <section className={APP_DARK_CARD + ' p-5'}>
            <p className="text-sm text-white">Die Puzzel-Tickets werden gerade neu gebaut.</p>
            <p className="mt-1 text-sm text-sidebar-muted">Diese Seite ist bald wieder verfügbar.</p>
          </section>
        </div>
      </AppPageBody>
    </div>
  );
}
