'use client';

import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import type { OccupancyDayDto } from '@housekeeping/shared';
import { dateOfKey, daysBetween, houseParts } from '@/lib/occupancy-forecast';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { HOUSE_PART_STYLE, MOVE_COLOR } from './forecast-style';

function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0';
}

function Tile({ label, value, sub, color, hint }: { label: string; value: number; sub?: string | null; color?: string; hint: string }) {
  return (
    <div className="rounded-[10px] bg-white/[0.045] px-3.5 py-3" title={hint}>
      <dt className="flex items-center gap-1.5 text-xs text-slate-300">
        {color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />}
        {label}
      </dt>
      <dd>
        <span className="mt-1 block text-[28px] font-semibold leading-none text-white">{value}</span>
        <span className="mt-1.5 block min-h-4 text-xs text-sidebar-muted">{sub}</span>
      </dd>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-sidebar-muted">{label}</dt>
      <dd className="font-medium tabular-nums text-slate-100">{value}</dd>
    </div>
  );
}

/** All rooms of the house that night, split into who is in them. */
function HouseBar({ day }: { day: OccupancyDayDto }) {
  const t = useTranslations('occupancyForecast');
  const parts = houseParts(day);
  const sum = parts.reduce((n, p) => n + p.rooms, 0);
  const label = (p: (typeof parts)[number]) => `${t(`house.${p.id}`)}: ${t('rooms', { count: p.rooms })}`;
  return (
    <div>
      <div className="flex h-7 gap-[2px]" role="img" aria-label={parts.map(label).join(', ')}>
        {parts.map((p) => (
          <span
            key={p.id}
            title={label(p)}
            className="flex min-w-[3px] items-center rounded-[4px] text-xs font-semibold"
            style={{
              flexGrow: p.rooms,
              flexBasis: 0,
              backgroundColor: HOUSE_PART_STYLE[p.id].background,
              color: HOUSE_PART_STYLE[p.id].ink,
            }}
          >
            {/* Narrow parts stay blank; the number is in the tile and in the tooltip. */}
            {p.rooms / sum >= 0.12 && <span className="pl-2">{p.rooms}</span>}
          </span>
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
        {parts.map((p) => (
          <li key={p.id} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: HOUSE_PART_STYLE[p.id].background }} aria-hidden />
            {t(`house.${p.id}`)}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DayDetail({
  dateKey,
  day,
  today,
  locale,
}: {
  dateKey: string;
  day: OccupancyDayDto | undefined;
  today: string;
  locale: string;
}) {
  const t = useTranslations('occupancyForecast');
  const date = dateOfKey(dateKey);
  const offset = daysBetween(today, dateKey);
  const relative =
    offset === 0
      ? t('today')
      : offset === 1
        ? t('tomorrow')
        : offset === -1
          ? t('yesterday')
          : offset > 0
            ? t('inDays', { count: offset })
            : t('daysAgo', { count: -offset });
  const guests = (n: number | null | undefined) => (n == null ? null : t('guests', { count: n }));
  const pickup = (n: number | null) => (n == null ? '–' : t('roomsDelta', { value: signed(n) }));

  return (
    <section className={clsx(APP_DARK_CARD, 'p-4 [@container(min-width:1280px)]:p-5')} aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-white first-letter:uppercase">
            {new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(date)}
          </h2>
          <p className="text-sm text-slate-300">
            {new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date)}
          </p>
        </div>
        <span
          className={clsx(
            'shrink-0 rounded-full px-2.5 py-1 text-xs font-medium',
            offset === 0 ? 'bg-action text-white' : 'bg-white/10 text-slate-200',
          )}
        >
          {relative}
        </span>
      </div>

      {!day ? (
        <p className="mt-6 text-sm text-sidebar-muted">{t('noReadingDay')}</p>
      ) : (
        <div className="mt-5 grid gap-x-8 gap-y-5 [@container(min-width:640px)_and_(max-width:979.98px)]:grid-cols-2">
          <div className="space-y-4">
            <div className="flex items-end gap-3">
              <span className="whitespace-nowrap text-5xl font-semibold leading-none tracking-tight text-white">{day.occupancyPercent} %</span>
              <span className="pb-0.5 text-sm leading-snug text-slate-300">
                {t('occupied', { count: day.confirmed, total: day.totalRooms })}
              </span>
            </div>
            <HouseBar day={day} />
          </div>

          <dl className="grid grid-cols-2 content-start gap-2.5 [@container(min-width:640px)_and_(max-width:979.98px)]:row-span-2">
            <Tile
              label={t('col.arrivals')}
              value={day.arrivals}
              sub={guests(day.guestsIn)}
              color={MOVE_COLOR.arrivals}
              hint={t('hint.arrivals')}
            />
            <Tile
              label={t('col.departures')}
              value={day.departures}
              sub={guests(day.guestsOut)}
              color={MOVE_COLOR.departures}
              hint={t('hint.departures')}
            />
            <Tile label={t('col.inHouse')} value={day.confirmed} sub={guests(day.guests)} hint={t('hint.inHouse')} />
            <Tile label={t('col.free')} value={day.available} sub={t('ofRooms', { total: day.totalRooms })} hint={t('hint.free')} />
          </dl>

          <dl className="divide-y divide-sidebar-border/50 text-sm">
            <Row label={t('col.stays')} value={t('rooms', { count: day.stays })} />
            <Row label={t('detail.blocked')} value={t('rooms', { count: day.blocked })} />
            {day.adults != null && (
              <Row
                label={t('detail.guests')}
                value={t('detail.guestsValue', { adults: day.adults, children: (day.children ?? 0) + (day.infants ?? 0) })}
              />
            )}
            {day.groupRooms > 0 && <Row label={t('detail.groups')} value={t('rooms', { count: day.groupRooms })} />}
            {day.tentative > 0 && <Row label={t('detail.tentative')} value={t('rooms', { count: day.tentative })} />}
            {offset >= 0 && (
              <>
                <Row label={t('detail.pickup24h')} value={pickup(day.pickup24h)} />
                <Row label={t('detail.pickup7d')} value={pickup(day.pickup7d)} />
              </>
            )}
          </dl>
        </div>
      )}
    </section>
  );
}
