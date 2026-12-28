'use client';

import clsx from 'clsx';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useShownEntry } from '@/lib/hooks/useShownEntry';
import type { ServiceRequestRow } from '@/lib/service-requests';
import { DuoService, DuoTasks } from '@/components/nav/duotone-icons';
import { RequestTaskRow } from '@/components/tasks/RequestTaskRow';
import { TaskEmpty, TaskSection } from '@/components/tasks/TaskList';
import { UnlistedRequest } from '@/components/UnlistedRequest';
import { useToast } from '@/components/toast/ToastProvider';

export default function HousekeeperRequestsPage() {
  const t = useTranslations('housekeeper');
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['service-requests'],
    queryFn: () => api<ServiceRequestRow[]>('/service-requests'),
  });

  const resolve = useMutation({
    mutationFn: (id: string) =>
      api<ServiceRequestRow>(`/service-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'RESOLVED' }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['service-requests'] }),
    onError: (e: Error) => {
      try {
        const j = JSON.parse(e.message) as { message?: string | string[] };
        const msg = Array.isArray(j.message) ? j.message.join(', ') : j.message;
        toast.push(msg || e.message, 'warning');
      } catch {
        toast.push(e.message || 'Could not complete request', 'warning');
      }
    },
  });

  const claim = useMutation({
    mutationFn: (id: string) => api<ServiceRequestRow>(`/service-requests/${id}/claim`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['service-requests'] }),
    onError: (e: Error) => {
      try {
        const j = JSON.parse(e.message) as { message?: string | string[] };
        const msg = Array.isArray(j.message) ? j.message.join(', ') : j.message;
        toast.push(msg || e.message, 'warning');
      } catch {
        toast.push(e.message || 'Could not claim request', 'warning');
      }
    },
  });

  const rows = data ?? [];
  const open = rows.filter((r) => r.status === 'OPEN' || r.status === 'CREATED');
  const mine = rows.filter(
    (r) =>
      r.claimedBy?.id === user?.id &&
      (r.status === 'CLAIMED' || r.status === 'IN_PROGRESS'),
  );
  const { mark, unlisted, closeUnlisted } = useShownEntry(rows, !isFetching, [...open, ...mine]);

  return (
    <div className="tl">
      <div className="tl-wide">
        <h1 className="text-xl font-semibold tracking-tight text-white">{t('requestsTitle')}</h1>
        <p className="mt-1 text-sm text-sidebar-muted">{t('requestsSubtitle')}</p>
      </div>

      {unlisted && (
        <div data-entry={unlisted.id} className={clsx('tl-wide', mark(unlisted.id).className)}>
          <UnlistedRequest req={unlisted} onClose={closeUnlisted} />
        </div>
      )}

      <TaskSection title={t('open')} count={open.length}>
        {open.length === 0 && (
          <TaskEmpty icon={DuoService}>{t(isLoading ? 'loadingRequests' : 'noOpenRequests')}</TaskEmpty>
        )}
        {open.map((r) => (
          <RequestTaskRow
            key={r.id}
            {...mark(r.id)}
            req={r}
            side={
              <button
                type="button"
                className="tl-button is-main"
                disabled={claim.isPending}
                onClick={() => claim.mutate(r.id)}
              >
                {t('claim')}
              </button>
            }
          />
        ))}
      </TaskSection>

      {!isLoading && (
        <TaskSection title={t('myActiveTasks')} count={mine.length}>
          {mine.length === 0 && <TaskEmpty icon={DuoTasks}>{t('noClaimedRequests')}</TaskEmpty>}
          {mine.map((r) => (
            <RequestTaskRow
              key={r.id}
              {...mark(r.id)}
              req={r}
              actions={
                <button
                  type="button"
                  className="tl-button is-main"
                  disabled={resolve.isPending}
                  onClick={() => resolve.mutate(r.id)}
                >
                  {t('markAsDone')}
                </button>
              }
            />
          ))}
        </TaskSection>
      )}
    </div>
  );
}
