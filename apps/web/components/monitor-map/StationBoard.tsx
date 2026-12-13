'use client';

import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { MonitorMapStation, TransitMode, VehicleMode } from '@housekeeping/shared';
import { useMonitorMapStationBoard } from '@/lib/hooks/useMonitorMapStations';
import { DepartureRow } from './TransitBoard';
import { formatClock, panelStyle } from './monitor-map-ui';

const MAX_LINES = 14;
const MODES: TransitMode[] = ['train', 'tram', 'bus'];

function boardMode(mode: VehicleMode): TransitMode {
  return mode === 'other' ? 'bus' : mode;
}

type Props = {
  dark: boolean;
  station: MonitorMapStation;
  now: number;
  /** Vehicles currently on the map, by id: their departures can be clicked to show them. */
  vehicleIds: Set<string>;
  onPickVehicle: (vehicleId: string) => void;
};

/** Lines and next departures of a station, from the timetable with delays where known. */
export function StationBoard({ dark, station, now, vehicleIds, onPickVehicle }: Props) {
  const t = useTranslations('monitorMap');
  const locale = useLocale();
  const s = panelStyle(dark);
  const { data, isLoading, isError } = useMonitorMapStationBoard(station.id);

  // Stations with trains and buses get tabs, like the board at the hotel.
  const modes = MODES.filter((m) => station.modes.some((sm) => boardMode(sm) === m));
  const [mode, setMode] = useState<TransitMode | null>(null);
  const active = mode && modes.includes(mode) ? mode : (modes[0] ?? 'bus');
  const departures = useMemo(
    () =>
      (data?.station.id === station.id ? data.departures : []).filter(
        (d) => modes.length < 2 || boardMode(d.mode) === active,
      ),
    [data, station.id, modes.length, active],
  );
  const extraLines = station.lines.length - MAX_LINES;

  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-1">
        {station.lines.slice(0, MAX_LINES).map((line) => (
          <span
            key={line}
            className={clsx(
              'rounded-[6px] px-1.5 py-px text-[11px] font-semibold tabular-nums',
              dark ? 'bg-white/[0.08] text-slate-100' : 'bg-surface-muted text-ink',
            )}
          >
            {line}
          </span>
        ))}
        {extraLines > 0 && (
          <span className={clsx('px-1 py-px text-[11px]', s.muted)}>{t('stations.moreLines', { count: extraLines })}</span>
        )}
      </div>

      {modes.length > 1 && (
        <div role="tablist" className={clsx('mt-3 flex rounded-btn p-0.5', dark ? 'bg-black/20' : 'bg-surface-muted')}>
          {modes.map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={m === active}
              onClick={() => setMode(m)}
              className={clsx(
                'flex min-w-0 flex-1 items-center justify-center rounded-[8px] px-2 py-1 text-xs font-medium transition-colors duration-tap',
                s.focus,
                m === active
                  ? dark
                    ? 'bg-white/[0.12] text-white'
                    : 'bg-white text-ink shadow-card'
                  : clsx(s.muted, dark ? 'hover:text-white' : 'hover:text-ink'),
              )}
            >
              {t(`transit.tabs.${m}`)}
            </button>
          ))}
        </div>
      )}

      <p className={clsx('pb-1 pt-2.5 text-xs font-medium', s.muted)}>{t('stations.departures')}</p>
      {isLoading && !data ? (
        <p className={clsx('py-2 text-sm', s.muted)}>{t('stations.loading')}</p>
      ) : isError && !data ? (
        <p className={clsx('py-2 text-sm', dark ? 'text-[#F09A9A]' : 'text-danger')}>{t('stations.error')}</p>
      ) : departures.length === 0 ? (
        <p className={clsx('py-2 text-sm', s.muted)}>{t('stations.none')}</p>
      ) : (
        <ul
          className={clsx(
            '-mx-1 max-h-[40vh] divide-y overflow-y-auto px-1',
            dark ? 'sidebar-scroll divide-white/[0.06]' : 'divide-border/70',
          )}
        >
          {departures
            .filter((d) => new Date(d.expectedAt ?? d.scheduledAt).getTime() >= now - 60_000)
            .map((d) => (
              <DepartureRow
                key={d.id}
                dark={dark}
                departure={d}
                mode={boardMode(d.mode)}
                locale={locale}
                showEdge
                onClick={vehicleIds.has(d.vehicleId) ? () => onPickVehicle(d.vehicleId) : undefined}
                actionLabel={t('stations.showVehicle')}
              />
            ))}
        </ul>
      )}

      {data && (
        <p className={clsx('mt-2 text-[11px] leading-snug', s.muted)}>
          {data.realtimeStatus === 'ok' && data.realtimeAt
            ? t('stations.live', { time: formatClock(data.realtimeAt, locale) })
            : t('stations.scheduleOnly')}
        </p>
      )}
    </div>
  );
}
