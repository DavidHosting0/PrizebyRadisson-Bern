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
  PUZZEL_HOTEL_KEY,
  PUZZEL_LIST_URL_KEY,
  STATUS_DOT,
  apiErrorText,
  bucketOf,
  formatActivity,
  type DraftState,
  type ListReservationStatus,
  type PuzzelBucket,
  type PuzzelHotel,
  type PuzzelOverview,
  type PuzzelTicketRow,
  extraTopics,
} from '@/lib/puzzel';
import { FILTER_KEYS, filterOptions, filterRows, filterTotal, filtersFrom, type FilterKey } from '@/lib/puzzel-filters';

/** Prepared-reply states worth a chip in the list (what someone has to do). */
const LIST_DRAFT_STATES: DraftState[] = ['ready', 'needs_invoice', 'invoice_failed', 'outdated', 'sending', 'send_failed', 'send_unclear'];

const BUCKETS: PuzzelBucket[] = ['active', 'closed', 'other'];
const LIST_LIMIT = 500;
const NO_FILTERS: Record<string, null> = Object.fromEntries(FILTER_KEYS.map((key) => [key, null]));

const RESERVATION_DOT: Record<ListReservationStatus, string> = {
  found: 'bg-[#5DCAA5]',
  choose: 'bg-[#F3D19B]',
  not_found: 'bg-[#E08A8A]',
};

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
  const filters = useMemo(() => filtersFrom(params), [params]);
  const filterCount = Object.keys(filters).length;
  const teamParam = params.get('team') ?? '';
  const q = params.get('q') ?? '';
  // A search looks at all tickets, whatever view was open; "in" narrows its hits down to one view.
  const searching = q !== '';
  const hitsIn = BUCKETS.find((b) => b === params.get('in')) ?? 'all';
  const [showFilters, setShowFilters] = useState(false);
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
  const visible = useMemo(() => filterRows(rows, filters), [rows, filters]);

  const enabledTeams = overview?.teams.filter((tm) => tm.syncEnabled) ?? [];
  const teamLabel = hotel?.label ?? (teamId ? (overview?.teams.find((tm) => tm.id === teamId)?.name ?? '') : '');
  // Rail and tab counts are the chosen hotel's.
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
    category: t('categoryTitle'),
    urgency: t('detail.urgency'),
    reservation: t('detail.reservation'),
    topic: t('filter.topic'),
  };
  const filterLabel = (key: FilterKey, value: string) =>
    key === 'category' && value === 'none' ? t('categoryNone') : t(key === 'reservation' ? `filter.reservation.${value}` : `${key}.${value}`);
  const filterLists = FILTER_KEYS.map((key) => ({ key, options: filterOptions(rows, filters, key), total: filterTotal(rows, filters, key) })).filter(
    (f) => f.options.length > 0,
  );
  /** The category, and the main topic when it adds something ("Sonstiges · Beschwerde"). */
  const categoryText = (a: NonNullable<PuzzelTicketRow['analysis']>) => {
    const topic = extraTopics(a.category, a.details?.topics)[0];
    return topic ? `${t(`category.${a.category}`)} · ${t(`topic.${topic}`)}` : t(`category.${a.category}`);
  };
  // The views, or during a search where its hits are.
  const views = (searching ? (['all', ...BUCKETS] as const) : BUCKETS).map((value) => ({
    value,
    label: value === 'all' ? t('categoryAll') : t(`view.${value}`),
    count: !searching ? bucketCounts?.[value as PuzzelBucket] : value === 'all' ? loaded.length : loaded.filter((r) => bucketOf(r.status) === value).length,
    active: value === (searching ? hitsIn : bucket),
    select: () => setParams(searching ? { in: value === 'all' ? null : value } : { view: value === 'active' ? null : value, ...NO_FILTERS }),
  }));
  const viewsTitle = searching ? t('hitsTitle') : t('viewsTitle');
  const resetFilters = (
    <button type="button" className="text-xs text-[#85B7EB] hover:underline" onClick={() => setParams(NO_FILTERS)}>
      {t('filter.reset')}
    </button>
  );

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
            <RailTitle>{viewsTitle}</RailTitle>
            {views.map((v) => (
              <RailItem
                key={v.value}
                active={v.active}
                label={v.label}
                hint={v.value === 'closed' && !searching && overview ? t('closedHint', { days: overview.settings.closedDays }) : undefined}
                count={v.count}
                onClick={v.select}
              />
            ))}
            {/* Keeps its place, so the entries below do not move when it appears. */}
            <div className={clsx('mt-3 px-2', filterCount === 0 && 'invisible')}>{resetFilters}</div>
            {filterLists.map(({ key, options }) => (
              <div key={key} role="group" aria-label={filterTitle[key]}>
                <RailTitle className="mt-3">{filterTitle[key]}</RailTitle>
                {options.map((o) => (
                  <RailItem
                    key={o.value}
                    active={filters[key] === o.value}
                    label={filterLabel(key, o.value)}
                    count={o.count}
                    // A second click takes the filter away again.
                    onClick={() => setParams({ [key]: filters[key] === o.value ? null : o.value })}
                  />
                ))}
              </div>
            ))}
          </aside>

          <section className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 border-b border-sidebar-border px-4 py-3">
              {hotels && hotels.length > 1 && (
                <HotelSwitch hotels={hotels} selected={teamId} label={t('hotelTitle')} onSelect={selectHotel} />
              )}
              <div role="group" aria-label={viewsTitle} className="flex overflow-hidden rounded-btn border border-sidebar-border text-sm lg:hidden">
                {views.map((v) => (
                  <button
                    key={v.value}
                    type="button"
                    aria-pressed={v.active}
                    onClick={v.select}
                    className={clsx('px-3 py-1.5', v.active ? 'bg-sidebar-hover text-white' : 'text-sidebar-muted')}
                  >
                    {v.label}
                    {v.count !== undefined ? ` ${v.count}` : ''}
                  </button>
                ))}
              </div>
              {(filterLists.length > 0 || filterCount > 0) && (
                <button
                  type="button"
                  aria-expanded={showFilters}
                  onClick={() => setShowFilters((v) => !v)}
                  className={clsx(CHROME_BTN, 'lg:hidden', (showFilters || filterCount > 0) && 'bg-sidebar-hover')}
                >
                  {t('filter.button')}
                  {filterCount > 0 && <span className="tabular-nums text-sidebar-muted">{filterCount}</span>}
                </button>
              )}
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchPlaceholder')}
                aria-label={t('searchPlaceholder')}
                className={clsx(APP_DARK_INPUT, 'min-w-[12rem] flex-1 py-1.5')}
              />
            </div>
            {showFilters && (
              <div className="grid grid-cols-2 gap-3 border-b border-sidebar-border px-4 py-3 lg:hidden">
                {filterLists.map(({ key, options, total }) => (
                  <label key={key} className="min-w-0 text-xs text-sidebar-muted">
                    {filterTitle[key]}
                    <select
                      value={filters[key] ?? ''}
                      onChange={(e) => setParams({ [key]: e.target.value || null })}
                      className={clsx(APP_DARK_INPUT, 'mt-1 w-full py-1.5')}
                    >
                      <option value="">
                        {t('categoryAll')} ({total})
                      </option>
                      {options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {filterLabel(key, o.value)} ({o.count})
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                {filterCount > 0 && <div className="col-span-2">{resetFilters}</div>}
              </div>
            )}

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
            ) : ticketsQuery.isPending ? (
              <p className="px-4 py-8 text-sm text-sidebar-muted">{t('loading')}</p>
            ) : visible.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-sidebar-muted">
                <p>{rows.length > 0 ? t('filter.empty') : searching ? t('emptySearch') : t('empty')}</p>
                {rows.length > 0 && <div className="mt-2">{resetFilters}</div>}
              </div>
            ) : (
              <table className="w-full table-fixed border-collapse text-sm">
                <thead>
                  <tr className="border-b border-sidebar-border bg-[#1A2332] text-left text-xs text-sidebar-muted">
                    <th className="w-24 px-4 py-2 font-normal">{t('col.number')}</th>
                    <th className="px-2 py-2 font-normal">{t('col.subject')}</th>
                    <th className="hidden w-56 px-2 py-2 font-normal xl:table-cell">{t('col.category')}</th>
                    <th className="hidden w-32 px-2 py-2 font-normal md:table-cell">{t('col.status')}</th>
                    <th className="w-28 px-4 py-2 text-right font-normal">{t('col.activity')}</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => {
                    const href = `/r/puzzle/${r.id}`;
                    const overdue = r.slaOverdue && ['OPEN', 'PENDING', 'ON_HOLD'].includes(r.status);
                    const secondary = [r.fromText, r.assignedName].filter(Boolean).join(' · ');
                    const urgency = r.analysis?.details?.urgency;
                    const reservation = r.analysis?.reservationStatus;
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
                          {r.analysis?.summary && (
                            <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-slate-400" title={r.analysis.summary}>
                              {r.analysis.summary}
                            </p>
                          )}
                          <div className="mt-0.5 truncate text-xs text-sidebar-muted">
                            {[
                              overdue && (
                                <span key="overdue" className="text-[#E08A8A]">
                                  {t('overdue')}
                                </span>
                              ),
                              (urgency === 'critical' || urgency === 'high') && (
                                <span key="urgency" className={urgency === 'critical' ? 'text-[#E08A8A]' : 'text-[#F3D19B]'}>
                                  {t('detail.urgency')}: {t(`urgency.${urgency}`)}
                                </span>
                              ),
                              // The status has its own column on wider screens.
                              searching && (
                                <span key="status" className="md:hidden">
                                  {t(`status.${r.status}`)}
                                </span>
                              ),
                              r.analysis && (
                                <span key="category" className="xl:hidden">
                                  {categoryText(r.analysis)}
                                </span>
                              ),
                              secondary && <span key="people">{secondary}</span>,
                            ]
                              .filter((part): part is JSX.Element => Boolean(part))
                              .map((part) => (
                                <span key={part.key} className={clsx('after:mx-1 after:content-["·"] last:after:hidden', part.props.className)}>
                                  {part.props.children}
                                </span>
                              ))}
                          </div>
                        </td>
                        <td className="hidden px-2 py-2.5 align-top text-slate-300 xl:table-cell">
                          {r.analysis ? (
                            <span className="block truncate">{categoryText(r.analysis)}</span>
                          ) : (
                            <span className="text-sidebar-muted">–</span>
                          )}
                          {reservation && (
                            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-sidebar-muted">
                              <span className={clsx('h-1.5 w-1.5 shrink-0 rounded-full', RESERVATION_DOT[reservation])} />
                              <span className="truncate">{t(`filter.reservationLong.${reservation}`)}</span>
                            </span>
                          )}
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
            {loaded.length >= LIST_LIMIT && (
              <p className="px-4 py-3 text-xs text-sidebar-muted">{t(searching ? 'limitNoteSearch' : 'limitNote', { count: LIST_LIMIT })}</p>
            )}
          </section>
        </div>
      </AppPageBody>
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
    <div role="radiogroup" aria-label={label} className="flex overflow-hidden rounded-btn border border-sidebar-border text-sm">
      {hotels.map((h) => {
        const active = h.teamId === selected;
        return (
          <button
            key={h.teamId}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => !active && onSelect(h)}
            className={clsx(
              'inline-flex items-baseline gap-1.5 px-3 py-1.5',
              active ? 'bg-sidebar-hover text-white' : 'text-slate-300 hover:bg-white/5',
            )}
          >
            {h.label}
            <span className="tabular-nums text-xs text-sidebar-muted">{h.counts.active}</span>
          </button>
        );
      })}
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
      aria-pressed={active}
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
