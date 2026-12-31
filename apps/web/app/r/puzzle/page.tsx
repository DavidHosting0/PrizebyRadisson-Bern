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
import { FilterMenu } from '@/components/puzzle/FilterMenu';
import { NotSent } from '@/components/puzzle/SendRow';
import { CHROME_BTN, LINK_BTN, SEND_ROW_BTN, WorkChip } from '@/components/puzzle/ui';
import { useOutbox } from '@/components/puzzle/usePuzzelTicket';
import {
  PUZZEL_HOTEL_KEY,
  PUZZEL_LIST_URL_KEY,
  STATUS_DOT,
  apiErrorText,
  bucketOf,
  formatActivity,
  type PuzzelBucket,
  type PuzzelHotel,
  type PuzzelOverview,
  type PuzzelTicketRow,
  extraTopics,
} from '@/lib/puzzel';
import { FILTER_KEYS, SORTS, filterOptions, filterRows, filterTotal, filtersFrom, sortFrom, sortRows, workStateOf, type FilterKey } from '@/lib/puzzel-filters';
import { ACTIVE_STATUSES, PUZZEL_LIST_IDS_KEY, PUZZEL_SEND_ROW_KEY, rowHref } from '@/lib/puzzel-review';

const BUCKETS: PuzzelBucket[] = ['active', 'closed', 'other'];
const LIST_LIMIT = 500;
const NO_FILTERS: Record<string, null> = Object.fromEntries(FILTER_KEYS.map((key) => [key, null]));
/** "work" has its own buttons; these are menus. */
const MENU_KEYS = FILTER_KEYS.filter((key) => key !== 'work');

/** One grid for the head and every row, so the columns line up. */
const ROW_GRID =
  'grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 px-4 md:grid-cols-[10rem_minmax(0,1fr)_11.5rem_6rem] md:px-5 xl:grid-cols-[10.5rem_minmax(0,1fr)_10rem_11.5rem_6rem] 2xl:grid-cols-[13rem_minmax(0,1fr)_13rem_13rem_7rem] 2xl:gap-x-6';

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
  const canWrite = usePermission('PUZZEL_TICKETS_WRITE') && canOpen;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const queryClient = useQueryClient();

  const view = params.get('view');
  const bucket: PuzzelBucket = BUCKETS.includes(view as PuzzelBucket) ? (view as PuzzelBucket) : 'active';
  const filters = useMemo(() => filtersFrom(params), [params]);
  const filterCount = Object.keys(filters).length;
  const sort = sortFrom(params.get('sort'));
  const teamParam = params.get('team') ?? '';
  const q = params.get('q') ?? '';
  // A search looks at all tickets, whatever view was open; "in" narrows its hits down to one view.
  const searching = q !== '';
  const hitsIn = BUCKETS.find((b) => b === params.get('in')) ?? 'all';
  // The hotel chosen last time; this view renders only in the browser (useSearchParams).
  const [storedTeam, setStoredTeam] = useState(() => {
    try {
      return localStorage.getItem(PUZZEL_HOTEL_KEY) ?? '';
    } catch {
      return '';
    }
  });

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
    const id = setTimeout(() => paramsRef.current(value ? { q: value } : { q: null, in: null }), 300);
    return () => clearTimeout(id);
  }, [search, q]);

  const overviewQuery = useQuery({
    queryKey: ['puzzle', 'overview'],
    queryFn: () => api<PuzzelOverview>('/puzzle/overview'),
    refetchInterval: (query) => (query.state.data?.syncRunning ? 3000 : 60_000),
  });
  const overview = overviewQuery.data;

  // Hotel = Puzzel team. The link's choice first, then the last one; once the
  // overview is there, only a hotel this user may see (else the first, Bern).
  const hotels = overview?.hotels;
  const requestedTeam = teamParam || storedTeam;
  const hotel = hotels ? (hotels.find((h) => h.teamId === requestedTeam) ?? hotels[0]) : undefined;
  const teamId = hotels ? (hotel?.teamId ?? '') : requestedTeam;
  // Without a team the API lists the home hotel: same request before and after the overview.
  const listTeam = hotel?.home ? '' : teamId;

  const ticketsQuery = useQuery({
    queryKey: ['puzzle', 'tickets', searching ? 'all' : bucket, listTeam, q],
    queryFn: () => {
      const qs = new URLSearchParams({ bucket: searching ? 'all' : bucket });
      if (listTeam) qs.set('teamId', listTeam);
      if (q) qs.set('q', q);
      return api<PuzzelTicketRow[]>(`/puzzle/tickets?${qs.toString()}`);
    },
    // Another hotel than the home one waits for the overview: it may no longer be allowed.
    enabled: !requestedTeam || Boolean(overview) || overviewQuery.isError,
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

  const loaded = useMemo(() => ticketsQuery.data ?? [], [ticketsQuery.data]);
  const rows = useMemo(
    () => (searching && hitsIn !== 'all' ? loaded.filter((r) => bucketOf(r.status) === hitsIn) : loaded),
    [loaded, searching, hitsIn],
  );
  const visible = useMemo(() => sortRows(filterRows(rows, filters), sort), [rows, filters, sort]);

  // "Next ticket" after sending goes down this list. Not while it loads: that would empty it.
  const listLoaded = ticketsQuery.isSuccess && !ticketsQuery.isPlaceholderData;
  useEffect(() => {
    if (listLoaded) sessionStorage.setItem(PUZZEL_LIST_IDS_KEY, JSON.stringify(visible.map((r) => r.id)));
  }, [visible, listLoaded]);

  // The prepared replies of this list, in its order and with its filters, to send one after the other.
  const sendRow = useMemo(() => visible.filter((r) => ACTIVE_STATUSES.includes(r.status) && workStateOf(r) === 'answer').map((r) => r.id), [visible]);
  const sendingOff = canWrite && overview?.permissions?.enabled === false;
  const startRow = () => {
    sessionStorage.setItem(PUZZEL_SEND_ROW_KEY, JSON.stringify(sendRow));
    router.push(rowHref(sendRow[0]));
  };
  const outbox = useOutbox(canOpen);

  const enabledTeams = overview?.teams.filter((tm) => tm.syncEnabled) ?? [];
  const teamLabel = hotel?.label ?? (teamId ? (overview?.teams.find((tm) => tm.id === teamId)?.name ?? '') : '');
  // The counts on the tabs are the chosen hotel's.
  const bucketCounts = hotel?.counts ?? overview?.counts;
  const notConnected = Boolean(overview && (!overview.login.email || !overview.login.hasPassword));
  const noTeam = Boolean(overview && !notConnected && (hotels ? hotels.length === 0 : enabledTeams.length === 0));

  const selectHotel = (h: PuzzelHotel) => {
    // The home hotel is the default: nothing to remember, nothing in the link.
    const remembered = h.home ? '' : h.teamId;
    try {
      if (remembered) localStorage.setItem(PUZZEL_HOTEL_KEY, remembered);
      else localStorage.removeItem(PUZZEL_HOTEL_KEY);
    } catch {
      /* private mode: the link still carries it */
    }
    setStoredTeam(remembered);
    setParams({ team: remembered || null, ...NO_FILTERS });
  };
  const lastRun = overview?.lastRun;
  const syncing = Boolean(overview?.syncRunning) || syncMut.isPending;
  const stand = overview?.lastSuccessAt ? t('updatedAt', { time: formatActivity(overview.lastSuccessAt, loc) }) : null;

  const filterTitle: Record<FilterKey, string> = {
    work: t('work.title'),
    category: t('categoryTitle'),
    urgency: t('detail.urgency'),
    reservation: t('detail.reservation'),
    topic: t('filter.topic'),
  };
  const filterLabel = (key: FilterKey, value: string) =>
    key === 'category' && value === 'none' ? t('categoryNone') : t(key === 'reservation' ? `filter.reservation.${value}` : `${key}.${value}`);
  const menus = MENU_KEYS.map((key) => ({ key, options: filterOptions(rows, filters, key), total: filterTotal(rows, filters, key) })).filter((f) => f.options.length > 0);
  // Whose turn it is says nothing about tickets that are done.
  const workOptions = bucket === 'active' || searching ? filterOptions(rows, filters, 'work') : [];

  // The views, or during a search where its hits are.
  const views = (searching ? (['all', ...BUCKETS] as const) : BUCKETS)
    .map((value) => ({
      value,
      label: value === 'all' ? t('categoryAll') : t(`view.${value}`),
      hint: value === 'closed' && !searching && overview ? t('closedHint', { days: overview.settings.closedDays }) : undefined,
      count: !searching ? bucketCounts?.[value as PuzzelBucket] : value === 'all' ? loaded.length : loaded.filter((r) => bucketOf(r.status) === value).length,
      active: value === (searching ? hitsIn : bucket),
      select: () => setParams(searching ? { in: value === 'all' ? null : value } : { view: value === 'active' ? null : value, ...NO_FILTERS }),
    }))
    // "Unclear" is an exception; it takes no room while there is none.
    .filter((v) => v.value !== 'other' || v.active || !!v.count);

  const resetFilters = (
    <button type="button" className="px-1 text-[13px] text-[#85B7EB] hover:underline" onClick={() => setParams(NO_FILTERS)}>
      {t('filter.reset')}
    </button>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tNav('puzzleTickets')}
        description={[teamLabel, syncing ? t('syncing') : stand, outbox?.sentToday ? t('row.sentToday', { count: outbox.sentToday }) : null].filter(Boolean).join(' · ') || undefined}
        actions={
          <>
            {canSync && (
              <button type="button" className={CHROME_BTN} disabled={syncing} onClick={() => syncMut.mutate()}>
                <svg viewBox="0 0 24 24" className={clsx('h-4 w-4', syncing && 'animate-spin')} fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                  <path d="M20 11a8.1 8.1 0 0 0-15.5-2M4 5v4h4M4 13a8.1 8.1 0 0 0 15.5 2M20 19v-4h-4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="hidden sm:inline">{t('syncNow')}</span>
              </button>
            )}
            <AppChromeTools />
            {canWrite && sendRow.length > 0 && (
              <button type="button" className={SEND_ROW_BTN} disabled={sendingOff} title={sendingOff ? t('sendingOff') : t('row.hint')} onClick={startRow}>
                {t('row.start')}
                <span className="rounded bg-white/20 px-1.5 text-[13px] tabular-nums leading-5">{sendRow.length}</span>
              </button>
            )}
          </>
        }
      />
      <AppPageBody>
        {/* Stays in sight while the list scrolls. */}
        <div className="z-20 border-b border-sidebar-border bg-[#161f2c] md:sticky md:top-0">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 pt-3 md:px-5">
            <div role="group" aria-label={searching ? t('hitsTitle') : t('viewsTitle')} className="flex items-center gap-5 self-stretch">
              {views.map((v) => (
                <button
                  key={v.value}
                  type="button"
                  aria-pressed={v.active}
                  title={v.hint}
                  onClick={v.select}
                  className={clsx(
                    '-mb-px inline-flex items-baseline gap-1.5 border-b-2 pb-2.5 pt-1.5 text-sm transition-colors',
                    v.active ? 'border-[#85B7EB] font-medium text-white' : 'border-transparent text-sidebar-muted hover:text-slate-200',
                  )}
                >
                  {v.label}
                  {v.count !== undefined && <span className="text-xs font-normal tabular-nums text-sidebar-muted">{v.count}</span>}
                </button>
              ))}
            </div>
            <div className="mb-3 flex min-w-0 flex-1 basis-72 items-center justify-end gap-3">
              {hotels && hotels.length > 1 && <HotelSwitch hotels={hotels} selected={teamId} label={t('hotelTitle')} onSelect={selectHotel} />}
              <div className="relative min-w-0 flex-1 lg:max-w-md">
                <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sidebar-muted" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="M16 16l4.5 4.5" strokeLinecap="round" />
                </svg>
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('searchPlaceholder')}
                  aria-label={t('searchPlaceholder')}
                  className={clsx(APP_DARK_INPUT, 'w-full py-2 pl-9')}
                />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-sidebar-border/60 px-4 py-2.5 md:px-5">
            {workOptions.length > 0 && (
              <div role="group" aria-label={filterTitle.work} className="mr-1 flex flex-wrap items-center gap-2 border-sidebar-border md:border-r md:pr-3">
                {workOptions.map((o) => {
                  const active = filters.work === o.value;
                  return (
                    <button
                      key={o.value}
                      type="button"
                      aria-pressed={active}
                      // A second click takes the filter away again.
                      onClick={() => setParams({ work: active ? null : o.value })}
                      className={clsx(
                        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-btn border px-2.5 py-1.5 text-[13px] transition-colors',
                        active ? 'border-[#3B6FA0]/70 bg-[#3B6FA0]/20 text-white' : 'border-sidebar-border text-slate-300 hover:bg-white/5',
                      )}
                    >
                      {t(`work.${o.value}`)}
                      <span className="tabular-nums text-sidebar-muted">{o.count}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {menus.map(({ key, options, total }) => (
              <FilterMenu
                key={key}
                label={filterTitle[key]}
                value={filters[key] ?? ''}
                options={options.map((o) => ({ ...o, label: filterLabel(key, o.value) }))}
                all={{ label: t('categoryAll'), count: total }}
                onSelect={(value) => setParams({ [key]: value })}
              />
            ))}
            {filterCount > 0 && resetFilters}
            <div className="ml-auto">
              <FilterMenu
                label={t('sort.title')}
                value={sort}
                options={SORTS.map((s) => ({ value: s, label: t(`sort.${s}`) }))}
                onSelect={(value) => setParams({ sort: value === 'newest' ? null : value })}
                align="right"
              />
            </div>
          </div>
        </div>

        {!!outbox?.problems.length && (
          <Notice tone="warn">
            <NotSent problems={outbox.problems} className="mr-4" />
          </Notice>
        )}
        {sendingOff && <Notice tone="info">{t('sendingOff')}</Notice>}
        {overview && !canOpen && <Notice tone="info">{t('detail.noAccess')}</Notice>}
        {overview?.stale && !notConnected && !syncing && lastRun?.status !== 'FAILED' && <Notice tone="warn">{t(`stale.${overview.stale}`)}</Notice>}
        {overview?.aiStopped && <Notice tone="warn">{t('aiStopped')}</Notice>}
        {notConnected && <Notice tone="info">{t('notConnected')}</Notice>}
        {noTeam && <Notice tone="info">{t('noTeam')}</Notice>}
        {lastRun?.status === 'FAILED' && !syncing && (
          <Notice tone="warn">{t('lastSyncFailed', { time: formatActivity(lastRun.finishedAt ?? lastRun.startedAt, loc) })}</Notice>
        )}
        {syncMut.isError && <Notice tone="warn">{apiErrorText(syncMut.error, t('actionFailed'))}</Notice>}

        {/* A list that was there stays while the server is away for a moment. */}
        {ticketsQuery.isError && ticketsQuery.data && (
          <Notice tone="warn">
            {t('loadError')}{' '}
            <button type="button" className={LINK_BTN} onClick={() => void ticketsQuery.refetch()}>
              {t('draft.retryInvoice')}
            </button>
          </Notice>
        )}
        {ticketsQuery.isError && !ticketsQuery.data ? (
          <p className="px-5 py-8 text-sm text-[#E08A8A]">
            {apiErrorText(ticketsQuery.error, t('loadError'))}{' '}
            <button type="button" className={LINK_BTN} onClick={() => void ticketsQuery.refetch()}>
              {t('draft.retryInvoice')}
            </button>
          </p>
        ) : ticketsQuery.isPending ? (
          <p className="px-5 py-8 text-sm text-sidebar-muted">{t('loading')}</p>
        ) : visible.length === 0 ? (
          <div className="px-5 py-14 text-center text-sm text-sidebar-muted">
            <p>{rows.length > 0 ? t('filter.empty') : searching ? t('emptySearch') : t('empty')}</p>
            {rows.length > 0 && <div className="mt-2">{resetFilters}</div>}
          </div>
        ) : (
          <div role="table" aria-label={tNav('puzzleTickets')}>
            <div role="row" className={clsx(ROW_GRID, 'hidden border-b border-sidebar-border/60 py-2 text-xs text-sidebar-muted md:grid')}>
              <span role="columnheader" className="pl-4">
                {t('col.from')}
              </span>
              <span role="columnheader">{t('col.subject')}</span>
              <span role="columnheader" className="hidden xl:block">
                {t('col.category')}
              </span>
              <span role="columnheader">{t('work.title')}</span>
              <span role="columnheader" className="text-right">
                {t('col.activity')}
              </span>
            </div>
            {visible.map((r) => (
              <TicketRow key={r.id} row={r} loc={loc} canOpen={canOpen} />
            ))}
          </div>
        )}
        {loaded.length >= LIST_LIMIT && (
          <p className="px-5 py-3 text-xs text-sidebar-muted">{t(searching ? 'limitNoteSearch' : 'limitNote', { count: LIST_LIMIT })}</p>
        )}
      </AppPageBody>
    </div>
  );
}

/** One ticket. The whole row is the link, so a click anywhere, or Tab and Enter, opens it. */
function TicketRow({ row: r, loc, canOpen }: { row: PuzzelTicketRow; loc: string; canOpen: boolean }) {
  const t = useTranslations('puzzle');
  const active = ACTIVE_STATUSES.includes(r.status);
  const overdue = r.slaOverdue && active;
  const urgency = r.analysis?.details?.urgency;
  const urgent = urgency === 'critical' || urgency === 'high';
  const topic = r.analysis && extraTopics(r.analysis.category, r.analysis.details?.topics)[0];
  const name = r.fromText || '–';

  const cells = (
    <>
      <span role="cell" className="flex min-w-0 items-start gap-2 md:block">
        <span className="flex min-w-0 items-center gap-2">
          <span className={clsx('h-2 w-2 shrink-0 rounded-full', r.unread ? 'bg-[#85B7EB]' : 'bg-transparent')} title={r.unread ? t('unread') : undefined} />
          <span className={clsx('truncate text-sm', r.unread ? 'font-semibold text-white' : 'text-slate-200')}>{name}</span>
        </span>
        <span className="shrink-0 pt-0.5 text-xs tabular-nums text-sidebar-muted md:mt-0.5 md:block md:pl-4 md:pt-0">#{r.reference}</span>
      </span>
      <span role="cell" className="order-3 col-span-2 min-w-0 pl-4 pt-1 md:order-none md:col-span-1 md:p-0">
        <span className={clsx('block truncate text-sm', r.unread ? 'font-semibold text-white' : 'text-slate-100')}>{r.subject}</span>
        {r.analysis?.summary && (
          <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-slate-400" title={r.analysis.summary}>
            {r.analysis.summary}
          </span>
        )}
      </span>
      <span role="cell" className="hidden min-w-0 text-[13px] text-slate-300 xl:block">
        {r.analysis ? (
          <>
            <span className="block truncate">{t(`category.${r.analysis.category}`)}</span>
            {topic && <span className="mt-0.5 block truncate text-xs text-sidebar-muted">{t(`topic.${topic}`)}</span>}
          </>
        ) : (
          <span className="text-sidebar-muted">–</span>
        )}
      </span>
      <span role="cell" className="order-4 col-span-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 pl-4 pt-2 md:order-none md:col-span-1 md:block md:p-0">
        <WorkChip row={r} />
        <span className="flex items-center gap-1.5 text-xs text-sidebar-muted md:mt-1">
          <span className={clsx('h-1.5 w-1.5 shrink-0 rounded-full', STATUS_DOT[r.status])} />
          <span className="truncate">{[t(`status.${r.status}`), r.assignedName].filter(Boolean).join(' · ')}</span>
        </span>
      </span>
      <span role="cell" className="text-right text-xs tabular-nums text-sidebar-muted md:text-[13px]">
        <span className="block whitespace-nowrap">{formatActivity(r.lastActivityAt, loc)}</span>
        {overdue ? (
          <span className="mt-0.5 block text-xs text-[#E08A8A]">{t('detail.overdue')}</span>
        ) : (
          active && r.respondBy && <span className="mt-0.5 block text-xs">{t('dueAt', { time: formatActivity(r.respondBy, loc) })}</span>
        )}
        {urgent && <span className={clsx('mt-0.5 block text-xs', urgency === 'critical' ? 'text-[#E08A8A]' : 'text-[#F3D19B]')}>{t(`urgency.${urgency}`)}</span>}
      </span>
    </>
  );
  const className = clsx(ROW_GRID, 'items-start border-b border-[#222d3d] py-3');
  return canOpen ? (
    <Link role="row" href={`/r/puzzle/${r.id}`} className={clsx(className, 'transition-colors hover:bg-sidebar-hover/50 focus-visible:bg-sidebar-hover/60 focus-visible:outline-none')}>
      {cells}
    </Link>
  ) : (
    <div role="row" className={className}>
      {cells}
    </div>
  );
}

/** Bern | Hamburg-City: which hotel's Puzzel tickets the list shows, with its open tickets. */
function HotelSwitch({
  hotels,
  selected,
  label,
  onSelect,
}: {
  hotels: PuzzelHotel[];
  selected: string;
  label: string;
  onSelect: (hotel: PuzzelHotel) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex shrink-0 overflow-hidden rounded-btn border border-sidebar-border text-sm">
      {hotels.map((h) => {
        const active = h.teamId === selected;
        return (
          <button
            key={h.teamId}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => !active && onSelect(h)}
            className={clsx('inline-flex items-baseline gap-1.5 whitespace-nowrap px-3 py-2', active ? 'bg-sidebar-hover text-white' : 'text-slate-300 hover:bg-white/5')}
          >
            {h.label}
            <span className="text-xs tabular-nums text-sidebar-muted">{h.counts.active}</span>
          </button>
        );
      })}
    </div>
  );
}

function Notice({ tone, children }: { tone: 'info' | 'warn'; children: React.ReactNode }) {
  return (
    <p
      className={clsx(
        'border-b px-5 py-2.5 text-sm',
        tone === 'warn' ? 'border-warning/30 bg-warning/10 text-[#F3D19B]' : 'border-sidebar-border bg-sidebar-hover/40 text-slate-300',
      )}
    >
      {children}
    </p>
  );
}
