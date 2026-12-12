'use client';

import { Suspense, useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import clsx from 'clsx';
import { usePermission } from '@/lib/auth-context';
import { AppPageChrome, AppPageBody } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { SuspiciousLoginsBanner } from '@/components/activity/FailedLogins';
import { HistoryView } from '@/components/activity/HistoryView';
import { PersonView } from '@/components/activity/PersonView';
import { TodayView } from '@/components/activity/TodayView';

type Tab = 'heute' | 'verlauf' | 'person';

const TABS: { id: Tab; label: string }[] = [
  { id: 'heute', label: 'Heute' },
  { id: 'verlauf', label: 'Verlauf' },
  { id: 'person', label: 'Person' },
];

export default function ActivityLogPage() {
  return (
    <Suspense fallback={null}>
      <ActivityLogContent />
    </Suspense>
  );
}

function ActivityLogContent() {
  const canRead = usePermission('ACTIVITY_LOG_READ');
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const raw = params.get('tab');
  const tab: Tab = raw === 'verlauf' || raw === 'person' ? raw : 'heute';
  const personId = params.get('person');

  const go = useCallback(
    (next: Tab, person?: string | null) => {
      const q = new URLSearchParams();
      if (next !== 'heute') q.set('tab', next);
      if (next === 'person' && person) q.set('person', person);
      const qs = q.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname],
  );
  const openPerson = useCallback((id: string) => go('person', id), [go]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title="Aktivitätsprotokoll"
        description="Wer war da, wer ist gerade aktiv, und wer hat was gemacht."
        actions={<AppChromeTools />}
        toolbar={
          canRead ? (
            <div role="tablist" aria-label="Ansicht" className="inline-flex rounded-btn bg-white/[0.04] p-0.5">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => go(t.id)}
                  className={clsx(
                    'rounded-[7px] px-4 py-1.5 text-sm transition-colors',
                    tab === t.id ? 'bg-white/10 font-medium text-white' : 'text-sidebar-muted hover:text-slate-200',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          ) : undefined
        }
      />
      <AppPageBody>
        <div className="mx-auto w-full max-w-4xl space-y-6 p-4 md:p-6" role="tabpanel">
          {!canRead ? (
            <p className="text-sm text-sidebar-muted">Für das Aktivitätsprotokoll fehlt die Berechtigung.</p>
          ) : (
            <>
              {(tab === 'verlauf' || (tab === 'person' && !personId)) && <SuspiciousLoginsBanner />}
              {tab === 'heute' && <TodayView onPerson={openPerson} onShowHistory={() => go('verlauf')} />}
              {tab === 'verlauf' && <HistoryView onPerson={openPerson} />}
              {tab === 'person' && (
                <PersonView personId={personId} onPerson={openPerson} onBack={() => go('person')} />
              )}
            </>
          )}
        </div>
      </AppPageBody>
    </div>
  );
}
