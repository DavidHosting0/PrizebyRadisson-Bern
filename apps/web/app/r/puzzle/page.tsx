'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { intlLocale } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { usePermission } from '@/lib/auth-context';
import { useLocale } from '@/lib/locale-context';
import { AppPageChrome, AppPageBody, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { DraftStateChip } from '@/components/puzzle/PreparedReply';
import {
  PUZZEL_CATEGORIES,
  PUZZEL_LIST_URL_KEY,
  STATUS_DOT,
  apiErrorText,
  formatActivity,
  type DraftState,
  type PuzzelBucket,
  type PuzzelCategory,
  type PuzzelOverview,
  type PuzzelTicketRow,
} from '@/lib/puzzel';

/** Prepared-reply states worth a chip in the list (what someone has to do). */
const LIST_DRAFT_STATES: DraftState[] = ['ready', 'needs_invoice', 'invoice_failed', 'outdated', 'sending', 'send_failed', 'send_unclear'];

const BUCKETS: PuzzelBucket[] = ['active', 'closed', 'other'];
const LIST_LIMIT = 500;
type CategoryFilter = 'all' | 'none' | PuzzelCategory;

const CHROME_BTN =
  'inline-flex items-center gap-1.5 rounded-btn border border-sidebar-border bg-transparent px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:opacity-50';

export default function PuzzelTicketsPage() {
  return (
    <Suspense fallback={null}>
      <PuzzelTicketsView />
    </Suspense>
  );
}

function PuzzelTicketsView() {
  const t = useTranslations('puzzle');
  const tNav = useTranslations('nav');
  const { locale } = useLocale();
  const loc = intlLocale(locale);
  const canSync = usePermission('SETTINGS_WRITE');
  // Without it the list stays visible, but tickets do not open.
  const canOpen = usePermission('PUZZEL_TICKETS_READ');
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const queryClient = useQueryClient();

  const view = params.get('view');
  const bucket: PuzzelBucket = BUCKETS.includes(view as PuzzelBucket) ? (view as PuzzelBucket) : 'active';
  const categoryParam = params.get('category') ?? 'all';
  const category: CategoryFilter =
    categoryParam === 'none' || PUZZEL_CATEGORIES.includes(categoryParam as PuzzelCategory)
      ? (categoryParam as CategoryFilter)
      : 'all';
  const teamId = params.get('team') ?? '';
  const q = params.get('q') ?? '';

  const setParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const currentQs = params.toString();
  useEffect(() => {
    sessionStorage.setItem(PUZZEL_LIST_URL_KEY, currentQs ? `${pathname}?${currentQs}` : pathname);
  }, [pathname, currentQs]);

  const [search, setSearch] = useState(q);
  const paramsRef = useRef(setParams);
  paramsRef.current = setParams;
  useEffect(() => {
    const value = search.trim();
    if (value === q) return;
    const id = setTimeout(() => paramsRef.current({ q: value || null }), 300);
    return () => clearTimeout(id);
  }, [search, q]);

  const overviewQuery = useQuery({
    queryKey: ['puzzle', 'overview'],
    queryFn: () => api<PuzzelOverview>('/puzzle/overview'),
    refetchInterval: (query) => (query.state.data?.syncRunning ? 3000 : 60_000),
  });
  const overview = overviewQuery.data;

  const ticketsQuery = useQuery({
    queryKey: ['puzzle', 'tickets', bucket, teamId, q],
    queryFn: () => {
      const qs = new URLSearchParams({ bucket });
      if (teamId) qs.set('teamId', teamId);
      if (q) qs.set('q', q);
      return api<PuzzelTicketRow[]>(`/puzzle/tickets?${qs.toString()}`);
    },
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });

  const lastFinished = overview?.lastRun?.finishedAt ?? null;
  useEffect(() => {
    if (lastFinished) void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
  }, [lastFinished, queryClient]);

  const syncMut = useMutation({
    mutationFn: () => api('/puzzle/sync', { method: 'POST' }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['puzzle', 'overview'] }),
  });

  const rows = useMemo(() => ticketsQuery.data ?? [], [ticketsQuery.data]);
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: rows.length, none: 0 };
    for (const c of PUZZEL_CATEGORIES) counts[c] = 0;
    for (const r of rows) counts[r.analysis?.category ?? 'none'] += 1;
    return counts;
  }, [rows]);
  const visible = category === 'all' ? rows : rows.filter((r) => (r.analysis?.category ?? 'none') === category);

  const enabledTeams = overview?.teams.filter((tm) => tm.syncEnabled) ?? [];
  const teamLabel = teamId
    ? (overview?.teams.find((tm) => tm.id === teamId)?.name ?? '')
    : enabledTeams.length === 1
      ? enabledTeams[0].name
      : enabledTeams.length > 1
        ? t('teamAll')
        : '';
  const notConnected = Boolean(overview && (!overview.login.email || !overview.login.hasPassword));
  const noTeam = Boolean(overview && !notConnected && enabledTeams.length === 0);
  const lastRun = overview?.lastRun;
  const syncing = Boolean(overview?.syncRunning) || syncMut.isPending;
  const stand = overview?.lastSuccessAt ? t('updatedAt', { time: formatActivity(overview.lastSuccessAt, loc) }) : null;

  const categoryOptions: CategoryFilter[] = [
    'all',
    ...PUZZEL_CATEGORIES,
    ...(categoryCounts.none ? (['none'] as const) : []),
  ];
  const categoryLabel = (c: CategoryFilter) =>
    c === 'all' ? t('categoryAll') : c === 'none' ? t('categoryNone') : t(`category.${c}`);
  const bucketLabel = (b: PuzzelBucket) => t(`view.${b}`);
  const selectBucket = (b: PuzzelBucket) => setParams({ view: b === 'active' ? null : b, category: null });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tNav('puzzleTickets')}
        description={[teamLabel, syncing ? t('syncing') : stand].filter(Boolean).join(' · ') || undefined}
        actions={
          <>
            {canSync && (
              <button type="button" className={CHROME_BTN} disabled={syncing} onClick={() => syncMut.mutate()}>
                <svg
                  viewBox="0 0 24 24"
                  className={clsx('h-4 w-4', syncing && 'animate-spin')}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden
                >
                  <path
                    d="M20 11a8.1 8.1 0 0 0-15.5-2M4 5v4h4M4 13a8.1 8.1 0 0 0 15.5 2M20 19v-4h-4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="hidden sm:inline">{t('syncNow')}</span>
              </button>
            )}
            <AppChromeTools />
          </>
        }
      />
      <AppPageBody>
        <div className="flex min-h-full flex-col lg:flex-row">
          <aside className="hidden w-52 shrink-0 border-r border-sidebar-border bg-[#161f2c] px-3 py-4 text-sm lg:block">
            <RailTitle>{t('viewsTitle')}</RailTitle>
            {BUCKETS.map((b) => (
              <RailItem
                key={b}
                active={bucket === b}
                label={bucketLabel(b)}
                hint={b === 'closed' && overview ? t('closedHint', { days: overview.settings.closedDays }) : undefined}
                count={overview?.counts[b]}
                onClick={() => selectBucket(b)}
              />
            ))}
            <RailTitle className="mt-5">{t('categoryTitle')}</RailTitle>
            {categoryOptions.map((c) => (
              <RailItem
                key={c}
                active={category === c}
                label={categoryLabel(c)}
                count={categoryCounts[c]}
                onClick={() => setParams({ category: c === 'all' ? null : c })}
              />
            ))}
            {enabledTeams.length > 1 && (
              <>
                <RailTitle className="mt-5">{t('teamTitle')}</RailTitle>
                <select
                  value={teamId}
                  onChange={(e) => setParams({ team: e.target.value || null })}
                  className={clsx(APP_DARK_INPUT, 'w-full py-1.5')}
                >
                  <option value="">{t('teamAll')}</option>
                  {enabledTeams.map((tm) => (
                    <option key={tm.id} value={tm.id}>
                      {tm.name}
                    </option>
                  ))}
                </select>
              </>
            )}
          </aside>

          <section className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 border-b border-sidebar-border px-4 py-3">
              <div className="flex overflow-hidden rounded-btn border border-sidebar-border text-sm lg:hidden">
                {BUCKETS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => selectBucket(b)}
                    className={clsx('px-3 py-1.5', bucket === b ? 'bg-sidebar-hover text-white' : 'text-sidebar-muted')}
                  >
                    {bucketLabel(b)}
                    {overview ? ` ${overview.counts[b]}` : ''}
                  </button>
                ))}
              </div>
              <select
                value={category}
                onChange={(e) => setParams({ category: e.target.value === 'all' ? null : e.target.value })}
                className={clsx(APP_DARK_INPUT, 'py-1.5 lg:hidden')}
                aria-label={t('categoryTitle')}
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {categoryLabel(c)} ({categoryCounts[c]})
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
            </div>

            {notConnected && <Notice tone="info">{t('notConnected')}</Notice>}
            {noTeam && <Notice tone="info">{t('noTeam')}</Notice>}
            {lastRun?.status === 'FAILED' && !syncing && (
              <Notice tone="warn">
                {t('lastSyncFailed', { time: formatActivity(lastRun.finishedAt ?? lastRun.startedAt, loc) })}
              </Notice>
            )}
            {syncMut.isError && <Notice tone="warn">{apiErrorText(syncMut.error, t('actionFailed'))}</Notice>}

            {ticketsQuery.isError ? (
              <p className="px-4 py-8 text-sm text-[#E08A8A]">{t('loadError')}</p>
            ) : ticketsQuery.isLoading ? (
              <p className="px-4 py-8 text-sm text-sidebar-muted">{t('loading')}</p>
            ) : visible.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-sidebar-muted">{q ? t('emptySearch') : t('empty')}</p>
            ) : (
              <table className="w-full table-fixed border-collapse text-sm">
                <thead>
                  <tr className="border-b border-sidebar-border bg-[#1A2332] text-left text-xs text-sidebar-muted">
                    <th className="w-24 px-4 py-2 font-normal">{t('col.number')}</th>
                    <th className="px-2 py-2 font-normal">{t('col.subject')}</th>
                    <th className="hidden w-40 px-2 py-2 font-normal xl:table-cell">{t('col.category')}</th>
                    <th className="hidden w-32 px-2 py-2 font-normal md:table-cell">{t('col.status')}</th>
                    <th className="w-28 px-4 py-2 text-right font-normal">{t('col.activity')}</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => {
                    const href = `/r/puzzle/${r.id}`;
                    const overdue = r.slaOverdue && ['OPEN', 'PENDING', 'ON_HOLD'].includes(r.status);
                    const secondary = [r.fromText, r.assignedName].filter(Boolean).join(' · ');
                    return (
                      <tr
                        key={r.id}
                        onClick={canOpen ? () => router.push(href) : undefined}
                        className={clsx('border-b border-[#222d3d]', canOpen && 'cursor-pointer hover:bg-sidebar-hover/50')}
                      >
                        <td className="px-4 py-2.5 align-top tabular-nums text-slate-300">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className={clsx('h-1.5 w-1.5 shrink-0 rounded-full', r.unread ? 'bg-action' : 'bg-transparent')}
                              title={r.unread ? t('unread') : undefined}
                            />
                            {r.reference}
                          </span>
                        </td>
                        <td className="min-w-0 px-2 py-2.5 align-top">
                          <div className="flex min-w-0 items-center gap-2">
                            <Link
                              href={href}
                              onClick={(e) => e.stopPropagation()}
                              className={clsx('min-w-0 truncate text-slate-100 hover:underline', r.unread && 'font-semibold')}
                            >
                              {r.subject}
                            </Link>
                            {r.draftState && LIST_DRAFT_STATES.includes(r.draftState) && (
                              <DraftStateChip state={r.draftState} className="shrink-0" />
                            )}
                          </div>
                          <div className="truncate text-xs text-sidebar-muted">
                            {overdue && (
                              <span className="text-[#E08A8A]">
                                {t('overdue')}
                                {secondary ? ' · ' : r.analysis ? <span className="xl:hidden"> · </span> : null}
                              </span>
                            )}
                            {r.analysis && (
                              <span className="xl:hidden">
                                {t(`category.${r.analysis.category}`)}
                                {secondary ? ' · ' : ''}
                              </span>
                            )}
                            {secondary}
                          </div>
                        </td>
                        <td className="hidden truncate px-2 py-2.5 align-top text-slate-300 xl:table-cell">
                          {r.analysis ? t(`category.${r.analysis.category}`) : <span className="text-sidebar-muted">–</span>}
                        </td>
                        <td className="hidden px-2 py-2.5 align-top text-slate-300 md:table-cell">
                          <span className="inline-flex items-center gap-1.5">
                            <span className={clsx('h-2 w-2 shrink-0 rounded-full', STATUS_DOT[r.status])} />
                            {t(`status.${r.status}`)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right align-top tabular-nums text-slate-300">
                          {formatActivity(r.lastActivityAt, loc)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {rows.length >= LIST_LIMIT && (
              <p className="px-4 py-3 text-xs text-sidebar-muted">{t('limitNote', { count: LIST_LIMIT })}</p>
            )}
          </section>
        </div>
      </AppPageBody>
    </div>
  );
}

function RailTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={clsx('mb-1.5 px-2 text-xs text-sidebar-muted', className)}>{children}</p>;
}

function RailItem({
  active,
  label,
  hint,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  hint?: string;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'flex w-full items-baseline justify-between gap-2 rounded-md px-2 py-1.5 text-left',
        active ? 'bg-sidebar-hover text-white' : 'text-slate-300 hover:bg-white/5',
      )}
    >
      <span className="min-w-0">
        <span className="block truncate">{label}</span>
        {hint && <span className="block text-xs text-sidebar-muted">{hint}</span>}
      </span>
      {count !== undefined && <span className="tabular-nums text-sidebar-muted">{count}</span>}
    </button>
  );
}

function Notice({ tone, children }: { tone: 'info' | 'warn'; children: React.ReactNode }) {
  return (
    <p
      className={clsx(
        'border-b px-4 py-2.5 text-sm',
        tone === 'warn'
          ? 'border-warning/30 bg-warning/10 text-[#F3D19B]'
          : 'border-sidebar-border bg-sidebar-hover/40 text-slate-300',
      )}
    >
      {children}
    </p>
  );
}
