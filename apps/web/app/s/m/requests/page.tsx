'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { AppPageChrome } from '@/components/nav/AppPageChrome';
import { api } from '@/lib/api';
import { useShownEntry } from '@/lib/hooks/useShownEntry';
import { useRequestTypeLabel, type ServiceRequestRow } from '@/lib/service-requests';
import { formatUserWithTitlePrefix } from '@/lib/userTitlePrefix';
import { PriorityBadge } from '@/components/PriorityBadge';
import { RequestNote } from '@/components/RequestNote';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

const REQUEST_STATUSES = ['OPEN', 'CLAIMED', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED'] as const;
type RequestStatusKey = (typeof REQUEST_STATUSES)[number] | 'CREATED';

function requestStatusKey(status: string): RequestStatusKey | null {
  if (status === 'CREATED') return 'CREATED';
  if ((REQUEST_STATUSES as readonly string[]).includes(status)) return status as RequestStatusKey;
  return null;
}

export default function SupervisorMobileRequestsPage() {
  const tNav = useTranslations('nav');
  const tSup = useTranslations('supervisor');
  const tHk = useTranslations('housekeeper');
  const tCommon = useTranslations('common');
  const qc = useQueryClient();
  const typeLabel = useRequestTypeLabel();
  const { data = [], isLoading, isFetching } = useQuery({
    queryKey: ['service-requests'],
    queryFn: () => api<ServiceRequestRow[]>('/service-requests'),
  });

  const { mark } = useShownEntry(data, !isFetching);

  const requestStatusLabel = (status: string) => {
    const key = requestStatusKey(status);
    return key ? tSup(`requestStatus.${key}`) : status.replace(/_/g, ' ');
  };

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
    <>
      <AppPageChrome title={tNav('requests')} description={tSup('requestsSubtitle')} />
      <div className="flex min-h-0 flex-1 flex-col space-y-4 p-4">
        {isLoading && <p className="text-sm text-sidebar-muted">{tCommon('loading')}</p>}

        <ul className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-2">
          {data.map((r) => (
            <li key={r.id} {...mark(r.id)}>
              <Card tone="dark" className="p-4">
                <p className="text-base font-semibold text-white">
                  {tHk('room', { number: r.room.roomNumber })}
                  <span className="font-normal text-sidebar-muted"> · {typeLabel(r.type)}</span>
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs uppercase text-sidebar-muted">{requestStatusLabel(r.status)}</span>
                  <PriorityBadge priority={r.priority} tone="dark" />
                </div>
                <RequestNote req={r} className="mt-3" />
                {r.claimedBy && (
                  <p className="mt-2 text-xs text-sidebar-muted">
                    {formatUserWithTitlePrefix(r.claimedBy.name, r.claimedBy.titlePrefix)}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {(r.status === 'OPEN' || r.status === 'CREATED') && (
                    <Button variant="action" className="min-h-[44px] px-4 text-sm" onClick={() => claim.mutate(r.id)}>
                      {tHk('claim')}
                    </Button>
                  )}
                  <select
                    className="min-h-[44px] flex-1 rounded-btn border border-sidebar-border/70 bg-[#121a26] px-2 text-sm text-slate-100"
                    value={r.status === 'CREATED' ? 'OPEN' : r.status}
                    onChange={(e) => patch.mutate({ id: r.id, status: e.target.value })}
                    disabled={patch.isPending}
                  >
                    {REQUEST_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {requestStatusLabel(s)}
                      </option>
                    ))}
                  </select>
                </div>
              </Card>
            </li>
          ))}
        </ul>
        {data.length === 0 && !isLoading && <p className="text-sm text-sidebar-muted">{tSup('noRequests')}</p>}
      </div>
    </>
  );
}
