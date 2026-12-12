'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { ActivityEntry } from './ActivityEntry';
import { useAreaLabels, usePeople } from './people';
import { dayHeading, zurichDay, zurichDayEnd, zurichDayStart } from './zurich';
import type { ActivityListResponse, ActivityLogRow, TimelineFilter } from './types';

export function timelineParams(f: TimelineFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (f.fromDay) p.set('from', zurichDayStart(f.fromDay).toISOString());
  if (f.toDay) p.set('to', zurichDayEnd(f.toDay).toISOString());
  if (f.actorUserId) p.set('actorUserId', f.actorUserId);
  if (f.area) p.set('area', f.area);
  if (f.excludeArea) p.set('excludeArea', f.excludeArea);
  if (f.importance) p.set('importance', f.importance);
  if (f.kind) p.set('kind', f.kind);
  if (f.onlyFailed) p.set('success', 'false');
  if (f.includeTechnical) p.set('includeTechnical', 'true');
  if (f.search?.trim()) p.set('search', f.search.trim());
  return p;
}

/** Entries grouped by day (Zurich time), newest first, loading more on demand. */
export function ActivityTimeline({
  filter,
  pageSize = 50,
  groupByDay = true,
  onPerson,
  emptyText = 'Keine Einträge für diese Auswahl.',
  maxPages,
}: {
  filter: TimelineFilter;
  pageSize?: number;
  groupByDay?: boolean;
  onPerson?: (userId: string) => void;
  emptyText?: string;
  /** Stop offering "Mehr laden" after this many pages (e.g. on the Heute tab). */
  maxPages?: number;
}) {
  const { byId } = usePeople();
  const { labels } = useAreaLabels();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const query = useMemo(() => {
    const p = timelineParams(filter);
    p.set('limit', String(pageSize));
    return p.toString();
  }, [filter, pageSize]);

  const list = useInfiniteQuery({
    queryKey: ['activity-log', 'list', query],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams(query);
      if (pageParam) p.set('cursor', pageParam);
      return api<ActivityListResponse>(`/activity-log?${p}`);
    },
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor ?? undefined : undefined),
    refetchInterval: 60_000,
  });

  const rows = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);
  const today = zurichDay();
  const days = useMemo(() => {
    const out: { day: string; rows: ActivityLogRow[] }[] = [];
    for (const row of rows) {
      const day = groupByDay ? zurichDay(row.createdAt) : '';
      const last = out[out.length - 1];
      if (last && last.day === day) last.rows.push(row);
      else out.push({ day, rows: [row] });
    }
    return out;
  }, [rows, groupByDay]);

  if (list.isLoading) return <p className="px-1 text-sm text-sidebar-muted">Lade Einträge…</p>;
  if (list.isError) return <p className="px-1 text-sm text-red-300/90">Das Protokoll konnte nicht geladen werden.</p>;
  if (rows.length === 0) return <p className="px-1 text-sm text-sidebar-muted">{emptyText}</p>;

  const canLoadMore = list.hasNextPage && (maxPages === undefined || (list.data?.pages.length ?? 0) < maxPages);

  return (
    <div className="space-y-6">
      {days.map(({ day, rows: dayRows }) => (
        <section key={day || 'all'}>
          {groupByDay && <h3 className="mb-2 px-1 text-sm font-medium text-slate-300">{dayHeading(day, today)}</h3>}
          <ul className={APP_DARK_CARD + ' divide-y divide-sidebar-border/40 overflow-hidden'}>
            {dayRows.map((row) => (
              <ActivityEntry
                key={row.id}
                row={row}
                person={row.actorUserId ? byId.get(row.actorUserId) : undefined}
                areaLabel={row.area ? labels[row.area] : undefined}
                expanded={expandedId === row.id}
                onToggle={() => setExpandedId(expandedId === row.id ? null : row.id)}
                onPerson={onPerson}
                // Under a day heading the time alone is enough.
                today={groupByDay ? day : today}
              />
            ))}
          </ul>
        </section>
      ))}
      {canLoadMore && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={list.isFetchingNextPage}
            onClick={() => list.fetchNextPage()}
            className="rounded-btn border border-sidebar-border px-4 py-2 text-sm text-slate-200 hover:bg-white/5 disabled:opacity-50"
          >
            {list.isFetchingNextPage ? 'Lade…' : 'Ältere Einträge laden'}
          </button>
        </div>
      )}
    </div>
  );
}
