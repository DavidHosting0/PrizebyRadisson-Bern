'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { intlLocale } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { DamageDescription, type DescribedDamage } from '@/components/DamageDescription';
import { useDamageTypeLabel } from '@/lib/damageReportTypes';
import { formatUserWithTitlePrefix } from '@/lib/userTitlePrefix';
import { usePermission } from '@/lib/auth-context';
import { AppPageChrome, AppPageBody, APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { useSupervisorMobileMode } from '@/lib/supervisor-mobile-context';
import { useLocale } from '@/lib/locale-context';

type Row = DescribedDamage & {
  id: string;
  damageType: string;
  status: string;
  reportedAt: string;
  photoUrl: string | null;
  room: { roomNumber: string };
  reportedBy: { name: string; titlePrefix: string };
};

const STATUSES = ['REPORTED', 'ACKNOWLEDGED', 'RESOLVED'];
const STATUS_KEYS: Record<string, 'filterReported' | 'filterAcknowledged' | 'filterResolved'> = {
  REPORTED: 'filterReported',
  ACKNOWLEDGED: 'filterAcknowledged',
  RESOLVED: 'filterResolved',
};

export default function SupervisorDamageReportsPage() {
  const qc = useQueryClient();
  const damageLabel = useDamageTypeLabel();
  const tPage = useTranslations('supervisorPages.damages');
  const tNav = useTranslations('nav');
  const tDamage = useTranslations('technician.maintenancePage');
  const { locale } = useLocale();
  const statusLabel = (s: string) => (STATUS_KEYS[s] ? tDamage(STATUS_KEYS[s]) : s);
  const [status, setStatus] = useState('');
  const canUpdate = usePermission('DAMAGE_REPORT_UPDATE');
  const { enterMobile } = useSupervisorMobileMode();

  const { data = [], isLoading } = useQuery({
    queryKey: ['damage-reports', status],
    queryFn: () => {
      const q = status ? `?status=${encodeURIComponent(status)}` : '';
      return api<Row[]>(`/damage-reports${q}`);
    },
  });

  const patchStatus = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string }) =>
      api(`/damage-reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['damage-reports'] }),
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tNav('damageReports')}
        description={tPage('subtitle')}
        actions={<AppChromeTools onEnterMobile={enterMobile} />}
        toolbar={
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-wide text-sidebar-muted">{tPage('filterByStatus')}</label>
            <select
              className={APP_DARK_INPUT + ' mt-1 min-h-[40px] min-w-[160px]'}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">{tDamage('filterAll')}</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </select>
          </div>
        }
      />

      <AppPageBody>
        <div className="space-y-8 p-4 md:p-6">
          {isLoading && <p className="text-sm text-sidebar-muted">{tDamage('loading')}</p>}

          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.map((item) => (
              <li key={item.id}>
                <div className={APP_DARK_CARD + ' h-full overflow-hidden'}>
                  {item.photoUrl && (
                    <div className="aspect-[4/3] bg-black/20">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={item.photoUrl} alt="" className="h-full w-full object-cover" />
                    </div>
                  )}
                  <div className="p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-sidebar-muted">{damageLabel(item.damageType)}</p>
                    <DamageDescription dmg={item} className="mt-1 font-medium leading-snug text-white" />
                    <p className="mt-2 text-sm text-sidebar-muted">
                      {tDamage('roomLine', {
                        roomNumber: item.room.roomNumber,
                        reporter: formatUserWithTitlePrefix(item.reportedBy.name, item.reportedBy.titlePrefix),
                        when: new Date(item.reportedAt).toLocaleString(intlLocale(locale), {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        }),
                      })}
                    </p>
                    {canUpdate ? (
                      <select
                        className={APP_DARK_INPUT + ' mt-3 min-h-[40px] w-full'}
                        value={item.status}
                        disabled={patchStatus.isPending}
                        onChange={(e) => patchStatus.mutate({ id: item.id, next: e.target.value })}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {statusLabel(s)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="mt-3 inline-flex rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-sidebar-muted">
                        {statusLabel(item.status)}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {data.length === 0 && !isLoading && <p className="text-sm text-sidebar-muted">{tDamage('empty')}</p>}
        </div>
      </AppPageBody>
    </div>
  );
}
