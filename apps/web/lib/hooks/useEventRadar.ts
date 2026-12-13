'use client';

import { useQuery } from '@tanstack/react-query';
import type {
  EventRadarEventsResponse,
  EventRadarSourcesResponse,
  OccupancyDayHistoryResponse,
  OccupancyOverviewResponse,
} from '@housekeeping/shared';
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
    refetchInterval: (query) =>
      query.state.data?.scanning || query.state.data?.occupancy?.running || query.state.data?.ai?.running
        ? 4_000
        : 60_000,
    enabled,
  });
}

export function useEventRadarOccupancy(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: ['event-radar-occupancy', from, to],
    queryFn: () =>
      api<OccupancyOverviewResponse>(
        `/event-radar/occupancy?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      ),
    refetchInterval: 10 * 60_000,
    placeholderData: (prev) => prev,
    enabled,
  });
}

export function useEventRadarOccupancyDay(date: string | null) {
  return useQuery({
    queryKey: ['event-radar-occupancy-day', date],
    queryFn: () => api<OccupancyDayHistoryResponse>(`/event-radar/occupancy/${encodeURIComponent(date ?? '')}`),
    refetchInterval: 10 * 60_000,
    enabled: !!date,
  });
}
