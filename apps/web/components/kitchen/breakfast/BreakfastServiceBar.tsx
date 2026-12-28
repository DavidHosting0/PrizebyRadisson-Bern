'use client';

import clsx from 'clsx';
import type { ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ArrivalBucket, BreakfastTotals } from '@/lib/breakfast-board';
import { DuoDoor, DuoGuests, DuoShift } from '@/components/nav/duotone-icons';
import { IconAlertTriangle } from './BreakfastIcons';

const CARD = 'rounded-2xl border border-white/10 bg-white/[0.04] light:bg-white';

function StatCard({
  icon,
  label,
  value,
  tone = 'default',
  className,
  title,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  tone?: 'default' | 'danger';
  className?: string;
  title?: string;
}) {
  const danger = tone === 'danger';
  return (
    <div
      title={title}
      className={clsx(
        'flex min-w-0 items-center gap-2 rounded-2xl border px-3 py-2.5',
        danger ? 'border-red-400/35 bg-red-500/10' : 'border-white/10 bg-white/[0.04] light:bg-white',
        className,
      )}
    >
      <span
        className={clsx(
          'hidden h-9 w-9 shrink-0 items-center justify-center rounded-[11px] lg:flex',
          danger ? 'bg-red-500/20 text-red-300' : 'bg-[var(--fo-tile)] text-[color:var(--fo-icon)]',
        )}
      >
        {icon}
      </span>
      <span className="min-w-0">
        <span
          className={clsx(
            'line-clamp-2 text-xs leading-tight [overflow-wrap:anywhere]',
            danger ? 'text-red-300' : 'text-sidebar-muted',
          )}
        >
          {label}
        </span>
        <span
          className={clsx(
            'block text-[22px] font-bold leading-tight tabular-nums',
            danger ? 'text-red-200' : 'text-white',
          )}
        >
          {value}
        </span>
      </span>
    </div>
  );
}

function ArrivalsChart({ buckets, className }: { buckets: ArrivalBucket[]; className?: string }) {
  const t = useTranslations('kitchen.board');
  const format = useFormatter();
  const max = Math.max(1, ...buckets.map((b) => b.persons));
  const time = (ms: number) => format.dateTime(new Date(ms), { hour: '2-digit', minute: '2-digit' });
  const summary = buckets
    .map((b) => t('arrivalsBar', { time: time(b.start), count: b.persons }))
    .join(', ');
  return (
    <div className={clsx(CARD, 'flex min-w-0 flex-col justify-between px-3 py-2.5', className)}>
      <span className="truncate text-xs text-sidebar-muted">{t('arrivalsChart')}</span>
      <div role="img" aria-label={summary} className="mt-1.5 flex h-7 items-end gap-1">
        {buckets.map((b, i) => {
          const last = i === buckets.length - 1;
          return (
            <div
              key={b.start}
              title={t('arrivalsBar', { time: time(b.start), count: b.persons })}
              className={clsx(
                'flex-1 rounded-t-[3px] rounded-b-[1px]',
                b.persons === 0 ? 'bg-white/10' : last ? 'bg-[#7DB3E8] light:bg-[#5b8fc4]' : 'bg-[#7DB3E8]/55 light:bg-[#5b8fc4]/70',
              )}
              style={{ height: b.persons === 0 ? 3 : `${Math.max(14, (b.persons / max) * 100)}%` }}
            />
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[10px] leading-none text-sidebar-muted tabular-nums">
        <span>{buckets.length > 0 ? time(buckets[0].start) : ''}</span>
        <span>{buckets.length > 0 ? time(buckets[buckets.length - 1].start) : ''}</span>
      </div>
    </div>
  );
}

/**
 * Service overview: progress bar, open guests / rooms / allergy rooms, arrivals per 15 min and
 * tomorrow's booked guests. One row on a landscape tablet, two rows on portrait, compact on phones.
 */
export function BreakfastServiceBar({
  totals,
  buckets,
  showAllergies,
  tomorrowGuests,
}: {
  totals: BreakfastTotals;
  buckets: ArrivalBucket[];
  showAllergies: boolean;
  /** `undefined` while loading or when the forecast is unavailable. */
  tomorrowGuests: number | undefined;
}) {
  const t = useTranslations('kitchen.board');
  const format = useFormatter();
  const ratio = totals.totalPersons > 0 ? totals.arrivedPersons / totals.totalPersons : 0;

  return (
    <section
      aria-label={t('serviceLabel')}
      className={clsx(
        'grid shrink-0 gap-2 lg:flex lg:items-stretch',
        showAllergies ? 'grid-cols-3 md:grid-cols-6' : 'grid-cols-2 md:grid-cols-6',
      )}
    >
      <div
        className={clsx(
          CARD,
          'flex min-w-0 flex-col justify-center gap-2.5 px-4 py-2.5 lg:flex-1',
          showAllergies ? 'col-span-3' : 'col-span-2 md:col-span-4',
        )}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 truncate text-[15px] text-sidebar-muted tabular-nums">
            {t.rich('progress', {
              arrived: totals.arrivedPersons,
              total: totals.totalPersons,
              b: (chunks) => <b className="text-2xl font-bold text-white">{chunks}</b>,
            })}
          </span>
          <span className="shrink-0 text-[15px] font-bold text-emerald-300 tabular-nums">
            {format.number(ratio, { style: 'percent', maximumFractionDigits: 0 })}
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={totals.totalPersons}
          aria-valuenow={totals.arrivedPersons}
          aria-label={t('progressLabel')}
          className="h-2.5 overflow-hidden rounded-full bg-white/[0.08]"
        >
          <div
            className="h-full rounded-full bg-emerald-400 transition-[width] duration-panel ease-panel"
            style={{ width: `${Math.round(ratio * 100)}%` }}
          />
        </div>
      </div>

      <StatCard
        className="lg:w-[156px] lg:shrink-0"
        icon={<DuoGuests className="h-5 w-5" />}
        label={t('guestsOpen')}
        value={totals.openPersons}
      />
      <StatCard
        className="lg:w-[156px] lg:shrink-0"
        icon={<DuoDoor className="h-5 w-5" />}
        label={t('roomsOpen')}
        value={totals.openRooms}
      />
      {showAllergies && (
        <StatCard
          className="lg:w-[156px] lg:shrink-0"
          tone={totals.openAllergyRooms > 0 ? 'danger' : 'default'}
          icon={<IconAlertTriangle className="h-[19px] w-[19px]" />}
          label={t('allergies')}
          title={t('allergiesHint')}
          value={totals.openAllergyRooms}
        />
      )}

      <ArrivalsChart buckets={buckets} className="hidden md:col-span-4 md:flex lg:w-[176px] lg:shrink-0" />

      <div
        className={clsx(
          CARD,
          'hidden min-w-0 items-center gap-2 px-3 py-2.5 md:col-span-2 md:flex lg:w-[168px] lg:shrink-0',
        )}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[var(--fo-tile)] text-[color:var(--fo-icon)]">
          <DuoShift className="h-5 w-5" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-xs leading-tight text-sidebar-muted">{t('tomorrow')}</span>
          <span className="block text-[15px] font-semibold leading-tight text-sidebar-muted [overflow-wrap:anywhere]">
            {tomorrowGuests === undefined
              ? '–'
              : t.rich('guestsCount', {
                  count: tomorrowGuests,
                  b: (chunks) => (
                    <b className="text-[22px] font-bold text-white tabular-nums">{chunks}</b>
                  ),
                })}
          </span>
        </span>
      </div>
    </section>
  );
}
