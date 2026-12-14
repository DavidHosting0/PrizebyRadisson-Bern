'use client';

import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import type { RoomOccupancy } from '@housekeeping/shared';
import type { RoomListRow } from '@/lib/rooms-query';

/** `GET /rooms` row as the rack uses it. `occupancy` is only sent to users with RESERVATIONS_READ. */
export type RackRoom = RoomListRow & { occupancy?: RoomOccupancy | null };

export type RackOccupancyKind = 'departure' | 'departed' | 'restant';

export const RACK_OCCUPANCY_KINDS: RackOccupancyKind[] = ['departure', 'departed', 'restant'];

/** Today's guest movement for a room: departing (guest still in), departed (checked out), or staying on. */
export function rackOccupancyKind(o: RoomOccupancy | null | undefined): RackOccupancyKind | null {
  if (!o) return null;
  if (o.isDepartureToday) return o.checkOut || o.ocoDone ? 'departed' : 'departure';
  if (o.isRestant) return 'restant';
  return null;
}

const LABEL_KEY = {
  departure: 'markDeparture',
  departed: 'markDeparted',
  restant: 'markRestant',
} as const;

export function useRackOccupancyLabel() {
  const t = useTranslations('supervisor.rack');
  return (kind: RackOccupancyKind) => t(LABEL_KEY[kind]);
}

/** Small tag on a rack tile: light for today's departures, dark for stayovers. */
export function RackOccupancyTag({ kind, className }: { kind: RackOccupancyKind; className?: string }) {
  const label = useRackOccupancyLabel();
  return (
    <span
      className={clsx(
        'inline-block max-w-full truncate rounded px-[3px] py-[3px] text-[10px] font-semibold leading-none',
        kind === 'restant'
          ? 'bg-slate-900/55 text-white ring-1 ring-inset ring-white/35'
          : 'bg-white text-slate-900',
        className,
      )}
    >
      {label(kind)}
    </span>
  );
}
