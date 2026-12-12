'use client';

import { useQuery } from '@tanstack/react-query';
import type { EventRadarEventsResponse, EventRadarSourcesResponse } from '@housekeeping/shared';
import { api } from '@/lib/api';

export function useEventRadarEvents(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: ['event-radar-events', from, to],
    queryFn: () =>
      api<EventRadarEventsResponse>(`/event-radar/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
    refetchInterval: 5 * 60_000,
    placeholderData: (prev) => prev,
    enabled,
  });
}

export function useEventRadarSources(enabled = true) {
  return useQuery({
    queryKey: ['event-radar-sources'],
    queryFn: () => api<EventRadarSourcesResponse>('/event-radar/sources'),
    refetchInterval: (query) => (query.state.data?.scanning ? 4_000 : 60_000),
    enabled,
  });
}
