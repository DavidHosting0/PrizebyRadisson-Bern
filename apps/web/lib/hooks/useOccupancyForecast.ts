'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OccupancyOverviewResponse, OccupancyRefreshResponse } from '@housekeeping/shared';
import { api } from '@/lib/api';

const KEY = 'occupancy-forecast';

/** Newest EMMA reading per day in from..to; polls quickly while the server reads EMMA. */
export function useOccupancyForecast(from: string, to: string) {
  return useQuery({
    queryKey: [KEY, from, to],
    queryFn: () =>
      api<OccupancyOverviewResponse>(
        `/occupancy-forecast?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      ),
    refetchInterval: (query) => (query.state.data?.status.running ? 2_000 : 5 * 60_000),
    placeholderData: (prev) => prev,
  });
}

/** Asks the server to read EMMA now; the list then follows by polling. */
export function useRefreshOccupancyForecast() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<OccupancyRefreshResponse>('/occupancy-forecast/refresh', { method: 'POST', body: JSON.stringify({}) }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [KEY] }),
  });
}
