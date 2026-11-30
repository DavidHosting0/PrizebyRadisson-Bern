'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { EmmaUpdateDossier } from '@housekeeping/shared';
import { EmmaUpdateDossierView } from '@/components/front-office/EmmaUpdateDossierView';
import { AppPageChrome, AppPageBody } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { api } from '@/lib/api';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';

export default function EmmaUpdateDossierPage() {
  const t = useTranslations('frontOfficeBackup.emmaUpdate');
  const params = useParams();
  const runId = params.runId as string;
  const reservationId = params.reservationId as string;
  const { enterMobile } = useReceptionMobileMode();

  const query = useQuery({
    queryKey: ['front-office', 'emma-update', runId, reservationId],
    queryFn: () =>
      api<EmmaUpdateDossier>(`/front-office/emma-update/${runId}/reservations/${reservationId}`),
    enabled: !!runId && !!reservationId,
  });

  const title = query.data?.guestName ?? t('pageTitle');

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={title}
        description={query.data ? `${query.data.roomNumber ?? '—'} · ${reservationId}` : reservationId}
        actions={
          <>
            <AppChromeTools onEnterMobile={enterMobile} />
            <Link
              href="/r/front-office/backup"
              className="inline-flex min-h-[40px] items-center gap-1 rounded-btn border border-sidebar-border px-3 text-sm font-medium text-white transition hover:bg-white/10"
            >
              ← {t('back')}
            </Link>
          </>
        }
      />
      <AppPageBody>
        <div className="mx-auto max-w-[900px] space-y-6 p-4 md:p-6">
          {query.isLoading ? <p className="text-sm text-sidebar-muted">{t('loadingPage')}</p> : null}
          {query.isError ? (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              {t('loadPageError')}
            </div>
          ) : null}
          {query.data ? <EmmaUpdateDossierView dossier={query.data} /> : null}
        </div>
      </AppPageBody>
    </div>
  );
}
