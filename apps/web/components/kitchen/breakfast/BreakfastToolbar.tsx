'use client';

import clsx from 'clsx';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import type { BreakfastFilter } from '@/lib/breakfast-board';
import { IconClock, IconSun, IconTextSize } from './BreakfastIcons';

/** Segmented control Open / Here / All with counts. */
export function BreakfastFilterTabs({
  value,
  counts,
  onChange,
  className,
}: {
  value: BreakfastFilter;
  counts: Record<BreakfastFilter, number>;
  onChange: (next: BreakfastFilter) => void;
  className?: string;
}) {
  const t = useTranslations('kitchen.board');
  const items: { id: BreakfastFilter; label: string }[] = [
    { id: 'open', label: t('filterOpen') },
    { id: 'arrived', label: t('filterArrived') },
    { id: 'all', label: t('filterAll') },
  ];
  return (
    <div
      role="group"
      aria-label={t('filterLabel')}
      className={clsx(
        'flex gap-1 rounded-[14px] border border-white/10 bg-white/[0.04] p-1 light:bg-white',
        className,
      )}
    >
      {items.map((item) => {
        const on = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(item.id)}
            className={clsx(
              'flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[10px] pl-4 pr-3 text-[15px] font-semibold transition-colors duration-tap',
              on ? 'bg-action text-white' : 'text-slate-300 hover:bg-white/[0.05]',
            )}
          >
            {item.label}
            <span
              className={clsx(
                'min-w-[1.75rem] rounded-full px-2 py-0.5 text-xs font-bold tabular-nums',
                on ? 'bg-white/[0.22] text-white' : 'bg-white/[0.08] text-slate-300',
              )}
            >
              {counts[item.id]}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Service date and a live clock (hotel time zone, from the intl provider). */
export function BreakfastClock({ serviceDate }: { serviceDate: string | undefined }) {
  const format = useFormatter();
  const now = useNow({ updateInterval: 15_000 });
  return (
    <span className="flex items-center gap-2 text-white">
      {serviceDate && (
        <span className="hidden text-sm font-medium text-sidebar-muted xl:inline">
          {format.dateTime(new Date(`${serviceDate}T12:00:00Z`), {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            timeZone: 'UTC',
          })}
        </span>
      )}
      <IconClock className="h-[18px] w-[18px] text-sidebar-muted" />
      <time className="text-[22px] font-bold tracking-[0.02em] tabular-nums">
        {format.dateTime(now, { hour: '2-digit', minute: '2-digit' })}
      </time>
    </span>
  );
}

/** Kiosk switches: keep the screen on (hidden where unsupported) and large text. */
export function BreakfastKioskControls({
  wakeSupported,
  wakeEnabled,
  onToggleWake,
  large,
  onToggleLarge,
  compact = false,
}: {
  wakeSupported: boolean;
  wakeEnabled: boolean;
  onToggleWake: () => void;
  large: boolean;
  onToggleLarge: () => void;
  /** Wake button without its text label (narrower layouts; the label stays as aria-label/title). */
  compact?: boolean;
}) {
  const t = useTranslations('kitchen.kiosk');
  return (
    <span className="flex items-center gap-1.5">
      {wakeSupported && (
        <button
          type="button"
          onClick={onToggleWake}
          aria-pressed={wakeEnabled}
          aria-label={compact ? t('keepAwake') : undefined}
          title={t('keepAwakeHint')}
          className={clsx(
            'flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-[13px] font-semibold transition-colors duration-tap',
            wakeEnabled
              ? 'border-amber-300/40 bg-amber-400/[0.12] text-amber-100'
              : 'border-sidebar-border text-slate-300 hover:bg-white/[0.05]',
          )}
        >
          <IconSun className="h-[18px] w-[18px] shrink-0" />
          {!compact && <span className="whitespace-nowrap">{t('keepAwake')}</span>}
          <span
            aria-hidden
            className={clsx(
              'relative h-5 w-9 shrink-0 rounded-full transition-colors duration-tap',
              wakeEnabled ? 'bg-amber-400/80' : 'bg-white/15',
            )}
          >
            <span
              className={clsx(
                'absolute top-0.5 h-4 w-4 rounded-full bg-white transition-[left] duration-tap',
                wakeEnabled ? 'left-[18px]' : 'left-0.5',
              )}
            />
          </span>
        </button>
      )}
      <button
        type="button"
        onClick={onToggleLarge}
        aria-pressed={large}
        aria-label={t('largeText')}
        title={t('largeText')}
        className={clsx(
          'flex h-11 w-11 items-center justify-center rounded-xl border transition-colors duration-tap',
          large
            ? 'border-[#7DB3E8]/50 bg-action/40 text-white'
            : 'border-sidebar-border text-slate-300 hover:bg-white/[0.05]',
        )}
      >
        <IconTextSize className="h-[22px] w-[22px]" />
      </button>
    </span>
  );
}
