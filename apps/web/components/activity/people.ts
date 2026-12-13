'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { ActivityOptions, Person } from './types';

/** Everyone with an account (name, picture, last active), keyed by id. */
export function usePeople() {
  const query = useQuery({
    queryKey: ['activity-log', 'people'],
    queryFn: () => api<{ now: string; people: Person[] }>('/sessions/people'),
    // Picture links are signed for 15 minutes.
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
  });
  const byId = useMemo(() => new Map((query.data?.people ?? []).map((p) => [p.id, p])), [query.data]);
  return { people: query.data?.people ?? [], byId, isLoading: query.isLoading };
}

/** Area names ("Zimmer & Reinigung", …), keyed by code. */
export function useAreaLabels() {
  const { data } = useQuery({
    queryKey: ['activity-log', 'options'],
    queryFn: () => api<ActivityOptions>('/activity-log/options'),
    staleTime: Infinity,
  });
  const labels = useMemo(
    () => Object.fromEntries((data?.areas ?? []).map((a) => [a.code, a.label])) as Record<string, string>,
    [data],
  );
  return { areas: data?.areas ?? [], labels };
}
