'use client';

import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import type { EventRadarEventDto, OccupancyChangeDto, OccupancyHistoryPointDto } from '@housekeeping/shared';
import { useEventRadarOccupancyDay } from '@/lib/hooks/useEventRadar';
import { CategoryIcon, CITY_KEY, occupancyColor, SIZE_KEY, SIZE_STYLE } from './event-radar-style';
import { formatEventRange } from './EventDetailPanel';

function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0';
}

function Fact({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-white/[0.04] px-2.5 py-2" title={hint}>
      <dt className="text-[10px] uppercase tracking-wide text-sidebar-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-100">{value}</dd>
    </div>
  );
}

/** Step chart of confirmed rooms over the reading times. */
function BookingCurve({
  points,
  total,
  locale,
}: {
  points: OccupancyHistoryPointDto[];
  total: number;
  locale: string;
}) {
  const W = 340;
  const H = 120;
  const PAD = { l: 30, r: 8, t: 8, b: 20 };
  const dayFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric' });
  if (points.length < 2) return null;
  const t0 = new Date(points[0].at).getTime();
  const t1 = new Date(points[points.length - 1].at).getTime();
  const values = points.map((p) => p.confirmed);
  const lo = Math.max(0, Math.min(...values) - 5);
  const hi = Math.min(total || Infinity, Math.max(...values) + 5);
  const span = Math.max(1, hi - lo);
  const x = (at: string) => PAD.l + ((new Date(at).getTime() - t0) / Math.max(1, t1 - t0)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - lo) / span) * (H - PAD.t - PAD.b);
  let d = `M ${x(points[0].at)} ${y(points[0].confirmed)}`;
  for (let i = 1; i < points.length; i++) {
    d += ` H ${x(points[i].at)} V ${y(points[i].confirmed)}`;
  }
  const area = `${d} V ${H - PAD.b} H ${PAD.l} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-hidden>
      <line x1={PAD.l} x2={W - PAD.r} y1={y(hi)} y2={y(hi)} stroke="rgba(148,163,184,0.18)" />
      <line x1={PAD.l} x2={W - PAD.r} y1={y(lo)} y2={y(lo)} stroke="rgba(148,163,184,0.18)" />
      <text x={PAD.l - 6} y={y(hi) + 4} textAnchor="end" className="fill-slate-400 text-[10px]">
        {hi}
      </text>
      <text x={PAD.l - 6} y={y(lo) + 4} textAnchor="end" className="fill-slate-400 text-[10px]">
        {lo}
      </text>
      <path d={area} fill="rgba(14,165,233,0.15)" />
      <path d={d} fill="none" stroke="var(--chart-blue)" strokeWidth={2} strokeLinejoin="round" />
      <text x={PAD.l} y={H - 5} className="fill-slate-400 text-[10px]">
        {dayFmt.format(new Date(t0))}
      </text>
      <text x={W - PAD.r} y={H - 5} textAnchor="end" className="fill-slate-400 text-[10px]">
        {dayFmt.format(new Date(t1))}
      </text>
    </svg>
  );
}

export function DayPanel({
  dateKey,
  events,
  locale,
  onClose,
  onSelectEvent,
}: {
  dateKey: string;
  /** Visible events overlapping this day. */
  events: EventRadarEventDto[];
  locale: string;
  onClose: () => void;
  onSelectEvent: (id: string) => void;
}) {
  const t = useTranslations('eventRadar');
  const query = useEventRadarOccupancyDay(dateKey);
  const [showAll, setShowAll] = useState(false);
  const date = useMemo(() => {
    const [y, m, d] = dateKey.split('-').map(Number);
    return new Date(y, m - 1, d);
  }, [dateKey]);
  const titleFmt = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const stampFmt = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
  const groupFmt = useMemo(
    () => new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'numeric' }),
    [locale],
  );
  const timeFmt = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });

  const current = query.data?.current ?? null;
  const changes = query.data?.changes ?? [];
  const shown = showAll ? changes : changes.slice(0, 40);

  // Changes grouped by the local day of the reading that showed them (newest first).
  const groups = useMemo(() => {
    const out: Array<{ key: string; label: string; net: number; items: OccupancyChangeDto[] }> = [];
    for (const c of shown) {
      const d = new Date(c.at);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      let g = out.find((x) => x.key === key);
      if (!g) {
        g = { key, label: groupFmt.format(d), net: 0, items: [] };
        out.push(g);
      }
      g.items.push(c);
      g.net += c.delta;
    }
    return out;
  }, [shown, groupFmt]);

  const color = current ? occupancyColor(current.occupancyPercent) : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-start gap-3 border-b border-sidebar-border/60 p-4">
        <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-sky-600 text-white">
          <span className="text-[10px] font-medium uppercase leading-none">
            {new Intl.DateTimeFormat(locale, { month: 'short' }).format(date).replace('.', '')}
          </span>
          <span className="text-lg font-bold leading-tight">{date.getDate()}</span>
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold capitalize leading-snug text-white">{titleFmt.format(date)}</h2>
          <p className="mt-0.5 text-sm text-sidebar-muted">{t('day.subtitle', { count: events.length })}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('detail.close')}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn text-sidebar-muted hover:bg-white/10 hover:text-white"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <div className="sidebar-scroll min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        <section>
          <p className="text-[11px] uppercase tracking-wide text-sidebar-muted">{t('day.occupancy')}</p>
          {query.isLoading ? (
            <p className="mt-2 text-sm text-sidebar-muted">{t('loading')}</p>
          ) : !current ? (
            <p className="mt-2 text-sm text-sidebar-muted">{t('day.noOccupancy')}</p>
          ) : (
            <>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-bold tabular-nums text-white">{current.occupancyPercent}%</span>
                <span className="text-sm text-slate-300">
                  {t('day.roomsSold', { confirmed: current.confirmed, total: current.totalRooms })}
                </span>
              </div>
              <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-white/10">
                <span style={{ width: `${(current.confirmed / current.totalRooms) * 100}%`, backgroundColor: color!.bar }} />
                <span
                  className="bg-sky-300/40"
                  style={{ width: `${(current.tentative / current.totalRooms) * 100}%` }}
                  title={t('day.tentative')}
                />
                <span
                  className="ml-auto bg-slate-500/70"
                  style={{ width: `${(current.blocked / current.totalRooms) * 100}%` }}
                  title={t('day.blocked')}
                />
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2">
                <Fact label={t('day.free')} value={current.available} />
                <Fact label={t('day.arrivals')} value={current.arrivals} />
                <Fact label={t('day.departures')} value={current.departures} />
                <Fact label={t('day.tentative')} value={current.tentative} />
                <Fact label={t('day.groups')} value={current.groupRooms} />
                <Fact label={t('day.blocked')} value={current.blocked} hint={t('day.blockedHint')} />
              </dl>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {(['pickup24h', 'pickup7d'] as const).map((k) => {
                  const v = current[k];
                  return (
                    <div key={k} className="rounded-lg border border-sidebar-border/60 px-2.5 py-2">
                      <p className="text-[10px] uppercase tracking-wide text-sidebar-muted">{t(`day.${k}`)}</p>
                      <p
                        className={clsx(
                          'mt-0.5 text-sm font-semibold tabular-nums',
                          v == null ? 'text-sidebar-muted' : v > 0 ? 'text-emerald-300' : v < 0 ? 'text-rose-300' : 'text-slate-200',
                        )}
                      >
                        {v == null ? '–' : t('day.roomsDelta', { value: signed(v) })}
                      </p>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-sidebar-muted">
                {t('day.asOf', { time: stampFmt.format(new Date(current.capturedAt)), count: query.data?.readings ?? 0 })}
              </p>
            </>
          )}
        </section>

        {query.data && query.data.points.length >= 2 && current && (
          <section>
            <p className="text-[11px] uppercase tracking-wide text-sidebar-muted">{t('day.curve')}</p>
            <div className="mt-1.5 rounded-lg bg-white/[0.03] p-2">
              <BookingCurve points={query.data.points} total={current.totalRooms} locale={locale} />
            </div>
          </section>
        )}

        {current && (
          <section>
            <p className="text-[11px] uppercase tracking-wide text-sidebar-muted">{t('day.changes')}</p>
            <p className="mt-0.5 text-[11px] text-sidebar-muted">{t('day.changesHint')}</p>
            {changes.length === 0 ? (
              <p className="mt-2 text-sm text-sidebar-muted">{t('day.noChanges')}</p>
            ) : (
              <div className="mt-2 space-y-3">
                {groups.map((g) => (
                  <div key={g.key}>
                    <div className="flex items-center justify-between border-b border-sidebar-border/50 pb-1 text-xs">
                      <span className="font-semibold capitalize text-slate-200">{g.label}</span>
                      <span className={clsx('font-semibold tabular-nums', g.net > 0 ? 'text-emerald-300' : g.net < 0 ? 'text-rose-300' : 'text-slate-400')}>
                        {t('day.roomsDelta', { value: signed(g.net) })}
                      </span>
                    </div>
                    <ul className="mt-1 space-y-0.5">
                      {g.items.map((c) => (
                        <li key={c.at} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 py-0.5 text-xs">
                          <span className="tabular-nums text-slate-300">
                            {t('day.between', {
                              from: timeFmt.format(new Date(c.previousAt)),
                              to: timeFmt.format(new Date(c.at)),
                            })}
                          </span>
                          <span className="tabular-nums text-sidebar-muted">
                            {c.tentativeDelta !== 0 && t('day.tentativeDelta', { value: signed(c.tentativeDelta) })}
                          </span>
                          <span
                            className={clsx(
                              'w-[5.5rem] text-right font-semibold tabular-nums',
                              c.delta > 0 ? 'text-emerald-300' : c.delta < 0 ? 'text-rose-300' : 'text-slate-400',
                            )}
                          >
                            {signed(c.delta)} → {c.confirmed}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {changes.length > shown.length && (
                  <button
                    type="button"
                    className="text-xs font-medium text-sky-300 hover:text-sky-200"
                    onClick={() => setShowAll(true)}
                  >
                    {t('day.showAll', { count: changes.length })}
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        <section>
          <p className="text-[11px] uppercase tracking-wide text-sidebar-muted">{t('day.events')}</p>
          {events.length === 0 ? (
            <p className="mt-2 text-sm text-sidebar-muted">{t('day.noEvents')}</p>
          ) : (
            <ul className="mt-1.5 space-y-1">
              {events.map((ev) => {
                const style = SIZE_STYLE[ev.size];
                const place = [ev.venue, ev.city !== 'CH' ? t(CITY_KEY[ev.city]) : null].filter(Boolean).join(' · ');
                return (
                  <li key={ev.id}>
                    <button
                      type="button"
                      onClick={() => onSelectEvent(ev.id)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-white/[0.06]"
                    >
                      <span className={clsx('flex h-7 w-7 shrink-0 items-center justify-center rounded-md', style.solid, style.text)}>
                        <CategoryIcon category={ev.category} className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-white">{ev.title}</span>
                        <span className="block truncate text-xs text-sidebar-muted">
                          {[place, formatEventRange(ev, locale)].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className={clsx('shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold', style.badge)}>
                        {t(SIZE_KEY[ev.size])}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
