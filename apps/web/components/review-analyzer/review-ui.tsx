'use client';

import clsx from 'clsx';
import { useCallback, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import type { ReviewScoreBands } from '@housekeeping/shared';
import { useLocale } from '@/lib/locale-context';
import { formatDelta } from '@/lib/review-periods';
import { SCORE_BANDS } from './review-style';

/** Row of choices of which exactly one is active. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ value: T; label: string }>;
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex max-w-full overflow-x-auto rounded-btn border border-sidebar-border bg-sidebar p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={clsx(
            'min-h-[34px] shrink-0 rounded-lg px-3 text-[13px] font-medium transition-colors',
            o.value === value ? 'bg-white/[0.12] text-white' : 'text-sidebar-muted hover:text-white',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Change of an average; arrow and sign carry the meaning, the colour only supports it. */
export function DeltaText({ delta, className }: { delta: number | null; className?: string }) {
  const { locale } = useLocale();
  const text = formatDelta(delta, locale);
  if (text == null || delta == null) return <span className={clsx('text-sidebar-muted', className)}>–</span>;
  return (
    <span
      className={clsx(
        'whitespace-nowrap tabular-nums',
        delta > 0 ? 'text-emerald-300' : delta < 0 ? 'text-rose-300' : 'text-sidebar-muted',
        className,
      )}
    >
      {delta > 0 ? '▲ ' : delta < 0 ? '▼ ' : ''}
      {text}
    </span>
  );
}

export function StatTile({ label, value, children }: { label: string; value: ReactNode; children?: ReactNode }) {
  return (
    <div className="rounded-card border border-sidebar-border/60 bg-sidebar/40 px-4 py-3">
      <p className="text-xs text-sidebar-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-white">{value}</p>
      {children ? <div className="mt-1 text-xs text-sidebar-muted">{children}</div> : null}
    </div>
  );
}

/** "9–10: 12 · 7–8: 5 · 1–6: 1" as one thin bar; the numbers are in the tooltip and for screen readers. */
export function BandBar({ bands, className }: { bands: ReviewScoreBands; className?: string }) {
  const bandLabel = useBandLabel();
  const total = bands.top + bands.middle + bands.low;
  if (!total) return null;
  const text = SCORE_BANDS.map((b) => `${bandLabel(b.key)}: ${bands[b.key]}`).join(' · ');
  return (
    <div className={clsx('flex h-2 gap-0.5', className)} role="img" aria-label={text} title={text}>
      {SCORE_BANDS.filter((b) => bands[b.key] > 0).map((b) => (
        <span key={b.key} className="rounded-sm" style={{ background: b.color, flexGrow: bands[b.key], flexBasis: 0 }} />
      ))}
    </div>
  );
}

export function useBandLabel(): (key: keyof ReviewScoreBands) => string {
  const t = useTranslations('reviews');
  return (key) => t(`bands.${key}`);
}

/** Week and quarter names in the language of the page, for lib/review-periods. */
export function usePeriodNames() {
  const t = useTranslations('reviews');
  return useCallback((key: 'week' | 'quarter', values: { number: number }) => t(`periodNames.${key}`, values), [t]);
}

export function Legend({ items }: { items: Array<{ label: string; color: string; dashed?: boolean; line?: boolean }> }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-sidebar-muted">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          {i.line ? (
            <span
              className="w-4 border-t-2"
              style={{ borderColor: i.color, borderStyle: i.dashed ? 'dashed' : 'solid' }}
            />
          ) : (
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          )}
          {i.label}
        </li>
      ))}
    </ul>
  );
}
