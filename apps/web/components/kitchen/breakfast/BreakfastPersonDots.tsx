import clsx from 'clsx';

const MAX_DOTS = 6;

/** One dot per booked person: filled = arrived, ring = still expected. */
export function BreakfastPersonDots({
  total,
  arrived,
  size = 'sm',
}: {
  total: number;
  arrived: number;
  size?: 'sm' | 'md';
}) {
  const shown = Math.min(total, MAX_DOTS);
  const extra = total - shown;
  const done = arrived >= total;
  return (
    <span className="flex shrink-0 items-center gap-1" aria-hidden>
      {Array.from({ length: shown }, (_, i) => (
        <span
          key={i}
          className={clsx(
            'box-border rounded-full',
            size === 'sm' ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5',
            i < arrived
              ? done
                ? 'bg-emerald-400'
                : 'bg-[#7DB3E8]'
              : 'border-2 border-slate-500',
          )}
        />
      ))}
      {extra > 0 && <span className="text-xs font-semibold text-sidebar-muted">+{extra}</span>}
    </span>
  );
}
