'use client';

import { useQuery } from '@tanstack/react-query';
import type { MonitorMapTransit } from '@housekeeping/shared';
import { api } from '@/lib/api';

/** Departures around the hotel and disruptions near Bern; the server caches for 1–2 minutes. */
export function useMonitorMapTransit(enabled = true) {
  return useQuery({
    queryKey: ['monitor-map-transit'],
    queryFn: () => api<MonitorMapTransit>('/monitor-map/transit'),
    refetchInterval: 60_000,
    enabled,
  });
}
