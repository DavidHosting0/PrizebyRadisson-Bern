'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import {
  intlLocale,
  type BernTicketDto,
  type BernTicketListResponse,
  type BernTicketStats,
  type BernTicketStatus,
} from '@housekeeping/shared';
import { api, downloadApiFile } from '@/lib/api';
import { usePermission } from '@/lib/auth-context';
import { useLocale } from '@/lib/locale-context';
import { AppPageChrome, AppPageBody, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { DateInput } from '@/components/ui/DateInput';
import { BtAlert, useTwoFactorGate } from '@/components/bernticket/BtDialog';
import { PdfDialog } from '@/components/bernticket/PdfDialog';
import { TicketFormDialog } from '@/components/bernticket/TicketFormDialog';
import {
  BT_PLATFORM_DOT,
  BT_STATUSES,
  BT_STATUS_DOT,
  btError,
  formatBtDate,
  formatBtDateTime,
  isTicketClosed,
} from '@/lib/bernticket';

const PAGE_SIZE = 50;

const CHROME_BTN =
  'inline-flex items-center gap-1.5 rounded-btn border border-sidebar-border bg-transparent px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:opacity-50';
const CHROME_BTN_PRIMARY =
  'inline-flex items-center gap-1.5 rounded-btn bg-action px-3 py-1.5 text-sm font-semibold text-white hover:bg-action/90';
const ROW_BTN =
  'rounded-md px-2 py-1 text-xs text-slate-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40';

export default function BernTicketsPage() {
  return (
    <Suspense fallback={null}>
      <BernTicketsView />
    </Suspense>
  );
}

function BernTicketsView() {
  const t = useTranslations('bernticket');
  const { locale } = useLocale();
  const loc = intlLocale(locale);
  const canWrite = usePermission('BERNTICKET_WRITE');
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const gate = useTwoFactorGate();

  const statusParam = params.get('status');
  const status = BT_STATUSES.includes(statusParam as BernTicketStatus) ? (statusParam as BernTicketStatus) : null;
  const q = params.get('q') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const setParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in patch)) next.delete('page');
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const [search, setSearch] = useState(q);
  const paramsRef = useRef(setParams);
  paramsRef.current = setParams;
  useEffect(() => {
    const value = search.trim();
    if (value === q) return;
    const id = setTimeout(() => paramsRef.current({ q: value || null }), 300);
    return () => clearTimeout(id);
  }, [search, q]);

  const statsQuery = useQuery({
    queryKey: ['bernticket', 'stats'],
    queryFn: () => api<BernTicketStats>('/bernticket/stats'),
    refetchInterval: 60_000,
  });
  const listQuery = useQuery({
    queryKey: ['bernticket', 'tickets', status, q, from, to, page],
    queryFn: () => {
      const qs = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String((page - 1) * PAGE_SIZE) });
      if (status) qs.set('status', status);
      if (q) qs.set('search', q);
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      return api<BernTicketListResponse>(`/bernticket/tickets?${qs.toString()}`);
    },
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<BernTicketDto | null>(null);
  const [pdfFor, setPdfFor] = useState<BernTicketDto | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [exporting, setExporting] = useState(false);

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['bernticket'] });

  const invalidate = async (ticket: BernTicketDto) => {
    setConfirmCancel(null);
    setCancelling(ticket.id);
    setNotice(null);
    try {
      await api(`/bernticket/tickets/${ticket.id}/invalidate`, { method: 'POST' });
      setNotice({ tone: 'success', text: t('cancelled', { name: ticket.guestName }) });
      refresh();
    } catch (e) {
      if (!gate.guard(e, () => void invalidate(ticket))) {
        setNotice({ tone: 'error', text: btError(e, t('cancelFailed')).message });
      }
    } finally {
      setCancelling(null);
    }
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadApiFile('/bernticket/tickets/export.csv', 'bernticket-tickets.csv');
    } catch (e) {
      setNotice({ tone: 'error', text: btError(e, t('exportFailed')).message });
    } finally {
      setExporting(false);
    }
  };

  const stats = statsQuery.data;
  const list = listQuery.data;
  const items = list?.items ?? [];
  const total = list?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(status || q || from || to);

  const statusLabel = (s: BernTicketStatus | null) => (s ? t(`status.${s}`) : t('statusAll'));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title="BernTicket"
        description={stats ? t('summary', { count: stats.total }) : undefined}
        actions={
          <>
            <button type="button" className={CHROME_BTN} onClick={() => void exportCsv()} disabled={exporting}>
              {t('exportCsv')}
            </button>
            {canWrite && (
              <Link href="/r/bernticket/import" className={CHROME_BTN}>
                {t('importLink')}
              </Link>
            )}
            {canWrite && (
              <button type="button" className={CHROME_BTN_PRIMARY} onClick={() => setCreating(true)}>
                {t('newTicket')}
              </button>
            )}
            <AppChromeTools />
          </>
        }
      />
      <AppPageBody>
        <div className="flex min-h-full flex-col lg:flex-row">
          <aside className="hidden w-52 shrink-0 border-r border-sidebar-border bg-[#161f2c] px-3 py-4 text-sm lg:block">
            <p className="mb-1.5 px-2 text-xs text-sidebar-muted">{t('statusTitle')}</p>
            {([null, ...BT_STATUSES] as Array<BernTicketStatus | null>).map((s) => (
              <button
                key={s ?? 'all'}
                type="button"
                onClick={() => setParams({ status: s })}
                className={clsx(
                  'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left',
                  status === s ? 'bg-sidebar-hover text-white' : 'text-slate-300 hover:bg-white/5',
                )}
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  {s && <span className={clsx('h-2 w-2 shrink-0 rounded-full', BT_STATUS_DOT[s])} />}
                  <span className="truncate">{statusLabel(s)}</span>
                </span>
                {stats && (
                  <span className="tabular-nums text-sidebar-muted">{s ? stats.byStatus[s] ?? 0 : stats.total}</span>
                )}
              </button>
            ))}
          </aside>

          <section className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 border-b border-sidebar-border px-4 py-3">
              <select
                value={status ?? ''}
                onChange={(e) => setParams({ status: e.target.value || null })}
                className={clsx(APP_DARK_INPUT, 'py-1.5 lg:hidden')}
                aria-label={t('statusTitle')}
              >
                {([null, ...BT_STATUSES] as Array<BernTicketStatus | null>).map((s) => (
                  <option key={s ?? 'all'} value={s ?? ''}>
                    {statusLabel(s)}
                  </option>
                ))}
              </select>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchPlaceholder')}
                aria-label={t('searchPlaceholder')}
                className={clsx(APP_DARK_INPUT, 'min-w-[12rem] flex-1 py-1.5')}
              />
              <div className="flex items-center gap-2 text-xs text-sidebar-muted">
                <span>{t('createdFrom')}</span>
                <div className="w-36">
                  <DateInput size="sm" value={from} onChange={(e) => setParams({ from: e.target.value || null })} />
                </div>
                <span>{t('createdTo')}</span>
                <div className="w-36">
                  <DateInput size="sm" value={to} onChange={(e) => setParams({ to: e.target.value || null })} />
                </div>
              </div>
              {filtered && (
                <button
                  type="button"
                  className="text-xs text-sidebar-muted underline-offset-2 hover:text-white hover:underline"
                  onClick={() => {
                    setSearch('');
                    setParams({ status: null, q: null, from: null, to: null });
                  }}
                >
                  {t('resetFilters')}
                </button>
              )}
            </div>

            {notice && (
              <div className="border-b border-sidebar-border px-4 py-2.5">
                <BtAlert tone={notice.tone}>{notice.text}</BtAlert>
              </div>
            )}

            {listQuery.isError ? (
              <p className="px-4 py-8 text-sm text-[#E08A8A]">{btError(listQuery.error, t('loadError')).message}</p>
            ) : listQuery.isLoading ? (
              <p className="px-4 py-8 text-sm text-sidebar-muted">{t('loading')}</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-sidebar-muted">{filtered ? t('emptyFiltered') : t('empty')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[56rem] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-sidebar-border bg-[#1A2332] text-left text-xs text-sidebar-muted">
                      <th className="px-4 py-2 font-normal">{t('col.guest')}</th>
                      <th className="px-2 py-2 font-normal">{t('col.booking')}</th>
                      <th className="px-2 py-2 font-normal">{t('col.activationCode')}</th>
                      <th className="px-2 py-2 font-normal">{t('col.valid')}</th>
                      <th className="px-2 py-2 text-right font-normal">{t('col.persons')}</th>
                      <th className="px-2 py-2 font-normal">{t('col.status')}</th>
                      <th className="px-2 py-2 font-normal">{t('col.created')}</th>
                      <th className="px-4 py-2 text-right font-normal">{t('col.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((tk) => {
                      const closed = isTicketClosed(tk);
                      const platform = tk.platformState;
                      return (
                        <tr key={tk.id} className={clsx('border-b border-[#222d3d]', closed && 'opacity-60')}>
                          <td className="max-w-[16rem] px-4 py-2.5 align-top">
                            <div className="truncate text-slate-100">{tk.guestName}</div>
                            {tk.source === 'IMPORTED' && (
                              <div className="text-xs text-sidebar-muted">{t('source.IMPORTED')}</div>
                            )}
                          </td>
                          <td className="px-2 py-2.5 align-top tabular-nums text-slate-300">
                            {tk.bookingNumber ?? tk.otaNumber ?? '–'}
                          </td>
                          <td className="px-2 py-2.5 align-top font-mono text-slate-200">{tk.activationCode ?? '–'}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 align-top tabular-nums text-slate-300">
                            {formatBtDate(tk.validFrom, loc)} – {formatBtDate(tk.validTo, loc)}
                          </td>
                          <td className="px-2 py-2.5 text-right align-top tabular-nums text-slate-300">{tk.ticketsAmount}</td>
                          <td className="px-2 py-2.5 align-top text-slate-300">
                            <span className="inline-flex items-center gap-1.5">
                              <span className={clsx('h-2 w-2 shrink-0 rounded-full', BT_STATUS_DOT[tk.status])} />
                              {t(`status.${tk.status}`)}
                            </span>
                            {platform && (
                              <div
                                className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-sidebar-muted"
                                title={
                                  tk.platformStateUpdatedAt
                                    ? t('platformCheckedAt', { time: formatBtDateTime(tk.platformStateUpdatedAt, loc) })
                                    : undefined
                                }
                              >
                                <span className={clsx('h-1.5 w-1.5 rounded-full', BT_PLATFORM_DOT[platform] ?? 'bg-sidebar-muted')} />
                                {t('platformLabel')}: {platformLabel(t, platform)}
                                {platform === 'REDEEMED' && tk.redeemedAt ? ` · ${formatBtDate(tk.redeemedAt.slice(0, 10), loc)}` : ''}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-2 py-2.5 align-top text-slate-300">
                            <div className="tabular-nums">{formatBtDateTime(tk.createdAt, loc)}</div>
                            <div className="max-w-[10rem] truncate text-xs text-sidebar-muted">{tk.createdBy?.name ?? '–'}</div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 text-right align-top">
                            {confirmCancel === tk.id ? (
                              <span className="inline-flex items-center gap-1">
                                <span className="text-xs text-[#F3D19B]">{t('confirmCancel')}</span>
                                <button
                                  type="button"
                                  className={clsx(ROW_BTN, 'text-[#F2B8B8]')}
                                  onClick={() => void invalidate(tk)}
                                >
                                  {t('confirmYes')}
                                </button>
                                <button type="button" className={ROW_BTN} onClick={() => setConfirmCancel(null)}>
                                  {t('confirmNo')}
                                </button>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5">
                                <button
                                  type="button"
                                  className={ROW_BTN}
                                  disabled={!tk.externalId || closed}
                                  onClick={() => setPdfFor(tk)}
                                >
                                  {t('action.pdf')}
                                </button>
                                {canWrite && (
                                  <>
                                    <button
                                      type="button"
                                      className={ROW_BTN}
                                      disabled={!tk.externalId || closed}
                                      onClick={() => setEditing(tk)}
                                    >
                                      {t('action.edit')}
                                    </button>
                                    <button
                                      type="button"
                                      className={ROW_BTN}
                                      disabled={!tk.externalId || closed || cancelling === tk.id}
                                      title={t('action.cancelHint')}
                                      onClick={() => setConfirmCancel(tk.id)}
                                    >
                                      {cancelling === tk.id ? t('action.cancelling') : t('action.cancel')}
                                    </button>
                                  </>
                                )}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {total > PAGE_SIZE && (
              <div className="flex items-center justify-between gap-2 px-4 py-3 text-sm text-sidebar-muted">
                <span>{t('pageOf', { page, pages, total })}</span>
                <span className="inline-flex gap-2">
                  <button
                    type="button"
                    className={CHROME_BTN}
                    disabled={page <= 1}
                    onClick={() => setParams({ page: page > 2 ? String(page - 1) : null })}
                  >
                    {t('prev')}
                  </button>
                  <button
                    type="button"
                    className={CHROME_BTN}
                    disabled={page >= pages}
                    onClick={() => setParams({ page: String(page + 1) })}
                  >
                    {t('next')}
                  </button>
                </span>
              </div>
            )}
          </section>
        </div>
      </AppPageBody>

      {creating && (
        <TicketFormDialog
          onClose={() => setCreating(false)}
          onSaved={refresh}
          onPdf={(tk) => {
            setCreating(false);
            setPdfFor(tk);
          }}
        />
      )}
      {editing && (
        <TicketFormDialog
          ticket={editing}
          onClose={() => setEditing(null)}
          onSaved={(tk) => {
            setNotice({ tone: 'success', text: t('saved', { name: tk.guestName }) });
            refresh();
          }}
        />
      )}
      {pdfFor && <PdfDialog ticket={pdfFor} onClose={() => setPdfFor(null)} />}
      {gate.dialog}
    </div>
  );
}

const KNOWN_PLATFORM = ['CREATED', 'REDEEMED', 'CANCELLED', 'EXPIRED'];

function platformLabel(t: ReturnType<typeof useTranslations>, state: string): string {
  return KNOWN_PLATFORM.includes(state) ? t(`platform.${state}`) : state;
}
