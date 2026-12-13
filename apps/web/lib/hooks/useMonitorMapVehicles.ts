'use client';

import { useQuery } from '@tanstack/react-query';
import type { MonitorMapVehicles } from '@housekeeping/shared';
import { api } from '@/lib/api';

export type MonitorMapVehiclesData = MonitorMapVehicles & {
  /** Server clock minus this device's clock, so the vehicles move by server time. */
  clockOffsetMs: number;
};

/**
 * Buses, trams and trains near Bern. Each answer holds the path for the next minute or so, so
 * the map keeps them moving between refreshes. Only loaded while the layer is on.
 */
export function useMonitorMapVehicles(enabled: boolean) {
  return useQuery({
    queryKey: ['monitor-map-vehicles'],
    queryFn: async (): Promise<MonitorMapVehiclesData> => {
      const sent = Date.now();
      const data = await api<MonitorMapVehicles>('/monitor-map/vehicles');
      const received = Date.now();
      const serverAt = Date.parse(data.generatedAt);
      const clockOffsetMs = Number.isFinite(serverAt) ? serverAt - (sent + received) / 2 : 0;
      return { ...data, clockOffsetMs };
    },
    refetchInterval: (query) => (query.state.data?.timetableStatus === 'preparing' ? 10_000 : 20_000),
    enabled,
  });
}
