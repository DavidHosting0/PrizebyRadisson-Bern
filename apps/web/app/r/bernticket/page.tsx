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
import { BT_BTN_PRIMARY, BT_BTN_SECONDARY, BtAlert, BtDialog, useTwoFactorGate } from '@/components/bernticket/BtDialog';
import { PdfDialog } from '@/components/bernticket/PdfDialog';
import { TicketFormDialog } from '@/components/bernticket/TicketFormDialog';
import {
  BT_CODE_PILL,
  BT_CODE_PILL_CLOSED,
  BT_PLATFORM_CHIP,
  BT_STATUS_CHIP,
  BT_STATUS_DOT,
} from '@/components/bernticket/status-colors';
import {
  BT_STATUSES,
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
  const [confirmCancel, setConfirmCancel] = useState<BernTicketDto | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyCode = (tk: BernTicketDto) => {
    if (!tk.activationCode) return;
    void navigator.clipboard?.writeText(tk.activationCode).then(() => {
      setCopiedId(tk.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === tk.id ? null : cur)), 1500);
    });
  };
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
                    <tr className="border-b border-sidebar-border bg-[#1A2332] text-left text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">
                      <th className="px-4 py-2.5">{t('col.guest')}</th>
                      <th className="px-2 py-2.5">{t('col.activationCode')}</th>
                      <th className="px-2 py-2.5">{t('col.valid')}</th>
                      <th className="px-2 py-2.5 text-center">{t('col.persons')}</th>
                      <th className="px-2 py-2.5">{t('col.status')}</th>
                      <th className="px-2 py-2.5">{t('col.created')}</th>
                      <th className="px-4 py-2.5 text-right">
                        <span className="sr-only">{t('col.actions')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((tk) => {
                      const closed = isTicketClosed(tk);
                      const platform = tk.platformState;
                      return (
                        <tr
                          key={tk.id}
                          className={clsx(
                            'border-b border-[#222d3d] transition-colors odd:bg-white/[0.015] hover:bg-white/[0.04]',
                            closed && 'text-sidebar-muted',
                          )}
                        >
                          <td className="py-3 pl-4 pr-2 align-middle">
                            <div
                              className={clsx(
                                'max-w-[15rem] truncate text-[15px] font-medium',
                                closed ? 'text-sidebar-muted' : 'text-white',
                              )}
                              title={tk.guestName}
                            >
                              {tk.guestName}
                            </div>
                            <div className="mt-0.5 max-w-[15rem] truncate text-xs tabular-nums text-sidebar-muted">
                              {[tk.bookingNumber, tk.otaNumber].filter(Boolean).join(' · ') || '–'}
                            </div>
                          </td>
                          <td className="px-2 py-3 align-middle">
                            {tk.activationCode ? (
                              <button
                                type="button"
                                onClick={() => copyCode(tk)}
                                title={t('copyCode')}
                                className={closed ? BT_CODE_PILL_CLOSED : BT_CODE_PILL}
                              >
                                {copiedId === tk.id ? t('copied') : tk.activationCode}
                              </button>
                            ) : (
                              <span className="text-sidebar-muted">–</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-2 py-3 align-middle tabular-nums text-slate-200">
                            {formatBtDate(tk.validFrom, loc, true)}
                            <span className="px-1 text-sidebar-muted">→</span>
                            {formatBtDate(tk.validTo, loc, true)}
                          </td>
                          <td className="px-2 py-3 text-center align-middle">
                            <span className="inline-flex min-w-[2rem] items-center justify-center gap-1 rounded-full bg-white/5 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-200">
                              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-sidebar-muted" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                                <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" strokeLinecap="round" />
                              </svg>
                              {tk.ticketsAmount}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-2 py-3 align-middle">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={clsx(
                                  'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
                                  BT_STATUS_CHIP[tk.status],
                                )}
                              >
                                <span className={clsx('h-1.5 w-1.5 rounded-full', BT_STATUS_DOT[tk.status])} />
                                {t(`status.${tk.status}`)}
                              </span>
                              {platform && (
                                <span
                                  className={clsx(
                                    'inline-flex items-center rounded-full px-2 py-0.5 text-xs',
                                    BT_PLATFORM_CHIP[platform] ?? 'bg-white/5 text-slate-300',
                                  )}
                                  title={
                                    tk.platformStateUpdatedAt
                                      ? t('platformCheckedAt', { time: formatBtDateTime(tk.platformStateUpdatedAt, loc) })
                                      : undefined
                                  }
                                >
                                  {t('platformLabel')}: {platformLabel(t, platform)}
                                  {platform === 'REDEEMED' && tk.redeemedAt
                                    ? ` · ${formatBtDate(tk.redeemedAt.slice(0, 10), loc, true)}`
                                    : ''}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-2 py-3 align-middle">
                            <div className="tabular-nums text-slate-200">{formatBtDateTime(tk.createdAt, loc, true)}</div>
                            <div className="mt-0.5 max-w-[10rem] truncate text-xs text-sidebar-muted">{tk.createdBy?.name ?? '–'}</div>
                          </td>
                          <td className="whitespace-nowrap py-3 pl-2 pr-4 text-right align-middle">
                            <span className="inline-flex items-center gap-0.5">
                                <RowIcon
                                  label={t('action.pdf')}
                                  disabled={!tk.externalId || closed}
                                  onClick={() => setPdfFor(tk)}
                                  path="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"
                                />
                                {canWrite && (
                                  <>
                                    <RowIcon
                                      label={t('action.edit')}
                                      disabled={!tk.externalId || closed}
                                      onClick={() => setEditing(tk)}
                                      path="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"
                                    />
                                    <RowIcon
                                      label={cancelling === tk.id ? t('action.cancelling') : t('action.cancelHint')}
                                      disabled={!tk.externalId || closed || cancelling === tk.id}
                                      onClick={() => setConfirmCancel(tk)}
                                      path="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8"
                                      danger
                                    />
                                  </>
                                )}
                            </span>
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
      {confirmCancel && (
        <BtDialog
          title={t('confirmCancel')}
          subtitle={confirmCancel.guestName}
          onClose={() => setConfirmCancel(null)}
          width="max-w-sm"
          footer={
            <>
              <button type="button" className={BT_BTN_SECONDARY} onClick={() => setConfirmCancel(null)}>
                {t('confirmNo')}
              </button>
              <button
                type="button"
                className={clsx(BT_BTN_PRIMARY, '!bg-[#B4474B] hover:!bg-[#9E3D41]')}
                onClick={() => void invalidate(confirmCancel)}
              >
                {t('confirmYes')}
              </button>
            </>
          }
        >
          <p className="text-sm text-slate-300">{t('action.cancelHint')}.</p>
        </BtDialog>
      )}
      {gate.dialog}
    </div>
  );
}

/** Compact row action; the label is the tooltip and the accessible name. */
function RowIcon({
  label,
  path,
  onClick,
  disabled,
  danger,
}: {
  label: string;
  path: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        'rounded-md p-1.5 text-slate-300 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30',
        danger ? 'hover:text-[#F2B8B8]' : 'hover:text-white',
      )}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
        <path d={path} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

const KNOWN_PLATFORM = ['CREATED', 'REDEEMED', 'CANCELLED', 'EXPIRED'];

function platformLabel(t: ReturnType<typeof useTranslations>, state: string): string {
  return KNOWN_PLATFORM.includes(state) ? t(`platform.${state}`) : state;
}
