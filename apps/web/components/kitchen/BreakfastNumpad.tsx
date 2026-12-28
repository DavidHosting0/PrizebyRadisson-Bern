'use client';

import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { IconBackspace } from './breakfast/BreakfastIcons';

export const BREAKFAST_ROOM_MAX_DIGITS = 4;

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const;
type Key = (typeof KEYS)[number];

export function BreakfastNumpad({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  className?: string;
}) {
  const t = useTranslations('kitchen');

  function press(key: Key) {
    if (key === 'clear') {
      onChange('');
      return;
    }
    if (key === 'back') {
      onChange(value.slice(0, -1));
      return;
    }
    if (value.length >= BREAKFAST_ROOM_MAX_DIGITS) return;
    onChange(value + key);
  }

  return (
    <div className={clsx('grid shrink-0 grid-cols-3 gap-2', className)}>
      {KEYS.map((key) => {
        const isFn = key === 'clear' || key === 'back';
        return (
          <button
            key={key}
            type="button"
            onClick={() => press(key)}
            aria-label={
              key === 'clear' ? t('numpad.clear') : key === 'back' ? t('numpad.backspace') : undefined
            }
            className={clsx(
              'flex h-[52px] items-center justify-center rounded-[14px] border font-semibold tabular-nums transition duration-tap active:scale-[0.97]',
              isFn
                ? 'border-white/10 bg-white/[0.03] text-sidebar-muted hover:bg-white/[0.06]'
                : 'border-white/[0.14] bg-white/[0.09] text-2xl text-white hover:bg-white/[0.14] light:bg-white light:hover:bg-[#f0f3f7]',
            )}
          >
            {key === 'clear' && <span className="text-[15px] font-bold tracking-wide">C</span>}
            {key === 'back' && <IconBackspace className="h-[26px] w-[26px]" strokeWidth={1.9} />}
            {!isFn && key}
          </button>
        );
      })}
    </div>
  );
}
