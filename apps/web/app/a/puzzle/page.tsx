'use client';

import { AppPageChrome, AppPageBody, APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';

/**
 * Placeholder while the Puzzel integration is rebuilt (docs/PUZZEL-API.md).
 * The stored login stays in the settings (/settings/puzzle-login).
 */
export default function AdminPuzzlePage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome title="Puzzle (Puzzel)" actions={<AppChromeTools />} />
      <AppPageBody>
        <div className="p-4 md:p-6">
          <section className={APP_DARK_CARD + ' p-5'}>
            <p className="text-sm text-white">Die Puzzel-Anbindung wird gerade neu gebaut.</p>
            <p className="mt-1 text-sm text-sidebar-muted">
              Die gespeicherten Zugangsdaten bleiben erhalten und werden von der neuen Version übernommen.
            </p>
          </section>
        </div>
      </AppPageBody>
    </div>
  );
}
