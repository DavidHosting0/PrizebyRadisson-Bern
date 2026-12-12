'use client';

import clsx from 'clsx';
import { useFormatter, useTranslations } from 'next-intl';
import type { BreakfastDayEntryDto } from '@housekeeping/shared';
import type { BreakfastRoomWishes } from '@/lib/breakfast-board';
import { BreakfastPersonDots } from './BreakfastPersonDots';
import { BreakfastWishChips } from './BreakfastWishChips';
import { IconCheck, IconCheckCircleSolid } from './BreakfastIcons';

type RoomProps = {
  entry: BreakfastDayEntryDto;
  wishes: BreakfastRoomWishes | undefined;
  /** User may not read wish details: show one neutral chip when the room has an open wish. */
  genericWish: boolean;
  large: boolean;
};

function useRoomStatusText(entry: BreakfastDayEntryDto) {
  const t = useTranslations('kitchen');
  const format = useFormatter();
  if (entry.servedAt) {
    const time = format.dateTime(new Date(entry.servedAt), { hour: '2-digit', minute: '2-digit' });
    return t('board.arrivedAt', { count: entry.persons, time });
  }
  return t('persons', { count: entry.persons });
}

/** Tablet grid tile. Tapping selects the room in the check-in panel. */
export function BreakfastRoomTile({
  entry,
  wishes,
  genericWish,
  large,
  selected,
  onSelect,
}: RoomProps & { selected: boolean; onSelect: () => void }) {
  const served = entry.servedAt != null;
  const allergy = !served && Boolean(wishes?.hasAllergy);
  const status = useRoomStatusText(entry);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={clsx(
        'flex min-h-[116px] flex-col gap-2 rounded-2xl border px-3.5 py-3 text-left text-white transition duration-tap active:scale-[0.98]',
        served
          ? 'border-emerald-400/35 bg-emerald-500/[0.09]'
          : allergy
            ? 'border-red-400/55 bg-sidebar'
            : 'border-sidebar-border bg-sidebar hover:border-[#4A5D78]',
        selected && 'outline outline-[3px] outline-offset-2 outline-[#7DB3E8]',
      )}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span
          className={clsx(
            'font-bold leading-none tracking-[0.01em] tabular-nums',
            large ? 'text-[40px]' : 'text-[30px]',
            served && 'text-emerald-200',
          )}
        >
          {entry.room.roomNumber}
        </span>
        {served && <IconCheckCircleSolid className="h-[26px] w-[26px] shrink-0" />}
      </span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <BreakfastPersonDots total={entry.persons} arrived={served ? entry.persons : 0} />
        <span
          className={clsx(
            'whitespace-nowrap font-medium',
            large ? 'text-base' : 'text-sm',
            served ? 'text-emerald-300' : 'text-slate-300',
          )}
        >
          {status}
        </span>
      </span>
      <BreakfastWishChips
        tags={wishes?.tags ?? []}
        fallbackWish={genericWish && entry.hasOpenWish}
        size={large ? 'md' : 'sm'}
      />
    </button>
  );
}

/** Phone list row: tap opens the check-in sheet, the "Here" button checks in the whole room at once. */
export function BreakfastRoomRow({
  entry,
  wishes,
  genericWish,
  large,
  canWrite,
  onOpen,
  onQuickArrive,
}: RoomProps & { canWrite: boolean; onOpen: () => void; onQuickArrive: () => void }) {
  const t = useTranslations('kitchen.checkIn');
  const served = entry.servedAt != null;
  const allergy = !served && Boolean(wishes?.hasAllergy);
  const status = useRoomStatusText(entry);

  return (
    <li
      className={clsx(
        'flex items-stretch gap-2 rounded-2xl border',
        served
          ? 'border-emerald-400/35 bg-emerald-500/[0.09]'
          : allergy
            ? 'border-red-400/55 bg-sidebar'
            : 'border-sidebar-border bg-sidebar',
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-3.5 text-left text-white"
      >
        <span
          className={clsx(
            'w-[3.25ch] shrink-0 font-bold leading-none tabular-nums',
            large ? 'text-[32px]' : 'text-2xl',
            served && 'text-emerald-200',
          )}
        >
          {entry.room.roomNumber}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex items-center gap-2">
            <BreakfastPersonDots total={entry.persons} arrived={served ? entry.persons : 0} />
            <span
              className={clsx(
                'truncate font-medium',
                large ? 'text-base' : 'text-sm',
                served ? 'text-emerald-300' : 'text-slate-300',
              )}
            >
              {status}
            </span>
          </span>
          <BreakfastWishChips
            tags={wishes?.tags ?? []}
            fallbackWish={genericWish && entry.hasOpenWish}
            size={large ? 'md' : 'sm'}
          />
        </span>
      </button>
      <span className="flex shrink-0 items-center pr-2.5">
        {served ? (
          <IconCheckCircleSolid className="h-7 w-7" />
        ) : canWrite ? (
          <button
            type="button"
            onClick={onQuickArrive}
            aria-label={t('quickArrivedAria', { room: entry.room.roomNumber, count: entry.persons })}
            className="flex min-h-[48px] items-center gap-1.5 rounded-xl bg-action px-3.5 text-[15px] font-bold text-white transition duration-tap active:scale-[0.97]"
          >
            <IconCheck className="h-[18px] w-[18px]" strokeWidth={2.6} />
            {t('quickArrived')}
          </button>
        ) : null}
      </span>
    </li>
  );
}

/** Placeholder tiles while the first load is running. */
export function BreakfastTileSkeleton({ rows }: { rows: boolean }) {
  return (
    <>
      {Array.from({ length: 8 }, (_, i) => (
        <div
          key={i}
          aria-hidden
          className={clsx(
            'animate-pulse rounded-2xl border border-white/5 bg-white/[0.04]',
            rows ? 'h-16' : 'h-[116px]',
          )}
        />
      ))}
    </>
  );
}
