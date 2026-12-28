'use client';

import clsx from 'clsx';
import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTranslations } from 'next-intl';
import type { ReviewGranularity, ReviewTimeline, ReviewTimelineBucket } from '@housekeeping/shared';
import { useLocale } from '@/lib/locale-context';
import { formatScore, periodTick, periodTitle, scoreDomain, spanLabel } from '@/lib/review-periods';
import { DeltaText, Legend, useBandLabel, usePeriodNames } from './review-ui';
import { REVIEW_COLORS, SCORE_BANDS } from './review-style';

type Row = ReviewTimelineBucket & {
  tick: string;
  yearAgoAverage: number | null;
  top: number;
  middle: number;
  low: number;
};

const AXIS = {
  stroke: REVIEW_COLORS.axis,
  fontSize: 11,
  tick: { fill: REVIEW_COLORS.axis },
  tickLine: false,
} as const;

/** Recharts draws a white frame around a clicked chart; the crosshair already shows the focus. */
const NO_FRAME = '[&_.recharts-surface]:outline-none';

function useRows(timeline: ReviewTimeline): Row[] {
  const { locale } = useLocale();
  const names = usePeriodNames();
  return useMemo(
    () =>
      timeline.buckets.map((b) => ({
        ...b,
        tick: periodTick(b, timeline.granularity, locale, names),
        yearAgoAverage: b.yearAgo?.averageScore ?? null,
        ...b.bands,
      })),
    [timeline, locale, names],
  );
}

function PeriodTooltip({
  payload,
  granularity,
  yearAgo,
}: {
  payload?: ReadonlyArray<{ payload?: unknown }>;
  granularity: ReviewGranularity;
  yearAgo: boolean;
}) {
  const t = useTranslations('reviews');
  const { locale } = useLocale();
  const names = usePeriodNames();
  const bandLabel = useBandLabel();
  const row = payload?.[0]?.payload as Row | undefined;
  if (!row) return null;
  return (
    <div className="min-w-[11rem] rounded-lg border border-sidebar-border bg-[#0f1724] px-3 py-2 text-xs text-sidebar-muted shadow-lift">
      <p className="font-medium text-white">{periodTitle(row, granularity, locale, names)}</p>
      {granularity === 'day' ? null : <p>{spanLabel(row.start, row.end, locale)}</p>}
      {row.running && granularity !== 'day' ? <p>{t('running')}</p> : null}
      {row.averageScore == null ? (
        <p className="mt-1.5">{t('noReviews')}</p>
      ) : (
        <>
          <p className="mt-1.5 flex items-baseline justify-between gap-4">
            <span className="text-lg font-semibold text-white">{formatScore(row.averageScore, locale)}</span>
            <DeltaText delta={row.delta} />
          </p>
          <p>{t('reviewCount', { count: row.reviewCount })}</p>
          <ul className="mt-1.5 space-y-0.5">
            {SCORE_BANDS.map((b) => (
              <li key={b.key} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm" style={{ background: b.color }} />
                {bandLabel(b.key)}
                <span className="ml-auto tabular-nums text-white">{row.bands[b.key]}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {yearAgo && row.yearAgo ? (
        <p className="mt-1.5 flex justify-between gap-4">
          {t('yearAgo')}
          <span className="tabular-nums text-white">{formatScore(row.yearAgo.averageScore, locale)}</span>
        </p>
      ) : null}
    </div>
  );
}

type ChartProps = {
  timeline: ReviewTimeline;
  /** Click on a period, e.g. to open its reviews. */
  onSelect?: (start: string) => void;
  heightClass?: string;
};

/** Which period was clicked; recharts reports the index as text or number. */
function selectHandler(rows: Row[], onSelect?: (start: string) => void) {
  if (!onSelect) return undefined;
  return (state: { activeTooltipIndex?: number | string | null }) => {
    const row = rows[Number(state?.activeTooltipIndex ?? NaN)];
    if (row) onSelect(row.start);
  };
}

/** Average per period, with last year behind it where we have it. */
export function AverageChart({ timeline, onSelect, heightClass = 'h-72' }: ChartProps) {
  const t = useTranslations('reviews');
  const { locale } = useLocale();
  const rows = useRows(timeline);
  // Single days a year apart say nothing, and one point is no line.
  const yearAgo = timeline.granularity !== 'day' && rows.filter((r) => r.yearAgoAverage != null).length > 1;
  const domain = scoreDomain(rows.flatMap((r) => [r.averageScore, yearAgo ? r.yearAgoAverage : null]));
  const overall = timeline.summary.averageScore;
  const dots = rows.length <= 60;

  return (
    <div>
      <Legend
        items={[
          { label: t(`averagePer.${timeline.granularity}`), color: REVIEW_COLORS.average, line: true },
          { label: t('averageOverall', { score: formatScore(overall, locale) }), color: REVIEW_COLORS.axis, line: true },
          ...(yearAgo ? [{ label: t('yearAgo'), color: REVIEW_COLORS.yearAgo, line: true, dashed: true }] : []),
        ]}
      />
      <div className={clsx(heightClass, 'mt-2', NO_FRAME, onSelect && 'cursor-pointer')}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={rows}
            margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
            onClick={selectHandler(rows, onSelect)}
          >
            <CartesianGrid stroke={REVIEW_COLORS.grid} vertical={false} />
            {/* "band" puts the points in the middle of each period, exactly above the bars of CountChart. */}
            <XAxis dataKey="tick" scale="band" {...AXIS} minTickGap={20} axisLine={{ stroke: REVIEW_COLORS.grid }} />
            <YAxis
              {...AXIS}
              domain={domain}
              width={36}
              tickCount={Math.round((domain[1] - domain[0]) * 2) + 1}
              tickFormatter={(v) => formatScore(Number(v), locale)}
              axisLine={false}
            />
            <Tooltip
              cursor={{ stroke: REVIEW_COLORS.axis, strokeOpacity: 0.4 }}
              content={(p) => <PeriodTooltip payload={p.payload} granularity={timeline.granularity} yearAgo={yearAgo} />}
            />
            {overall != null ? (
              <ReferenceLine
                y={overall}
                stroke={REVIEW_COLORS.axis}
                strokeOpacity={0.6}
              />
            ) : null}
            {yearAgo ? (
              <Line
                dataKey="yearAgoAverage"
                stroke={REVIEW_COLORS.yearAgo}
                strokeOpacity={0.7}
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
                activeDot={false}
                connectNulls
                isAnimationActive={false}
              />
            ) : null}
            <Line
              dataKey="averageScore"
              stroke={REVIEW_COLORS.average}
              strokeWidth={2}
              dot={dots ? { r: 4, fill: REVIEW_COLORS.average, stroke: REVIEW_COLORS.surface, strokeWidth: 2 } : false}
              activeDot={{ r: 5, fill: REVIEW_COLORS.average, stroke: '#fff', strokeWidth: 2 }}
              connectNulls
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Number of reviews per period, split into the three score groups. */
export function CountChart({ timeline, onSelect, heightClass = 'h-56' }: ChartProps) {
  const rows = useRows(timeline);
  const bandLabel = useBandLabel();
  // A 2px line in the colour of the surface keeps the parts of a bar apart.
  const gap = { stroke: REVIEW_COLORS.surface, strokeWidth: rows.length > 80 ? 0 : 2 };
  return (
    <div>
      <Legend items={SCORE_BANDS.map((b) => ({ label: bandLabel(b.key), color: b.color }))} />
      <div className={clsx(heightClass, 'mt-2', NO_FRAME, onSelect && 'cursor-pointer')}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
            onClick={selectHandler(rows, onSelect)}
          >
            <CartesianGrid stroke={REVIEW_COLORS.grid} vertical={false} />
            <XAxis dataKey="tick" {...AXIS} minTickGap={20} axisLine={{ stroke: REVIEW_COLORS.grid }} />
            <YAxis {...AXIS} width={36} allowDecimals={false} axisLine={false} />
            <Tooltip
              cursor={{ fill: 'rgba(148,163,184,0.08)' }}
              content={(p) => <PeriodTooltip payload={p.payload} granularity={timeline.granularity} yearAgo={false} />}
            />
            {[...SCORE_BANDS].reverse().map((b) => (
              <Bar
                key={b.key}
                dataKey={b.key}
                stackId="score"
                fill={b.color}
                maxBarSize={24}
                radius={b.key === 'top' ? [4, 4, 0, 0] : 0}
                isAnimationActive={false}
                {...gap}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
