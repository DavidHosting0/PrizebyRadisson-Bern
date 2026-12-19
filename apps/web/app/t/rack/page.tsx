'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { compareRoomNumbers, type RoomRackRow } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { useRoomsRealtime } from '@/lib/hooks/useRoomsRealtime';
import { useRoomStatusLabel } from '@/lib/room-status-label';

const STATUSES: RoomRackRow['status'][] = ['DIRTY', 'CLEAN', 'INSPECTED', 'OUT_OF_ORDER'];

/** Same colours as the supervisor's rack; dark text on orange so it stays readable when small. */
const STATUS_CLASS: Record<RoomRackRow['status'], string> = {
  DIRTY: 'bg-red-600 text-white',
  CLEAN: 'bg-orange-500 text-slate-950',
  INSPECTED: 'bg-emerald-700 text-white',
  OUT_OF_ORDER: 'bg-violet-600 text-white',
};

/** Lowest floor first, rooms without a floor last. */
function groupByFloor(rooms: RoomRackRow[]): [number | null, RoomRackRow[]][] {
  const byFloor = new Map<number | null, RoomRackRow[]>();
  for (const room of [...rooms].sort((a, b) => compareRoomNumbers(a.roomNumber, b.roomNumber))) {
    byFloor.set(room.floor, [...(byFloor.get(room.floor) ?? []), room]);
  }
  return [...byFloor].sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity));
}

export default function TechnicianRackPage() {
  const tNav = useTranslations('nav');
  const t = useTranslations('technician.rackPage');
  const tRack = useTranslations('supervisor.rack');
  const tRooms = useTranslations('reception.rooms');
  const tCommon = useTranslations('common');
  const statusLabel = useRoomStatusLabel();
  useRoomsRealtime();

  // Status changes arrive live; check-ins and checkouts do not, so look again every minute.
  const { data: rooms = [], isLoading, isError } = useQuery({
    queryKey: ['rooms', 'rack'],
    queryFn: () => api<RoomRackRow[]>('/rooms/rack'),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
  });
  const floors = useMemo(() => groupByFloor(rooms), [rooms]);

  function guestText(room: RoomRackRow): string {
    if (!room.occupied) return t('vacant');
    return room.guestNames?.join(', ') || t('guestUnnamed');
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col p-4">
      <h1 className="text-xl font-semibold tracking-tight text-white">{tNav('rack')}</h1>
      <p className="mt-1 text-sm text-sidebar-muted">{t('subtitle')}</p>

      {isLoading && <p className="mt-4 text-sm text-sidebar-muted">{tCommon('loading')}</p>}
      {isError && <p className="mt-4 text-sm text-red-300">{tRack('loadFailed')}</p>}
      {!isLoading && !isError && rooms.length === 0 && (
        <p className="mt-4 text-sm text-sidebar-muted">{tRack('noRooms')}</p>
      )}

      {rooms.length > 0 && (
        <ul aria-label={tRack('legendLabel')} className="mt-3 flex flex-wrap gap-1.5">
          {STATUSES.map((status) => (
            <li
              key={status}
              className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-border bg-white/[0.04] px-2.5 py-1 text-xs text-slate-300"
            >
              <span className={clsx('h-2.5 w-2.5 rounded-[3px]', STATUS_CLASS[status])} aria-hidden />
              {statusLabel(status)}
              <span className="font-semibold tabular-nums text-white">
                {rooms.filter((r) => r.status === status).length}
              </span>
            </li>
          ))}
        </ul>
      )}

      {floors.map(([floor, floorRooms]) => {
        const title = floor != null ? tRooms('floorN', { floor }) : tRooms('noFloor');
        return (
          <section key={floor ?? 'none'} className="mt-5" aria-label={title}>
            <h2 className="mb-2.5 border-b border-sidebar-border pb-2 text-[15px] font-semibold text-white">
              {title}
            </h2>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
              {floorRooms.map((room) => (
                <li
                  key={room.id}
                  className="flex min-w-0 flex-col overflow-hidden rounded-xl bg-white/[0.06] ring-1 ring-inset ring-white/10"
                >
                  <div className={clsx('px-2.5 py-1.5', STATUS_CLASS[room.status])}>
                    <p className="text-base font-bold tabular-nums leading-tight">{room.roomNumber}</p>
                    <p className="truncate text-[11px] font-medium leading-tight">{statusLabel(room.status)}</p>
                  </div>
                  {room.occupied !== undefined && (
                    <p
                      className={clsx(
                        'break-words px-2.5 py-2 text-[13px] leading-snug',
                        room.occupied ? 'font-medium text-white' : 'text-sidebar-muted',
                      )}
                    >
                      {guestText(room)}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
