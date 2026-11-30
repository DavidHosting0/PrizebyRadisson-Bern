'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import type { EmmaUpdateRunDetail, EmmaUpdateRunSummary } from '@housekeeping/shared';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { usePermission } from '@/lib/auth-context';
import { api, downloadApiFile } from '@/lib/api';
import { formatTimestamp } from '@/lib/format-age';
import clsx from 'clsx';

export function EmmaUpdatePanel() {
  const t = useTranslations('frontOfficeBackup.emmaUpdate');
  const locale = useLocale();
  const canSync = usePermission('RESERVATIONS_SYNC');
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const listQuery = useQuery({
    queryKey: ['front-office', 'emma-update'],
    queryFn: () => api<EmmaUpdateRunSummary[]>('/front-office/emma-update'),
  });

  const activeId = selectedId ?? listQuery.data?.[0]?.id ?? null;
  const runQuery = useQuery({
    queryKey: ['front-office', 'emma-update', activeId],
    queryFn: () => api<EmmaUpdateRunDetail>(`/front-office/emma-update/${activeId}`),
    enabled: !!activeId,
    refetchInterval: (query) => (query.state.data?.status === 'running' ? 2000 : false),
  });

  const start = useMutation({
    mutationFn: () =>
      api<EmmaUpdateRunDetail>('/front-office/emma-update', { method: 'POST', body: '{}' }),
    onSuccess: (run) => {
      setSelectedId(run.id);
      queryClient.setQueryData(['front-office', 'emma-update', run.id], run);
      void queryClient.invalidateQueries({ queryKey: ['front-office', 'emma-update'] });
    },
  });

  const run = runQuery.data;
  const running = run?.status === 'running' || start.isPending;

  const download = async () => {
    if (!activeId) return;
    setPdfError(null);
    setDownloading(true);
    try {
      await downloadApiFile(`/front-office/emma-update/${activeId}/pdf`, 'emma-update.pdf');
    } catch (error) {
      setPdfError(error instanceof Error ? error.message : t('pdfError'));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-4 print:hidden">
      <div className={`${APP_DARK_CARD} space-y-4 px-4 py-4`}>
        <p className="text-sm text-sidebar-muted">{t('hint')}</p>
        <div className="flex flex-wrap items-center gap-3">
          {canSync ? (
            <button
              type="button"
              disabled={running}
              onClick={() => start.mutate()}
              className="inline-flex min-h-[40px] items-center justify-center rounded-btn bg-action px-4 text-sm font-medium text-white transition-colors hover:bg-action/90 disabled:opacity-60"
            >
              {running ? t('running', { done: run?.done ?? 0, total: run?.total ?? 0 }) : t('start')}
            </button>
          ) : null}
          <button
            type="button"
            disabled={!activeId || running || downloading}
            onClick={() => void download()}
            className="inline-flex min-h-[40px] items-center justify-center rounded-btn border border-sidebar-border px-4 text-sm font-medium text-white transition-colors hover:bg-white/10 disabled:opacity-60"
          >
            {downloading ? t('downloading') : t('downloadPdf')}
          </button>
        </div>
        {start.isError ? <p className="text-sm text-rose-300">{t('startError')}</p> : null}
        {pdfError ? <p className="text-sm text-rose-300">{t('pdfError')}</p> : null}
        {run?.errorSummary ? <p className="text-sm text-amber-200">{run.errorSummary}</p> : null}
      </div>

      {listQuery.data && listQuery.data.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {listQuery.data.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={clsx(
                'rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                item.id === activeId
                  ? 'border-action bg-action/20 text-white'
                  : 'border-sidebar-border text-sidebar-muted hover:text-white',
              )}
            >
              {formatTimestamp(item.createdAt, locale)} · {t(`status.${item.status}`)}
            </button>
          ))}
        </div>
      ) : null}

      {listQuery.isError || runQuery.isError ? (
        <p className="text-sm text-rose-300">{t('loadError')}</p>
      ) : null}

      {activeId && runQuery.isLoading ? (
        <p className="text-sm text-sidebar-muted">{t('loadingPage')}</p>
      ) : null}

      {!run && !listQuery.isLoading && !listQuery.isError && !runQuery.isFetching && !runQuery.isError ? (
        <p className={`${APP_DARK_CARD} px-6 py-10 text-sm text-sidebar-muted`}>{t('empty')}</p>
      ) : null}

      {run ? (
        <div className={`${APP_DARK_CARD} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sidebar-border/60 px-4 py-3 text-sm text-sidebar-muted">
            <span>
              {t(`status.${run.status}`)} · {run.done}/{run.total}
            </span>
            <span>{formatTimestamp(run.createdAt, locale)}</span>
          </div>
          {run.reservations.length === 0 ? (
            <p className="px-6 py-10 text-sm text-sidebar-muted">{running ? t('running', { done: run.done, total: run.total }) : t('noReservations')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-sidebar-border/60 bg-sidebar-hover/40">
                  <tr>
                    <th className="px-4 py-3 text-left text-[11px] font-medium uppercase tracking-wide text-sidebar-muted">{t('col.room')}</th>
                    <th className="px-4 py-3 text-left text-[11px] font-medium uppercase tracking-wide text-sidebar-muted">{t('col.guest')}</th>
                    <th className="px-4 py-3 text-left text-[11px] font-medium uppercase tracking-wide text-sidebar-muted">{t('col.balance')}</th>
                    <th className="px-4 py-3 text-left text-[11px] font-medium uppercase tracking-wide text-sidebar-muted">{t('col.warning')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sidebar-border/40">
                  {run.reservations.map((row) => (
                    <tr key={row.reservationId} className="transition-colors hover:bg-white/5">
                      <td className="px-4 py-3.5 font-semibold tabular-nums text-white">{row.roomNumber ?? '—'}</td>
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/r/front-office/backup/emma-update/${run.id}/${row.reservationId}`}
                          className="font-medium text-white underline-offset-2 hover:underline"
                        >
                          {row.guestName ?? row.reservationId}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 tabular-nums text-rose-200">{row.openBalance ?? '—'}</td>
                      <td className="px-4 py-3.5 text-amber-200">
                        {row.warning ? t(`warning.${row.warning}`) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
