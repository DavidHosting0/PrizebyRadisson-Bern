import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { Icon } from './Icon';

const WIDTH = 272;
const PAD = 8;

export const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dateOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Our own calendar, under the field that opened it. */
export function Calendar({
  anchor,
  value,
  min,
  onPick,
  onClose,
}: {
  anchor: HTMLElement;
  value: string;
  min?: string;
  onPick: (iso: string) => void;
  onClose: () => void;
}) {
  const { m, intl } = useI18n();
  const today = isoOf(new Date());
  const [focus, setFocus] = useState(value || today);
  const [months, setMonths] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>();
  const shown = dateOf(focus);
  const [y, mo] = [shown.getFullYear(), shown.getMonth()];

  useLayoutEffect(() => {
    const a = anchor.getBoundingClientRect();
    const h = box.current!.offsetHeight;
    const below = a.bottom + 6;
    const top = below + h <= window.innerHeight - PAD ? below : a.top - 6 - h >= PAD ? a.top - 6 - h : window.innerHeight - PAD - h;
    setPos({ left: Math.max(PAD, Math.min(a.left + a.width / 2 - WIDTH / 2, window.innerWidth - WIDTH - PAD)), top: Math.max(PAD, top) });
  }, [anchor, months, y, mo]);
  useEffect(() => {
    if (!months) box.current?.querySelector<HTMLElement>(`[data-iso="${focus}"]`)?.focus({ preventScroll: true });
  }, [focus, months, pos]);

  const move = (days: number) => {
    const d = dateOf(focus);
    d.setDate(d.getDate() + days);
    setFocus(isoOf(d));
  };
  const turn = (by: number) => {
    const last = new Date(y, mo + by + 1, 0).getDate();
    setFocus(isoOf(new Date(y, mo + by, Math.min(shown.getDate(), last))));
  };

  const first = new Date(y, mo, 1);
  const lead = (first.getDay() + 6) % 7;
  const weeks = Math.ceil((lead + new Date(y, mo + 1, 0).getDate()) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => new Date(y, mo, 1 - lead + i));
  const round = 'grid h-8 w-8 shrink-0 place-items-center rounded-[10px] text-p-text transition hover:bg-p-tile';

  return createPortal(
    <div className="fixed inset-0 z-[120]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={box}
        role="dialog"
        aria-label={shown.toLocaleDateString(intl, { month: 'long', year: 'numeric' })}
        className="cal absolute rounded-[18px] border border-p-line bg-p-raised p-2.5 shadow-lift"
        style={{ width: WIDTH, ...(pos ?? { left: PAD, top: 0, visibility: 'hidden' }) }}
        onKeyDown={(e) => {
          const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
          if (e.key === 'Escape') onClose();
          else if (step && !months) move(step);
          else if (e.key === 'PageUp') turn(-1);
          else if (e.key === 'PageDown') turn(1);
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <div className="mb-1.5 flex items-center gap-1">
          <button type="button" className={round} aria-label={m.nav.back} onClick={() => turn(months ? -12 : -1)}>
            <Icon name="back" size={13} />
          </button>
          <button
            type="button"
            aria-expanded={months}
            onClick={() => setMonths((v) => !v)}
            className="h-8 min-w-0 flex-1 truncate rounded-[10px] text-center text-[13.5px] font-semibold tracking-[-0.01em] text-p-text transition hover:bg-p-tile"
          >
            {months ? y : shown.toLocaleDateString(intl, { month: 'long', year: 'numeric' })}
          </button>
          <button type="button" className={round} aria-label={m.common.next} onClick={() => turn(months ? 12 : 1)}>
            <Icon name="arrow" size={13} />
          </button>
        </div>
        {months ? (
          <div className="grid grid-cols-3 gap-1.5 py-1">
            {Array.from({ length: 12 }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setFocus(isoOf(new Date(y, i, Math.min(shown.getDate(), new Date(y, i + 1, 0).getDate()))));
                  setMonths(false);
                }}
                className={clsx('h-11 rounded-[11px] text-[12.5px] font-medium transition', i === mo ? 'bg-p-action text-white' : 'text-p-text hover:bg-p-tile')}
              >
                {new Date(y, i, 1).toLocaleDateString(intl, { month: 'short' }).replace('.', '')}
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-7 justify-items-center gap-y-0.5">
            {days.slice(0, 7).map((d) => (
              <span key={d.getDay()} className="pb-1 text-[11px] font-medium text-p-muted">
                {d.toLocaleDateString(intl, { weekday: 'short' }).slice(0, 2)}
              </span>
            ))}
            {days.map((d) => {
              const iso = isoOf(d);
              const on = iso === value;
              return (
                <button
                  key={iso}
                  type="button"
                  data-iso={iso}
                  tabIndex={iso === focus ? 0 : -1}
                  disabled={!!min && iso < min}
                  aria-current={iso === today ? 'date' : undefined}
                  aria-pressed={on}
                  aria-label={d.toLocaleDateString(intl, { weekday: 'long', day: 'numeric', month: 'long' })}
                  onClick={() => {
                    onPick(iso);
                    onClose();
                  }}
                  className={clsx(
                    'relative grid h-[34px] w-[34px] place-items-center rounded-[11px] text-[12.5px] tabular-nums transition focus:outline-none focus-visible:shadow-[0_0_0_2px_var(--p-focus)] disabled:pointer-events-none disabled:opacity-35',
                    on
                      ? 'bg-p-action font-semibold text-white'
                      : clsx('hover:bg-p-tile', d.getMonth() !== mo ? 'text-p-muted opacity-60' : iso === today ? 'font-semibold text-p-text' : 'text-p-text'),
                  )}
                >
                  {d.getDate()}
                  {iso === today && <span className={clsx('absolute bottom-[4px] h-[3px] w-3 rounded-full', on ? 'bg-white' : 'bg-[#e62e8a]')} />}
                </button>
              );
            })}
          </div>
        )}
        {(!min || today >= min) && (
          <button
            type="button"
            onClick={() => {
              onPick(today);
              onClose();
            }}
            className="mt-2 h-9 w-full rounded-[11px] bg-p-tile text-[12.5px] font-semibold text-p-text transition hover:bg-p-hover"
          >
            {m.panel.today}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
