'use client';

import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useTranslations } from 'next-intl';
import { addDaysToKey, dayTick, ONE_DECIMAL, per100, spanLabel } from '@/lib/review-periods';
import type { ReviewQrStats } from '@housekeeping/shared';
import { formatNumber } from '@/lib/format-locale';
import { useLocale } from '@/lib/locale-context';
import { REVIEW_COLORS } from '../review-style';

type Row = ReviewQrStats['weeks'][number] & { tick: string; rate: number | null };

const AXIS = {
  stroke: REVIEW_COLORS.axis,
  fontSize: 11,
  tick: { fill: REVIEW_COLORS.axis },
  tickLine: false,
} as const;

/** Scans above, reviews below, on the same weeks: do more scans bring more reviews? */
export function QrWeekCharts({ weeks }: { weeks: ReviewQrStats['weeks'] }) {
  const t = useTranslations('reviews.qr');
  const { locale } = useLocale();
  const rows = useMemo<Row[]>(
    () => weeks.map((w) => ({ ...w, tick: dayTick(w.start, locale), rate: per100(w.reviewCount, w.departures) })),
    [weeks, locale],
  );
  const withRate = rows.some((r) => r.rate != null);
  const tooltip = (p: { payload?: ReadonlyArray<{ payload?: unknown }> }) => (
    <WeekTooltip row={p.payload?.[0]?.payload as Row | undefined} />
  );
  const number = (v: unknown) => formatNumber(Number(v), locale, ONE_DECIMAL);
  // "band" keeps both charts on the same positions.
  const xAxis = <XAxis dataKey="tick" scale="band" {...AXIS} minTickGap={20} axisLine={{ stroke: REVIEW_COLORS.grid }} />;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-xs text-sidebar-muted">{t('scansPerWeek')}</h3>
        <div className="mt-2 h-40 [&_.recharts-surface]:outline-none">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} syncId="review-qr" margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={REVIEW_COLORS.grid} vertical={false} />
              {xAxis}
              <YAxis {...AXIS} width={36} allowDecimals={false} axisLine={false} />
              <Tooltip cursor={{ fill: 'rgba(148,163,184,0.08)' }} content={tooltip} />
              <Bar dataKey="scans" fill={REVIEW_COLORS.scans} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div>
        <h3 className="text-xs text-sidebar-muted">{withRate ? t('ratePerWeek') : t('reviewsPerWeek')}</h3>
        <div className="mt-2 h-40 [&_.recharts-surface]:outline-none">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} syncId="review-qr" margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={REVIEW_COLORS.grid} vertical={false} />
              {xAxis}
              <YAxis {...AXIS} width={36} axisLine={false} domain={[0, 'auto']} tickFormatter={number} />
              <Tooltip cursor={{ stroke: REVIEW_COLORS.axis, strokeOpacity: 0.4 }} content={tooltip} />
              <Line
                dataKey={withRate ? 'rate' : 'reviewCount'}
                stroke={REVIEW_COLORS.average}
                strokeWidth={2}
                dot={{ r: 4, fill: REVIEW_COLORS.average, stroke: REVIEW_COLORS.surface, strokeWidth: 2 }}
                activeDot={{ r: 5, fill: REVIEW_COLORS.average, stroke: '#fff', strokeWidth: 2 }}
                connectNulls
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function WeekTooltip({ row }: { row: Row | undefined }) {
  const t = useTranslations('reviews');
  const { locale } = useLocale();
  if (!row) return null;
  const lines: Array<[string, string]> = [
    [t('qr.scans'), String(row.scans)],
    [t('qr.bookingClicks'), String(row.bookingClicks)],
    [t('table.reviews'), String(row.reviewCount)],
  ];
  if (row.rate != null) lines.push([t('per100'), formatNumber(row.rate, locale, ONE_DECIMAL)]);
  return (
    <div className="min-w-[13rem] rounded-lg border border-sidebar-border bg-[#0f1724] px-3 py-2 text-xs text-sidebar-muted shadow-lift">
      <p className="font-medium text-white">{spanLabel(row.start, addDaysToKey(row.start, 6), locale)}</p>
      <dl className="mt-1.5 space-y-0.5">
        {lines.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt>{label}</dt>
            <dd className="tabular-nums text-white">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
