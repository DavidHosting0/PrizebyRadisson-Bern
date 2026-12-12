'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { FormEvent, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { DateInput } from '@/components/ui/DateInput';
import { AppPageChrome, AppPageBody, APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { LoginAlertsBanner } from '@/components/activity/LoginAlertsBanner';
import { SessionsToday } from '@/components/activity/SessionsToday';

type ActivityLogRow = {
  id: string;
  createdAt: string;
  action: string;
  label: string;
  summary: string | null;
  targetLabel: string | null;
  area: string | null;
  importance: 'IMPORTANT' | 'NORMAL' | 'TECHNICAL';
  kind: 'CHANGE' | 'VIEW';
  source: 'USER' | 'SYSTEM';
  device: string | null;
  actorUserId: string | null;
  actorEmail: string | null;
  actorName: string | null;
  method: string;
  path: string;
  resourceType: string | null;
  resourceId: string | null;
  statusCode: number | null;
  success: boolean;
  errorMessage: string | null;
  metadata: { body?: unknown; params?: unknown } | Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  durationMs: number | null;
};

type ListResponse = {
  items: ActivityLogRow[];
  nextCursor: string | null;
  hasMore: boolean;
};

type OptionsResponse = {
  areas: { code: string; label: string }[];
};

type SummaryResponse = {
  total: number;
  failed: number;
  logins: number;
  failedLogins: number;
  byArea: { area: string | null; count: number }[];
  topActions: { action: string; label: string; count: number }[];
};

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString('de-CH', {
    timeZone: 'Europe/Zurich',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** yyyy-mm-dd in the browser's own time zone (the hotel's). */
function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function defaultRange(): { from: string; to: string } {
  const now = new Date();
  const start = new Date(now);
  start.setDate(start.getDate() - 7);
  return { from: isoDay(start), to: isoDay(now) };
}

/** Day boundaries in local (hotel) time, not UTC. */
function rangeParams(from: string, to: string): URLSearchParams {
  const p = new URLSearchParams();
  if (from) p.set('from', new Date(`${from}T00:00:00`).toISOString());
  if (to) p.set('to', new Date(`${to}T23:59:59.999`).toISOString());
  return p;
}

function actorName(row: ActivityLogRow): string {
  if (row.source === 'SYSTEM') return 'System';
  return row.actorName || row.actorEmail || 'Unbekannt';
}

function storedDetails(row: ActivityLogRow): unknown {
  const meta = row.metadata;
  if (!meta || typeof meta !== 'object') return null;
  // New entries keep the request fields under `body`; older ones stored body/params/query.
  const body = (meta as { body?: unknown }).body;
  if (row.summary) return body ?? null;
  return Object.keys(meta).length ? meta : null;
}

export default function ActivityLogPage() {
  const { user } = useAuth();
  const initialRange = useMemo(() => defaultRange(), []);
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [area, setArea] = useState('');
  const [kind, setKind] = useState<'' | 'CHANGE' | 'VIEW'>('');
  const [successFilter, setSuccessFilter] = useState<'all' | 'ok' | 'fail'>('all');
  const [showTechnical, setShowTechnical] = useState(false);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const enabled = user?.role === 'ADMIN';

  const queryParams = useMemo(() => {
    const p = rangeParams(from, to);
    if (area) p.set('area', area);
    if (kind) p.set('kind', kind);
    if (successFilter === 'ok') p.set('success', 'true');
    if (successFilter === 'fail') p.set('success', 'false');
    if (showTechnical) p.set('includeTechnical', 'true');
    if (appliedSearch.trim()) p.set('search', appliedSearch.trim());
    p.set('limit', '50');
    return p.toString();
  }, [from, to, area, kind, successFilter, showTechnical, appliedSearch]);

  const { data: options } = useQuery({
    queryKey: ['activity-log', 'options'],
    enabled,
    queryFn: () => api<OptionsResponse>('/activity-log/options'),
  });
  const areaLabels = useMemo(
    () => Object.fromEntries((options?.areas ?? []).map((a) => [a.code, a.label])) as Record<string, string>,
    [options],
  );

  const { data: summary } = useQuery({
    queryKey: ['activity-log', 'summary', from, to],
    enabled,
    queryFn: () => api<SummaryResponse>(`/activity-log/summary?${rangeParams(from, to)}`),
  });

  const listQuery = useInfiniteQuery({
    queryKey: ['activity-log', 'list', queryParams],
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams(queryParams);
      if (pageParam) p.set('cursor', pageParam);
      return api<ListResponse>(`/activity-log?${p}`);
    },
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor ?? undefined : undefined),
  });

  const rows = listQuery.data?.pages.flatMap((p) => p.items) ?? [];

  function onSearch(e: FormEvent) {
    e.preventDefault();
    setAppliedSearch(search);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title="Aktivitätsprotokoll"
        description="Wer hat wann was gemacht: Anmeldungen, Änderungen und das Öffnen von Gästedaten."
        actions={<AppChromeTools />}
      />
      <AppPageBody>
        <div className="space-y-6 p-4 md:p-6">
          {enabled && <LoginAlertsBanner />}
          {enabled && <SessionsToday />}

          {summary && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className={APP_DARK_CARD + ' p-4'}>
                <p className="text-xs font-semibold uppercase tracking-wider text-sidebar-muted">Einträge</p>
                <p className="mt-1 text-2xl font-semibold text-white">{summary.total}</p>
                {summary.failed > 0 && (
                  <p className="mt-1 text-xs text-red-300">davon {summary.failed} fehlgeschlagen</p>
                )}
              </div>
              <div className={APP_DARK_CARD + ' p-4'}>
                <p className="text-xs font-semibold uppercase tracking-wider text-sidebar-muted">Anmeldungen</p>
                <p className="mt-1 text-2xl font-semibold text-white">{summary.logins}</p>
                {summary.failedLogins > 0 && (
                  <p className="mt-1 text-xs text-red-300">{summary.failedLogins} fehlgeschlagene Versuche</p>
                )}
              </div>
              <div className={APP_DARK_CARD + ' p-4 sm:col-span-2'}>
                <p className="text-xs font-semibold uppercase tracking-wider text-sidebar-muted">Häufigste Aktionen</p>
                <ul className="mt-2 space-y-1 text-sm text-white">
                  {summary.topActions.slice(0, 5).map((a) => (
                    <li key={a.action} className="flex justify-between gap-2">
                      <span className="truncate">{a.label}</span>
                      <span className="shrink-0 tabular-nums text-xs text-sidebar-muted">{a.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div className={APP_DARK_CARD + ' space-y-4 p-4'}>
            <form onSubmit={onSearch} className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
              <label className="block text-sm">
                <span className="font-medium text-white">Von</span>
                <div className="mt-1">
                  <DateInput value={from} onChange={(e) => setFrom(e.target.value)} />
                </div>
              </label>
              <label className="block text-sm">
                <span className="font-medium text-white">Bis</span>
                <div className="mt-1">
                  <DateInput value={to} onChange={(e) => setTo(e.target.value)} />
                </div>
              </label>
              <label className="block text-sm">
                <span className="font-medium text-white">Bereich</span>
                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className={clsx(APP_DARK_INPUT, 'mt-1 w-full min-h-[40px]')}
                >
                  <option value="">Alle</option>
                  {(options?.areas ?? []).map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="font-medium text-white">Art</span>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as '' | 'CHANGE' | 'VIEW')}
                  className={clsx(APP_DARK_INPUT, 'mt-1 w-full min-h-[40px]')}
                >
                  <option value="">Alles</option>
                  <option value="CHANGE">Änderungen</option>
                  <option value="VIEW">Geöffnet</option>
                </select>
              </label>
              <label className="block text-sm">
                <span className="font-medium text-white">Ergebnis</span>
                <select
                  value={successFilter}
                  onChange={(e) => setSuccessFilter(e.target.value as 'all' | 'ok' | 'fail')}
                  className={clsx(APP_DARK_INPUT, 'mt-1 w-full min-h-[40px]')}
                >
                  <option value="all">Alle</option>
                  <option value="ok">Erfolgreich</option>
                  <option value="fail">Fehlgeschlagen</option>
                </select>
              </label>
              <label className="block text-sm">
                <span className="font-medium text-white">Suche</span>
                <div className="mt-1 flex gap-2">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Name, Zimmer, Ticket…"
                    className={clsx(APP_DARK_INPUT, 'min-h-[40px] min-w-0 flex-1')}
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    className="min-h-[40px] shrink-0 border border-sidebar-border bg-transparent px-3 text-white hover:bg-white/10"
                  >
                    Suchen
                  </Button>
                </div>
              </label>
            </form>
            <label className="flex items-center gap-2 text-sm text-sidebar-muted">
              <input
                type="checkbox"
                checked={showTechnical}
                onChange={(e) => setShowTechnical(e.target.checked)}
                className="h-4 w-4 rounded border-sidebar-border"
              />
              Technische Einträge anzeigen (z.&nbsp;B. Checklisten-Häkchen, Vorschauen, Tests)
            </label>
          </div>

          {listQuery.isLoading && <p className="text-sm text-sidebar-muted">Lade Protokoll…</p>}

          <div className="space-y-2">
            {rows.map((row) => {
              const expanded = expandedId === row.id;
              const details = storedDetails(row);
              const sentence = row.summary ?? row.label;
              return (
                <div key={row.id} className={APP_DARK_CARD + ' overflow-hidden p-0'}>
                  <button
                    type="button"
                    className="flex w-full flex-col gap-2 p-4 text-left hover:bg-white/5 sm:flex-row sm:items-start sm:justify-between"
                    onClick={() => setExpandedId(expanded ? null : row.id)}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-white">
                        <span className="font-semibold">{actorName(row)}</span>{' '}
                        <span className={clsx(!row.summary && 'text-sidebar-muted')}>
                          {row.summary ? sentence : `· ${sentence}`}
                        </span>
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {row.area && (
                          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-sidebar-muted">
                            {areaLabels[row.area] ?? row.area}
                          </span>
                        )}
                        {row.kind === 'VIEW' && (
                          <span className="rounded-full bg-sky-400/15 px-2 py-0.5 text-[11px] text-sky-200">Geöffnet</span>
                        )}
                        {row.importance === 'IMPORTANT' && (
                          <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] text-amber-200">Wichtig</span>
                        )}
                        {row.importance === 'TECHNICAL' && (
                          <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] text-sidebar-muted">Technisch</span>
                        )}
                        {!row.success && (
                          <span className="rounded-full bg-red-400/15 px-2 py-0.5 text-[11px] text-red-300">Fehlgeschlagen</span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-xs text-sidebar-muted">
                      <p className="tabular-nums">{formatWhen(row.createdAt)}</p>
                      {row.device && <p className="mt-0.5">{row.device}</p>}
                    </div>
                  </button>

                  {expanded && (
                    <div className="space-y-3 border-t border-sidebar-border/60 bg-white/5 px-4 py-3 text-sm">
                      <dl className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <dt className="text-xs font-semibold uppercase text-sidebar-muted">Person</dt>
                          <dd className="text-white">
                            {actorName(row)}
                            {row.actorEmail && row.actorName !== row.actorEmail && (
                              <span className="text-sidebar-muted"> · {row.actorEmail}</span>
                            )}
                          </dd>
                        </div>
                        {row.targetLabel && (
                          <div>
                            <dt className="text-xs font-semibold uppercase text-sidebar-muted">Betrifft</dt>
                            <dd className="text-white">{row.targetLabel}</dd>
                          </div>
                        )}
                        {row.errorMessage && (
                          <div className="sm:col-span-2">
                            <dt className="text-xs font-semibold uppercase text-sidebar-muted">Fehler</dt>
                            <dd className="text-red-300">{row.errorMessage}</dd>
                          </div>
                        )}
                      </dl>

                      {details != null && (
                        <div>
                          <p className="text-xs font-semibold uppercase text-sidebar-muted">Angaben</p>
                          <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-black/20 p-3 font-mono text-[11px] text-white">
                            {JSON.stringify(details, null, 2)}
                          </pre>
                        </div>
                      )}

                      <details className="text-xs text-sidebar-muted">
                        <summary className="cursor-pointer select-none">Technische Details</summary>
                        <dl className="mt-2 grid gap-1.5 sm:grid-cols-2">
                          <div>
                            <dt className="font-semibold uppercase">Aktion</dt>
                            <dd className="font-mono text-white/80">{row.action}</dd>
                          </div>
                          <div>
                            <dt className="font-semibold uppercase">Anfrage</dt>
                            <dd className="font-mono text-white/80">
                              {row.method} {row.path} · {row.statusCode ?? '—'}
                              {row.durationMs != null && ` · ${row.durationMs} ms`}
                            </dd>
                          </div>
                          {row.resourceId && (
                            <div>
                              <dt className="font-semibold uppercase">Objekt</dt>
                              <dd className="font-mono text-white/80">
                                {row.resourceType ?? 'resource'}:{row.resourceId}
                              </dd>
                            </div>
                          )}
                          {row.ipAddress && (
                            <div>
                              <dt className="font-semibold uppercase">IP-Adresse</dt>
                              <dd className="font-mono text-white/80">{row.ipAddress}</dd>
                            </div>
                          )}
                          {row.userAgent && (
                            <div className="sm:col-span-2">
                              <dt className="font-semibold uppercase">Browser</dt>
                              <dd className="break-all text-white/80">{row.userAgent}</dd>
                            </div>
                          )}
                        </dl>
                      </details>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {listQuery.hasNextPage && (
            <div className="flex justify-center pb-8">
              <Button
                type="button"
                variant="secondary"
                className="min-h-[44px] border border-sidebar-border bg-transparent text-white hover:bg-white/10"
                disabled={listQuery.isFetchingNextPage}
                onClick={() => listQuery.fetchNextPage()}
              >
                {listQuery.isFetchingNextPage ? 'Lade…' : 'Mehr laden'}
              </Button>
            </div>
          )}

          {!listQuery.isLoading && rows.length === 0 && (
            <p className="text-center text-sm text-sidebar-muted">Keine Einträge für die gewählten Filter.</p>
          )}
        </div>
      </AppPageBody>
    </div>
  );
}
