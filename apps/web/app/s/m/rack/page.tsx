'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { AppPageChrome } from '@/components/nav/AppPageChrome';
import { compareRoomNumbers, floorFromRoomNumber } from '@housekeeping/shared';
import { useAuth } from '@/lib/auth-context';
import { hasPermission } from '@/lib/permission-routes';
import { roomsListQueryOptions } from '@/lib/rooms-query';
import { useRoomStatusLabel } from '@/lib/room-status-label';
import { floorPlanStatusClasses } from '@/components/rooms/roomTileStyles';
import { RackRoomSheet, rackStatus, type RackReportKind } from '@/components/supervisor/RackRoomSheet';
import {
  RACK_OCCUPANCY_KINDS,
  RackOccupancyTag,
  rackOccupancyKind,
  useRackOccupancyLabel,
  type RackOccupancyKind,
  type RackRoom,
} from '@/components/supervisor/RackOccupancyTag';
import { DamageReportModal } from '@/components/housekeeper/DamageReportModal';
import { LostFoundReportModal } from '@/components/housekeeper/LostFoundReportModal';

// The rack has no "in progress": a room being cleaned still counts as dirty (see rackStatus).
const LEGEND_STATUSES = ['DIRTY', 'CLEAN', 'INSPECTED', 'OUT_OF_ORDER'] as const;

const LEGEND_DOT: Record<string, string> = {
  DIRTY: 'bg-red-600',
  CLEAN: 'bg-orange-500',
  INSPECTED: 'bg-emerald-600',
  OUT_OF_ORDER: 'bg-violet-600',
};

const TILE_FALLBACK = 'border-2 border-slate-500 bg-slate-600 text-white';

type FloorGroup = { floor: number | null; rooms: RackRoom[]; dirty: number; departures: number };

function roomFloor(r: RackRoom): number | null {
  return r.floor ?? floorFromRoomNumber(r.roomNumber);
}

/** Group rooms by floor (lowest first, rooms without a floor last), rooms ascending by number. */
function groupByFloor(rooms: RackRoom[]): FloorGroup[] {
  const byFloor = new Map<number | null, RackRoom[]>();
  for (const r of rooms) {
    const f = roomFloor(r);
    const list = byFloor.get(f);
    if (list) list.push(r);
    else byFloor.set(f, [r]);
  }
  return Array.from(byFloor.entries())
    .sort(([a], [b]) => {
      if (a === b) return 0;
      if (a == null) return 1;
      if (b == null) return -1;
      return a - b;
    })
    .map(([floor, list]) => {
      const sorted = [...list].sort((x, y) => compareRoomNumbers(x.roomNumber, y.roomNumber));
      return {
        floor,
        rooms: sorted,
        dirty: sorted.filter((r) => rackStatus(r.derivedStatus) === 'DIRTY').length,
        departures: sorted.filter((r) => {
          const kind = rackOccupancyKind(r.occupancy);
          return kind === 'departure' || kind === 'departed';
        }).length,
      };
    });
}

export default function SupervisorMobileRackPage() {
  const { user } = useAuth();
  const tNav = useTranslations('nav');
  const tRack = useTranslations('supervisor.rack');
  const tRooms = useTranslations('reception.rooms');
  const tHk = useTranslations('housekeeper');
  const tCommon = useTranslations('common');
  const statusLabel = useRoomStatusLabel();
  const occupancyLabel = useRackOccupancyLabel();
  const canRead = hasPermission(user, 'ROOMS_READ');

  const { data, isLoading, isError } = useQuery({
    ...roomsListQueryOptions<RackRoom>(),
    enabled: canRead,
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [report, setReport] = useState<{ kind: RackReportKind; room: RackRoom } | null>(null);

  const rooms = useMemo(() => data ?? [], [data]);
  const floors = useMemo(() => groupByFloor(rooms), [rooms]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rooms) {
      const st = rackStatus(r.derivedStatus);
      c[st] = (c[st] ?? 0) + 1;
    }
    return c;
  }, [rooms]);
  // `occupancy` is only sent to users with RESERVATIONS_READ; without it the rack shows status only.
  const showOccupancy = useMemo(() => rooms.some((r) => r.occupancy !== undefined), [rooms]);
  const occupancyCounts = useMemo(() => {
    const c: Partial<Record<RackOccupancyKind, number>> = {};
    for (const r of rooms) {
      const kind = rackOccupancyKind(r.occupancy);
      if (kind) c[kind] = (c[kind] ?? 0) + 1;
    }
    return c;
  }, [rooms]);
  // Read from the live list so a status change by someone else shows in the open sheet too.
  const selected = useMemo(() => rooms.find((r) => r.id === selectedId) ?? null, [rooms, selectedId]);

  const floorTitle = (floor: number | null) =>
    floor != null ? tRooms('floorN', { floor }) : tRooms('noFloor');

  return (
    <>
      <AppPageChrome title={tNav('rack')} description={tRack('subtitle')} />
      <div className="flex min-h-0 flex-1 flex-col p-4">
        {!canRead ? (
          <p className="mt-4 text-sm text-sidebar-muted">{tRack('noPermission')}</p>
        ) : (
          <>
            <ul aria-label={tRack('legendLabel')} className="mt-3 flex flex-wrap gap-1.5">
              {LEGEND_STATUSES.map((s) => (
                <li
                  key={s}
                  className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-border bg-white/[0.04] px-2.5 py-1 text-xs text-slate-300"
                >
                  <span className={clsx('h-2.5 w-2.5 rounded-[3px]', LEGEND_DOT[s])} aria-hidden />
                  {statusLabel(s)}
                  <span className="font-semibold tabular-nums text-white">{counts[s] ?? 0}</span>
                </li>
              ))}
            </ul>
            {showOccupancy && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-sidebar-muted">{tRack('today')}</span>
                <ul role="list" className="contents">
                  {RACK_OCCUPANCY_KINDS.map((kind) => (
                    <li
                      key={kind}
                      className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-border bg-white/[0.04] py-[3px] pl-1 pr-2.5 text-xs text-slate-300"
                    >
                      <RackOccupancyTag kind={kind} className="rounded-full px-1.5" />
                      <span className="font-semibold tabular-nums text-white">{occupancyCounts[kind] ?? 0}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {isLoading && <p className="mt-4 text-sm text-sidebar-muted">{tCommon('loading')}</p>}
            {isError && <p className="mt-4 text-sm text-red-300">{tRack('loadFailed')}</p>}
            {!isLoading && !isError && rooms.length === 0 && (
              <p className="mt-4 text-sm text-sidebar-muted">{tRack('noRooms')}</p>
            )}

            {floors.map((group) => (
              <section key={group.floor ?? 'none'} className="mt-5" aria-label={floorTitle(group.floor)}>
                <div className="mb-2.5 flex items-baseline justify-between gap-2 border-b border-sidebar-border pb-2">
                  <h2 className="text-[15px] font-semibold text-white">{floorTitle(group.floor)}</h2>
                  <span className="text-xs text-sidebar-muted">
                    {tRack('floorSummary', { count: group.rooms.length, dirty: group.dirty })}
                    {group.departures > 0 && ` · ${tRack('floorDepartures', { count: group.departures })}`}
                  </span>
                </div>
                <ul className="grid grid-cols-5 gap-2">
                  {group.rooms.map((r) => {
                    const status = rackStatus(r.derivedStatus);
                    const kind = rackOccupancyKind(r.occupancy);
                    return (
                      <li key={r.id} className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedId(r.id)}
                          aria-label={[tHk('room', { number: r.roomNumber }), statusLabel(status), kind && occupancyLabel(kind)]
                            .filter(Boolean)
                            .join(', ')}
                          className={clsx(
                            'flex w-full flex-col items-center justify-center gap-1 rounded-lg px-0 text-base font-bold tabular-nums leading-none transition-shadow tap-scale focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
                            showOccupancy ? 'h-14' : 'h-12',
                            floorPlanStatusClasses[status] ?? TILE_FALLBACK,
                            selectedId === r.id && 'outline outline-2 outline-offset-2 outline-white',
                          )}
                        >
                          {r.roomNumber}
                          {kind && <RackOccupancyTag kind={kind} />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </>
        )}

        <RackRoomSheet
          room={selected}
          floor={selected ? roomFloor(selected) : null}
          onClose={() => setSelectedId(null)}
          onReport={(kind, room) => {
            setSelectedId(null);
            setReport({ kind, room });
          }}
        />

        {report?.kind === 'damage' && (
          <DamageReportModal
            open
            onClose={() => setReport(null)}
            roomId={report.room.id}
            roomNumber={report.room.roomNumber}
          />
        )}
        {report?.kind === 'lost' && (
          // The modal sits at z-50 like the install banner; lift it above the banner and bottom nav.
          <div className="relative z-[70]">
            <LostFoundReportModal
              open
              onClose={() => setReport(null)}
              roomId={report.room.id}
              roomNumber={report.room.roomNumber}
            />
          </div>
        )}
      </div>
    </>
  );
}
