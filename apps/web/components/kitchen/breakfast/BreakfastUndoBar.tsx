'use client';

import clsx from 'clsx';
import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { IconCheckCircleSolid, IconUndo } from './BreakfastIcons';

export const BREAKFAST_UNDO_MS = 6_000;

export type BreakfastUndoState = {
  /** Changes on every check-in so the timer restarts. */
  key: number;
  entryId: string;
  roomNumber: string;
  persons: number;
};

/** Confirmation after a check-in, with a short window to take it back. */
export function BreakfastUndoBar({
  undo,
  onUndo,
  onExpire,
  className,
}: {
  undo: BreakfastUndoState;
  onUndo: () => void;
  onExpire: () => void;
  className?: string;
}) {
  const t = useTranslations('kitchen.undo');

  useEffect(() => {
    const id = window.setTimeout(onExpire, BREAKFAST_UNDO_MS);
    return () => window.clearTimeout(id);
  }, [undo.key, onExpire]);

  return (
    <div
      role="status"
      className={clsx(
        'z-20 flex items-center gap-3 rounded-2xl border border-emerald-400/45 bg-[#0B2A22] py-2 pl-3.5 pr-2 shadow-[0_8px_32px_rgba(0,0,0,0.45)]',
        className,
      )}
    >
      <IconCheckCircleSolid className="h-[22px] w-[22px] shrink-0" />
      <span className="mr-1 min-w-0 flex-1 truncate text-sm font-semibold text-emerald-100 sm:text-base">
        {t('arrived', { room: undo.roomNumber, count: undo.persons })}
      </span>
      <button
        type="button"
        onClick={onUndo}
        className="flex min-h-[48px] shrink-0 items-center gap-2 rounded-xl bg-white/[0.12] px-3 text-[15px] sm:px-4 font-bold text-white transition duration-tap hover:bg-white/20 active:scale-[0.97]"
      >
        <IconUndo className="h-[18px] w-[18px]" strokeWidth={2.2} />
        {t('action')}
      </button>
    </div>
  );
}
