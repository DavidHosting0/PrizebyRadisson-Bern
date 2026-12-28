'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useShownEntry } from '@/lib/hooks/useShownEntry';
import { useRequestTypeLabel, type ServiceRequestRow } from '@/lib/service-requests';
import { formatUserWithTitlePrefix } from '@/lib/userTitlePrefix';
import { serviceRequestStatusLabel } from '@/lib/service-request-status-label';
import { PriorityBadge } from '@/components/PriorityBadge';
import { RequestNote } from '@/components/RequestNote';
import { UnlistedRequest } from '@/components/UnlistedRequest';
import { Button } from '@/components/ui/Button';
import { APP_DARK_CARD, AppPageChrome } from '@/components/nav/AppPageChrome';

export default function ReceptionMobileRequestsPage() {
  const t = useTranslations('reception.requestsPage');
  const qc = useQueryClient();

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
    <>
      <AppPageChrome title={t('mobileTitle')} description={t('mobileSubtitle')} />
      <div className="flex min-h-0 flex-1 flex-col space-y-4 p-4">
        {isLoading && <p className="text-sm text-sidebar-muted">{t('loading')}</p>}

        {unlisted && (
          <div {...mark(unlisted.id)}>
            <UnlistedRequest req={unlisted} onClose={closeUnlisted} />
          </div>
        )}

        <ul className="sidebar-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-2">
          {active.map((r) => (
            <li key={r.id} {...mark(r.id)}>
              <div className={APP_DARK_CARD + ' p-4'}>
                <p className="text-base font-semibold text-white">
                  {t('roomNumber', { roomNumber: r.room.roomNumber })}
                  <span className="font-normal text-sidebar-muted"> · {typeLabel(r.type)}</span>
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs uppercase text-sidebar-muted">{serviceRequestStatusLabel(r.status, t)}</span>
                  <PriorityBadge priority={r.priority} />
                </div>
                <RequestNote req={r} className="mt-3" />
                {r.claimedBy && (
                  <p className="mt-2 text-xs text-sidebar-muted">
                    {t('assignedTo', {
                      name: formatUserWithTitlePrefix(r.claimedBy.name, r.claimedBy.titlePrefix),
                    })}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {r.priority === 'NORMAL' && (
                    <Button
                      type="button"
                      variant="secondary"
                      className="min-h-[40px] border border-sidebar-border bg-transparent px-3 py-1.5 text-xs text-white hover:bg-white/10"
                      disabled={escalate.isPending}
                      onClick={() => escalate.mutate(r.id)}
                    >
                      {t('escalate')}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-[40px] px-3 py-1.5 text-xs text-rose-400"
                    disabled={cancel.isPending}
                    onClick={() => cancel.mutate(r.id)}
                  >
                    {t('cancel')}
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        {active.length === 0 && !isLoading && (
          <p className="text-sm text-sidebar-muted">{t('empty')}</p>
        )}
      </div>
    </>
  );
}
