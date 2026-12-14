'use client';

import { useQuery } from '@tanstack/react-query';
import type { MonitorMapTraffic } from '@housekeeping/shared';
import { api } from '@/lib/api';

/**
 * Traffic messages and counters on the motorways around Bern (ASTRA). The server asks ASTRA for
 * messages every 5 minutes and for counts once a minute, and only while the map asks.
 */
export function useMonitorMapTraffic(enabled = true) {
  return useQuery({
    queryKey: ['monitor-map-traffic'],
    queryFn: () => api<MonitorMapTraffic>('/monitor-map/traffic'),
    refetchInterval: 60_000,
    enabled,
  });
}
