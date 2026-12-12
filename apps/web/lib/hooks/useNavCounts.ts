'use client';

import { useQuery } from '@tanstack/react-query';
import type { NavCountsDto } from '@housekeeping/shared';
import { api } from '@/lib/api';

export const NAV_COUNTS_QUERY_KEY = ['nav-counts'] as const;

/** Small sidebar numbers (open requests, Puzzel tickets, …). Refreshed every minute and after changes. */
export function useNavCounts(enabled: boolean) {
  return useQuery({
    queryKey: NAV_COUNTS_QUERY_KEY,
    queryFn: () => api<NavCountsDto>('/nav-counts'),
    enabled,
    refetchInterval: 60_000,
    staleTime: 15_000,
  });
}
