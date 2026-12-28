'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { formatUserWithTitlePrefix } from '@/lib/userTitlePrefix';
import { serviceRequestStatusLabel } from '@/lib/service-request-status-label';
import { PriorityBadge } from '@/components/PriorityBadge';
import { Button } from '@/components/ui/Button';
import { APP_DARK_CARD, AppPageChrome } from '@/components/nav/AppPageChrome';

type Req = {
  id: string;
  roomId: string;
  status: string;
  priority: string;
  room: { roomNumber: string };
  type: { label: string };
  claimedBy: { id: string; name: string; titlePrefix: string } | null;
};

export default function ReceptionMobileRequestsPage() {
  const t = useTranslations('reception.requestsPage');
  const qc = useQueryClient();

  const { data: list = [], isLoading } = useQuery({
    queryKey: ['service-requests'],
    queryFn: () => api<Req[]>('/service-requests'),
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

  return (
    <>
      <AppPageChrome title={t('mobileTitle')} description={t('mobileSubtitle')} />
      <div className="flex min-h-0 flex-1 flex-col space-y-4 p-4">
        {isLoading && <p className="text-sm text-sidebar-muted">{t('loading')}</p>}

        <ul className="sidebar-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-2">
          {active.map((r) => (
            <li key={r.id}>
              <div className={APP_DARK_CARD + ' p-4'}>
                <p className="text-base font-semibold text-white">
                  {t('roomNumber', { roomNumber: r.room.roomNumber })}
                  <span className="font-normal text-sidebar-muted"> · {r.type.label}</span>
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs uppercase text-sidebar-muted">{serviceRequestStatusLabel(r.status, t)}</span>
                  <PriorityBadge priority={r.priority} />
                </div>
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
