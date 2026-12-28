'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useShownEntry } from '@/lib/hooks/useShownEntry';
import { useRequestTypeLabel, type ServiceRequestRow } from '@/lib/service-requests';
import { formatUserRef } from '@/lib/userTitlePrefix';
import { RequestNote } from '@/components/RequestNote';
import { Button } from '@/components/ui/Button';
import { AppPageChrome, AppPageBody, APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { useSupervisorMobileMode } from '@/lib/supervisor-mobile-context';

const STATUSES = ['OPEN', 'CLAIMED', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED'] as const;

export default function SupervisorRequestsPage() {
  const qc = useQueryClient();
  const tPage = useTranslations('supervisorPages.requests');
  const tNav = useTranslations('nav');
  const tHouse = useTranslations('housekeeper');
  const tCommon = useTranslations('common');
  const tStatus = useTranslations('supervisor.requestStatus');
  const tPriority = useTranslations('reception.newRequest');
  const tCol = useTranslations('frontOfficeBackup.col');
  const tSupervisor = useTranslations('supervisor');
  const statusLabel = (s: string) => (tStatus.has(s) ? tStatus(s) : s.replace(/_/g, ' '));
  const { enterMobile } = useSupervisorMobileMode();
  const typeLabel = useRequestTypeLabel();
  const { data = [], isLoading, isFetching } = useQuery({
    queryKey: ['service-requests'],
    queryFn: () => api<ServiceRequestRow[]>('/service-requests'),
  });

  const { mark } = useShownEntry(data, !isFetching);

  const patch = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`/service-requests/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['service-requests'] }),
  });

  const claim = useMutation({
    mutationFn: (id: string) => api(`/service-requests/${id}/claim`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['service-requests'] }),
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tNav('serviceRequests')}
        description={tPage('subtitle')}
        actions={<AppChromeTools onEnterMobile={enterMobile} />}
      />

      <AppPageBody>
        <div className="space-y-8 p-4 md:p-6">
          {isLoading && <p className="text-sm text-sidebar-muted">{tCommon('loading')}</p>}

          <ul className="space-y-3">
            {data.map((r) => (
              <li key={r.id} {...mark(r.id)}>
                <div className={APP_DARK_CARD + ' flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between'}>
                  <div className="min-w-0">
                    <p className="text-lg font-semibold text-white">
                      {tCol('room')} {r.room.roomNumber}
                      <span className="font-normal text-sidebar-muted"> · {typeLabel(r.type)}</span>
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="text-xs uppercase text-sidebar-muted">{statusLabel(r.status)}</span>
                      <span
                        className={
                          r.priority === 'URGENT'
                            ? 'inline-flex rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-medium text-red-300'
                            : 'inline-flex rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium text-sidebar-muted'
                        }
                      >
                        {r.priority === 'URGENT' ? tPriority('urgent') : tPriority('normal')}
                      </span>
                      {r.claimedBy && (
                        <span className="text-xs text-sidebar-muted">· {formatUserRef(r.claimedBy)}</span>
                      )}
                    </div>
                    <RequestNote req={r} className="mt-3" />
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {r.priority === 'URGENT' && r.status !== 'RESOLVED' && (
                      <span className="self-center rounded-full bg-red-500/15 px-2 py-1 text-xs font-medium text-red-300">
                        {tPriority('urgent')}
                      </span>
                    )}
                    {(r.status === 'OPEN' || r.status === 'CREATED') && (
                      <Button
                        variant="secondary"
                        className="min-h-[44px] border border-sidebar-border bg-transparent text-white hover:bg-white/10"
                        onClick={() => claim.mutate(r.id)}
                      >
                        {tHouse('claim')}
                      </Button>
                    )}
                    <select
                      className={APP_DARK_INPUT + ' min-h-[44px]'}
                      value={r.status === 'CREATED' ? 'OPEN' : r.status}
                      onChange={(e) => patch.mutate({ id: r.id, status: e.target.value })}
                      disabled={patch.isPending}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {statusLabel(s)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {data.length === 0 && !isLoading && <p className="text-sm text-sidebar-muted">{tSupervisor('noRequests')}</p>}
        </div>
      </AppPageBody>
    </div>
  );
}
