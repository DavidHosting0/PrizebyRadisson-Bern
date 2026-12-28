'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useShownEntry } from '@/lib/hooks/useShownEntry';
import { useRequestTypeLabel, type ServiceRequestRow } from '@/lib/service-requests';
import { formatUserRef } from '@/lib/userTitlePrefix';
import { serviceRequestStatusLabel } from '@/lib/service-request-status-label';
import { PriorityBadge } from '@/components/PriorityBadge';
import { RequestNote } from '@/components/RequestNote';
import { UnlistedRequest } from '@/components/UnlistedRequest';
import { Button } from '@/components/ui/Button';
import { useReceptionUi } from '@/app/r/reception-context';
import { usePermission } from '@/lib/auth-context';
import { AppPageChrome, AppPageBody, APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';

export default function ReceptionRequestsPage() {
  const tNav = useTranslations('nav');
  const t = useTranslations('reception.requestsPage');
  const tCommon = useTranslations('common');
  const qc = useQueryClient();
  const { openNewRequest } = useReceptionUi();
  const canCreateRequest = usePermission('SERVICE_REQUEST_CREATE');
  const { enterMobile } = useReceptionMobileMode();

  const typeLabel = useRequestTypeLabel();
  const { data: list = [], isLoading, isFetching } = useQuery({
    queryKey: ['service-requests'],
    queryFn: () => api<ServiceRequestRow[]>('/service-requests'),
  });

  const cancel = useMutation({
    mutationFn: (id: string) => api(`/service-requests/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['service-requests'] }),
  });

  const escalate = useMutation({
    mutationFn: (id: string) =>
      api(`/service-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ priority: 'URGENT' }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['service-requests'] }),
  });

  const active = list.filter((r) => r.status !== 'RESOLVED' && r.status !== 'CANCELLED');
  const { mark, unlisted, closeUnlisted } = useShownEntry(list, !isFetching, active);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tNav('serviceRequests')}
        description={t('description')}
        actions={
          <>
            <AppChromeTools onEnterMobile={enterMobile} />
            {canCreateRequest && (
              <Button type="button" variant="action" className="min-h-[40px]" onClick={openNewRequest}>
                {tCommon('newRequest')}
              </Button>
            )}
          </>
        }
      />

      <AppPageBody>
        <div className="space-y-6 p-4 md:p-6">
          {isLoading && <p className="text-sm text-sidebar-muted">{t('loading')}</p>}

          {unlisted && (
            <div {...mark(unlisted.id)}>
              <UnlistedRequest req={unlisted} onClose={closeUnlisted} />
            </div>
          )}

          <div className={APP_DARK_CARD + ' overflow-x-auto'}>
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-sidebar-border/60 bg-white/5 text-xs uppercase tracking-wide text-sidebar-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t('colRoom')}</th>
                  <th className="px-4 py-3 font-semibold">{t('colType')}</th>
                  <th className="px-4 py-3 font-semibold">{t('colPriority')}</th>
                  <th className="px-4 py-3 font-semibold">{t('colStatus')}</th>
                  <th className="px-4 py-3 font-semibold">{t('colAssigned')}</th>
                  <th className="px-4 py-3 font-semibold text-right">{t('colActions')}</th>
                </tr>
              </thead>
              <tbody>
                {active.map((r) => (
                  <tr
                    key={r.id}
                    data-entry={r.id}
                    className={clsx('border-b border-sidebar-border/40 hover:bg-white/5', mark(r.id).className)}
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-white">
                      {t('roomNumber', { roomNumber: r.room.roomNumber })}
                    </td>
                    <td className="px-4 py-3 text-sidebar-muted">
                      {typeLabel(r.type)}
                      <RequestNote req={r} className="mt-1.5 max-w-xs" />
                    </td>
                    <td className="px-4 py-3">
                      <PriorityBadge priority={r.priority} />
                    </td>
                    <td className="px-4 py-3 text-sidebar-muted">{serviceRequestStatusLabel(r.status, t)}</td>
                    <td className="px-4 py-3 text-sidebar-muted">
                      {r.claimedBy ? formatUserRef(r.claimedBy) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        {r.priority === 'NORMAL' && (
                          <Button
                            type="button"
                            variant="secondary"
                            className="min-h-[36px] border border-sidebar-border bg-transparent px-3 py-1.5 text-xs text-white hover:bg-white/10"
                            disabled={escalate.isPending}
                            onClick={() => escalate.mutate(r.id)}
                          >
                            {t('escalate')}
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          className="min-h-[36px] px-3 py-1.5 text-xs text-red-300 hover:bg-white/10"
                          disabled={cancel.isPending}
                          onClick={() => cancel.mutate(r.id)}
                        >
                          {t('cancel')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {active.length === 0 && !isLoading && (
            <p className="text-sm text-sidebar-muted">{t('empty')}</p>
          )}
        </div>
      </AppPageBody>
    </div>
  );
}
