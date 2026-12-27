'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { dateTimeFormat, intlLocale, type ReviewBreakdownRow, type ReviewTimeline } from '@housekeeping/shared';
import { useLocale } from '@/lib/locale-context';
import { formatNumber } from '@/lib/format-locale';
import { formatScore } from '@/lib/review-periods';
import { RaSection } from './RaUi';
import { SCORE_BANDS } from './review-style';

/** How often each score from 10 down to 1 was given. */
export function ScoreDistribution({ timeline }: { timeline: ReviewTimeline }) {
  const { locale } = useLocale();
  const { distribution, reviewCount } = timeline.summary;
  const max = Math.max(...distribution, 1);
  return (
    <ul className="space-y-1.5">
      {distribution
        .map((count, i) => ({ score: i + 1, count }))
        .reverse()
        .map(({ score, count }) => (
          <BarRow
            key={score}
            label={String(score)}
            labelClass="w-5 text-right"
            share={count / max}
            color={SCORE_BANDS[score >= 9 ? 0 : score >= 7 ? 1 : 2]!.color}
            value={String(count)}
            hint={reviewCount ? `${formatNumber((count / reviewCount) * 100, locale, { maximumFractionDigits: 0 })} %` : ''}
          />
        ))}
    </ul>
  );
}

export function BarRow({
  label,
  labelClass,
  share,
  color,
  value,
  hint,
}: {
  label: string;
  labelClass: string;
  /** Length of the bar, 0–1. */
  share: number;
  color: string;
  value: string;
  hint?: string;
}) {
  return (
    <li className="flex items-center gap-3 text-[13px] text-slate-200">
      <span className={`shrink-0 truncate ${labelClass}`} title={label}>
        {label}
      </span>
      <span className="h-3 min-w-0 flex-1">
        <span
          className="block h-full rounded-r"
          style={{ width: `${share * 100}%`, minWidth: share > 0 ? 3 : 0, background: color }}
        />
      </span>
      <span className="w-10 shrink-0 text-right font-medium tabular-nums text-white">{value}</span>
      {hint === undefined ? null : (
        <span className="w-20 shrink-0 text-right text-xs tabular-nums text-sidebar-muted">{hint}</span>
      )}
    </li>
  );
}

/** Average by weekday, country, kind of trip and language. */
export function BreakdownSections({ timeline }: { timeline: ReviewTimeline }) {
  const t = useTranslations('reviews');
  const { locale } = useLocale();
  const languages = useMemo(() => new Intl.DisplayNames([intlLocale(locale)], { type: 'language' }), [locale]);
  // 2024-01-01 was a Monday; only the name of the day is used.
  const weekday = (key: string) =>
    dateTimeFormat(intlLocale(locale), { weekday: 'long', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2024, 0, Number(key))),
    );
  const language = (key: string) => {
    try {
      return languages.of(key) ?? key;
    } catch {
      return key;
    }
  };
  const { breakdowns } = timeline;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Breakdown title={t('by.weekday')} rows={breakdowns.weekday} name={weekday} />
      <Breakdown title={t('by.country')} rows={breakdowns.country} />
      <Breakdown title={t('by.travelType')} rows={breakdowns.travelType} />
      <Breakdown title={t('by.language')} rows={breakdowns.language} name={language} />
    </div>
  );
}

function Breakdown({
  title,
  rows,
  name = (key) => key,
}: {
  title: string;
  rows: ReviewBreakdownRow[];
  name?: (key: string) => string;
}) {
  const t = useTranslations('reviews');
  const { locale } = useLocale();
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => r.reviewCount));
  return (
    <RaSection
      title={title}
      action={
        <span className="flex gap-3 text-xs text-sidebar-muted">
          <span className="w-10 text-right">{t('table.count')}</span>
          <span className="w-20 text-right">{t('average')}</span>
        </span>
      }
    >
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <BarRow
            key={r.key}
            label={name(r.key)}
            labelClass="w-28"
            share={r.reviewCount / max}
            color="#51637d"
            value={String(r.reviewCount)}
            hint={formatScore(r.averageScore, locale)}
          />
        ))}
      </ul>
    </RaSection>
  );
}
