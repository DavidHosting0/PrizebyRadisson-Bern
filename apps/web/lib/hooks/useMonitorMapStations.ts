'use client';

import { useQuery } from '@tanstack/react-query';
import type { MonitorMapStationBoard, MonitorMapStations } from '@housekeeping/shared';
import { api } from '@/lib/api';

/** Stations and stops around Bern; they change only with a new timetable, so loaded rarely. */
export function useMonitorMapStations(enabled: boolean) {
  return useQuery({
    queryKey: ['monitor-map-stations'],
    queryFn: () => api<MonitorMapStations>('/monitor-map/stops'),
    staleTime: 30 * 60_000,
    refetchInterval: (query) => (query.state.data?.timetableStatus === 'preparing' ? 15_000 : 60 * 60_000),
    enabled,
  });
}

/** Next departures at the selected station, refreshed while its card is open. */
export function useMonitorMapStationBoard(stationId: string | null) {
  return useQuery({
    queryKey: ['monitor-map-station-board', stationId],
    queryFn: () => api<MonitorMapStationBoard>(`/monitor-map/stops/${encodeURIComponent(stationId!)}`),
    refetchInterval: 30_000,
    enabled: stationId != null,
  });
}
