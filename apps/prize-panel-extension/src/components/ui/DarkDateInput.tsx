import { useRef, useState, type InputHTMLAttributes } from 'react';
import clsx from 'clsx';
import { Icon } from '@/components/ui/Icon';
import { useI18n } from '@/i18n';
import { Calendar, dateOf } from './Calendar';

type DateInputType = 'date' | 'datetime-local' | 'month' | 'time';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> & {
  type?: DateInputType;
  size?: 'sm' | 'md';
};

/** Shows the day and opens our own calendar. */
export function DateField({
  value,
  min,
  onPick,
  size = 'sm',
  className,
  disabled,
  label,
}: {
  value: string;
  min?: string;
  onPick: (iso: string) => void;
  size?: 'sm' | 'md';
  className?: string;
  disabled?: boolean;
  label?: string;
}) {
  const { intl } = useI18n();
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={ref}
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={clsx(
          'flex w-full min-w-0 items-center gap-2 rounded-[10px] border border-p-edge bg-p-field text-left font-medium tabular-nums text-p-text transition hover:border-p-ring disabled:opacity-60',
          open && 'border-p-focus',
          size === 'sm' ? 'h-[34px] px-2 text-[11.5px]' : 'h-10 px-2.5 text-[12px]',
          className,
        )}
      >
        <Icon name="calendar" size={size === 'sm' ? 15 : 17} className="text-p-muted" />
        <span className="min-w-0 truncate">
          {value ? dateOf(value).toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' }) : '–'}
        </span>
      </button>
      {open && <Calendar anchor={ref.current!} value={value} min={min} onPick={onPick} onClose={() => { setOpen(false); ref.current?.focus(); }} />}
    </>
  );
}

/** A date to type, for days long ago (birthday). Dark-blue date field matching DarkSelect / sidebar theme (extension panel). */
export function DarkDateInput({
  type = 'date',
  size = 'sm',
  className,
  disabled,
  ...rest
}: Props) {
  return (
    <div
      className={clsx(
        'date-input-shell relative inline-flex w-full min-w-0 items-center',
        disabled && 'opacity-60',
      )}
    >
      <span
        className={clsx(
          'pointer-events-none absolute z-[1] text-p-muted',
          size === 'sm' ? 'left-2' : 'left-2.5',
        )}
        aria-hidden
      >
        <Icon name="calendar" size={size === 'sm' ? 15 : 17} />
      </span>
      <input
        type={type}
        disabled={disabled}
        className={clsx(
          'date-input w-full min-w-0 appearance-none rounded-[10px] border font-medium tabular-nums transition',
          'border-p-edge bg-p-field text-p-text',
          'hover:border-p-ring hover:bg-p-hover',
          'focus:border-p-focus focus:outline-none',
          'disabled:cursor-not-allowed',
          size === 'sm' ? 'min-h-[34px] py-1 pl-[29px] pr-1.5 text-[11.5px]' : 'min-h-[40px] py-1.5 pl-9 pr-2.5 text-[12px]',
          className,
        )}
        {...rest}
      />
    </div>
  );
}
