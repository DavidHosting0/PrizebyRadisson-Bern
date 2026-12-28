'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { KpiStat } from '@/components/supervisor/KpiStat';
import { AppPageChrome, AppPageBody, APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { useSupervisorMobileMode } from '@/lib/supervisor-mobile-context';

type RoomRow = { id: string; derivedStatus: string };

type Req = { id: string; status: string };

export default function SupervisorDashboardPage() {
  const t = useTranslations('supervisorPages.dashboard');
  const tDash = useTranslations('reception.dashboard');
  const tStatus = useTranslations('room.status');
  const tNav = useTranslations('nav');
  const { enterMobile } = useSupervisorMobileMode();
  const { data: rooms = [] } = useQuery({
    queryKey: ['rooms', 'supervisor', 'dash'],
    queryFn: () => api<RoomRow[]>('/rooms'),
  });

  const { data: requests = [] } = useQuery({
    queryKey: ['service-requests', 'supervisor'],
    queryFn: () => api<Req[]>('/service-requests'),
  });

  const stats = useMemo(() => {
    const total = rooms.length;
    const clean = rooms.filter((r) => r.derivedStatus === 'CLEAN' || r.derivedStatus === 'INSPECTED').length;
    const dirty = rooms.filter((r) => r.derivedStatus === 'DIRTY').length;
    const progress = rooms.filter((r) => r.derivedStatus === 'IN_PROGRESS').length;
    const activeReq = requests.filter((r) => r.status !== 'RESOLVED' && r.status !== 'CANCELLED').length;
    return { total, clean, dirty, progress, activeReq };
  }, [rooms, requests]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={t('title')}
        description={t('subtitle')}
        actions={
          <>
            <AppChromeTools onEnterMobile={enterMobile} />
            <Link
              href="/s/board"
              className="inline-flex min-h-[40px] items-center justify-center rounded-btn bg-action px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-action/90"
            >
              {t('openBoard')}
            </Link>
          </>
        }
      />

      <AppPageBody>
        <div className="space-y-8 p-4 md:p-6">
          <section>
            <h2 className="text-base font-semibold text-white">{tDash('overview')}</h2>
            <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-5">
              <KpiStat tone="dark" label={tDash('totalRooms')} value={stats.total} />
              <KpiStat tone="dark" label={tStatus('CLEAN')} value={stats.clean} />
              <KpiStat tone="dark" label={tStatus('IN_PROGRESS')} value={stats.progress} />
              <KpiStat tone="dark" label={tStatus('DIRTY')} value={stats.dirty} />
              <KpiStat tone="dark" label={tDash('activeRequests')} value={stats.activeReq} sub={tDash('openPipeline')} />
            </div>
          </section>

          <section>
            <h2 className="text-base font-semibold text-white">{t('quickActions')}</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <div className={APP_DARK_CARD + ' p-5'}>
                <h3 className="font-semibold text-white">{tNav('departures')}</h3>
                <p className="mt-2 text-sm leading-relaxed text-sidebar-muted">
                  {t('departuresText')}
                </p>
                <Link
                  href="/s/departures"
                  className="mt-4 inline-flex text-sm font-medium text-action transition-colors hover:text-action/80"
                >
                  {t('departuresLink')}
                </Link>
              </div>
              <div className={APP_DARK_CARD + ' p-5'}>
                <h3 className="font-semibold text-white">{t('assignments')}</h3>
                <p className="mt-2 text-sm leading-relaxed text-sidebar-muted">
                  {t('assignmentsText')}
                </p>
                <Link
                  href="/s/board"
                  className="mt-4 inline-flex text-sm font-medium text-action transition-colors hover:text-action/80"
                >
                  {t('assignmentsLink')}
                </Link>
              </div>
              <div className={APP_DARK_CARD + ' p-5'}>
                <h3 className="font-semibold text-white">{tNav('serviceRequests')}</h3>
                <p className="mt-2 text-sm leading-relaxed text-sidebar-muted">
                  {t('requestsText')}
                </p>
                <Link
                  href="/s/requests"
                  className="mt-4 inline-flex text-sm font-medium text-action transition-colors hover:text-action/80"
                >
                  {t('requestsLink')}
                </Link>
              </div>
            </div>
          </section>
        </div>
      </AppPageBody>
    </div>
  );
}
