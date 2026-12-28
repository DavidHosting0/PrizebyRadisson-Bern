'use client';

import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import type { OccupancyDayDto } from '@housekeeping/shared';
import {
  availabilityOf,
  dateOfKey,
  isWeekend,
  movementScale,
  type Availability,
  type ForecastSummary,
} from '@/lib/occupancy-forecast';
import { MOVE_COLOR } from './forecast-style';

const HEAD_CELL = 'sticky top-0 z-10 border-b border-sidebar-border bg-[#1F2A3B] px-2.5 py-3 text-left font-medium [@container(max-width:759.98px)]:px-1.5';

/** The card around the table is the size container. Guests are left out where it is narrow: the day card shows them. */
const GUESTS_CELL = 'hidden [@container(min-width:940px)]:table-cell';

/** Rooms left: a worded badge beside the number, or the number itself in colour where the table is narrow. */
const FREE_TONE: Record<Availability, { number: string; badge: string }> = {
  full: { number: '[@container(max-width:859.98px)]:bg-[#C2413A] [@container(max-width:859.98px)]:text-white', badge: 'bg-[#C2413A] text-white' },
  nearlyFull: {
    number: '[@container(max-width:859.98px)]:bg-amber-400/20 [@container(max-width:859.98px)]:text-amber-200',
    badge: 'bg-amber-400/20 text-amber-200',
  },
  open: { number: '', badge: '' },
};

/** Column title; the dot is the colour key of the bars below. */
function Head({ label, hint, color, className }: { label: string; hint?: string; color?: string; className?: string }) {
  return (
    <th scope="col" title={hint} className={clsx(HEAD_CELL, className)}>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        {color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />}
        {label}
      </span>
    </th>
  );
}

/** Number with a thin bar; all bars of the three movement columns share one scale and one full length. */
function MoveCell({ value, scale, color }: { value: number; scale: number; color: string }) {
  return (
    <td className="px-2.5 py-2 [@container(max-width:759.98px)]:px-1.5">
      <div className="flex items-center gap-2">
        <span className="w-8 shrink-0 text-right text-[15px] font-semibold tabular-nums text-white">{value}</span>
        <span
          className="hidden h-2 w-7 shrink-0 [@container(min-width:640px)]:block [@container(min-width:780px)_and_(max-width:899.98px)]:w-11 [@container(min-width:900px)_and_(max-width:1039.98px)]:w-14 [@container(min-width:1040px)]:w-20"
          aria-hidden
        >
          <span
            className="block h-full rounded-r-[4px]"
            style={{ width: `${(value / scale) * 100}%`, backgroundColor: color }}
          />
        </span>
      </div>
    </td>
  );
}

/** Occupied share of the house: stays and arrivals on a track of all rooms. */
function HouseMeter({ day }: { day: OccupancyDayDto }) {
  const total = Math.max(1, day.totalRooms, day.confirmed);
  return (
    <span className="hidden h-2 w-full min-w-[52px] max-w-[150px] gap-[2px] overflow-hidden rounded-full bg-[#33435A] [@container(min-width:700px)]:flex" aria-hidden>
      <span style={{ width: `${(day.stays / total) * 100}%`, backgroundColor: MOVE_COLOR.stays }} />
      <span
        className="rounded-r-[4px]"
        style={{ width: `${((day.confirmed - day.stays) / total) * 100}%`, backgroundColor: MOVE_COLOR.arrivals }}
      />
    </span>
  );
}

export function ForecastTable({
  keys,
  days,
  summary,
  today,
  selected,
  locale,
  onSelect,
}: {
  /** Every day of the period; days without a reading get an empty row. */
  keys: string[];
  days: Map<string, OccupancyDayDto>;
  summary: ForecastSummary;
  today: string;
  selected: string;
  locale: string;
  onSelect: (key: string) => void;
}) {
  const t = useTranslations('occupancyForecast');
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const dayMonth = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const scale = movementScale([...days.values()]);

  return (
    <table className="w-full border-separate border-spacing-0 text-sm">
      <caption className="sr-only">{t('title')}</caption>
      <thead className="text-xs text-sidebar-muted">
        <tr>
          <Head label={t('col.day')} className="pl-4 [@container(max-width:759.98px)]:pl-4" />
          <Head label={t('col.arrivals')} hint={t('hint.arrivals')} color={MOVE_COLOR.arrivals} />
          <Head label={t('col.departures')} hint={t('hint.departures')} color={MOVE_COLOR.departures} />
          <Head label={t('col.stays')} hint={t('hint.stays')} color={MOVE_COLOR.stays} />
          <Head label={t('col.inHouse')} hint={t('hint.inHouse')} />
          <Head label={t('col.free')} hint={t('hint.free')} />
          <Head label={t('col.guests')} hint={t('hint.guests')} className={clsx('pr-4', GUESTS_CELL)} />
        </tr>
      </thead>
      <tbody>
        {keys.map((key, i) => {
          const day = days.get(key);
          const date = dateOfKey(key);
          const active = key === selected;
          const isToday = key === today;
          const monday = i > 0 && date.getUTCDay() === 1;
          const availability = day ? availabilityOf(day) : 'open';
          return (
            <tr
              key={key}
              onClick={() => onSelect(key)}
              className={clsx(
                'group cursor-pointer transition-colors duration-tap [&>td]:border-t',
                // A clearer line where a new week starts.
                i === 0 ? '[&>td]:border-transparent' : monday ? '[&>td]:border-slate-500/60' : '[&>td]:border-sidebar-border/50',
                active ? 'bg-action/25' : isWeekend(key) ? 'bg-white/[0.035] hover:bg-white/[0.07]' : 'hover:bg-white/[0.05]',
              )}
            >
              <td className="relative py-0 pl-0 pr-3">
                {active && <span className="absolute inset-y-0 left-0 w-[3px] bg-action" aria-hidden />}
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(key);
                  }}
                  className="flex min-h-[46px] w-full items-center gap-2 whitespace-nowrap pl-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-400"
                >
                  <span className="w-10 shrink-0 font-semibold text-white">{weekday.format(date).replace('.', '')}</span>
                  <span className="text-slate-300">{dayMonth.format(date)}</span>
                  {isToday && (
                    <span className="rounded-full bg-action px-2 py-0.5 text-[11px] font-medium text-white">{t('today')}</span>
                  )}
                </button>
              </td>
              {!day ? (
                <td colSpan={6} className="px-3 py-2 text-sidebar-muted">
                  {t('noReading')}
                </td>
              ) : (
                <>
                  <MoveCell value={day.arrivals} scale={scale} color={MOVE_COLOR.arrivals} />
                  <MoveCell value={day.departures} scale={scale} color={MOVE_COLOR.departures} />
                  <MoveCell value={day.stays} scale={scale} color={MOVE_COLOR.stays} />
                  <td className="px-2.5 py-2 [@container(max-width:759.98px)]:px-1.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 shrink-0 text-right text-[15px] font-semibold tabular-nums text-white">
                        {day.confirmed}
                      </span>
                      <HouseMeter day={day} />
                      <span className="w-11 shrink-0 whitespace-nowrap text-right tabular-nums text-slate-300">{day.occupancyPercent} %</span>
                    </div>
                  </td>
                  <td className="relative whitespace-nowrap px-2.5 py-2 [@container(max-width:759.98px)]:px-1.5">
                    <span className="inline-flex w-8 justify-end text-[15px] font-semibold tabular-nums text-white">
                      <span className={clsx('-mx-2 rounded-full px-2', FREE_TONE[availability].number)}>{day.available}</span>
                    </span>
                    {availability !== 'open' && (
                      <span
                        className={clsx(
                          'ml-2 rounded-full px-2 py-0.5 text-[11px] font-medium [@container(max-width:859.98px)]:sr-only',
                          FREE_TONE[availability].badge,
                        )}
                      >
                        {t(`availability.${availability}`)}
                      </span>
                    )}
                  </td>
                  <td className={clsx('py-2 pl-2.5 pr-4', GUESTS_CELL)}>
                    <span className="inline-block w-8 text-right tabular-nums text-slate-300">{day.guests ?? '–'}</span>
                  </td>
                </>
              )}
            </tr>
          );
        })}
      </tbody>
      {summary.days > 1 && (
        <tfoot>
          <tr className="text-slate-300 [&>td]:border-t [&>td]:border-sidebar-border [&>th]:border-t [&>th]:border-sidebar-border">
            <th scope="row" className="py-3 pl-4 pr-3 text-left font-medium text-sidebar-muted">
              {t('total', { count: summary.days })}
            </th>
            <td className="px-2.5 py-3 [@container(max-width:759.98px)]:px-1.5">
              <span className="inline-block min-w-8 text-right font-semibold tabular-nums">{summary.arrivals}</span>
            </td>
            <td className="px-2.5 py-3 [@container(max-width:759.98px)]:px-1.5">
              <span className="inline-block min-w-8 text-right font-semibold tabular-nums">{summary.departures}</span>
            </td>
            <td colSpan={4} />
          </tr>
        </tfoot>
      )}
    </table>
  );
}
