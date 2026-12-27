'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { REVIEW_GRANULARITIES, reviewScoreDelta, type ReviewGranularity } from '@housekeeping/shared';
import { AppPageChrome, AppPageBody } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { DateInput } from '@/components/ui/DateInput';
import { formatNumber } from '@/lib/format-locale';
import { useLocale } from '@/lib/locale-context';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';
import { reviewApi } from '@/lib/review-analyzer-api';
import {
  DEFAULT_PRESET,
  formatScore,
  hotelToday,
  ONE_DECIMAL,
  per100,
  presetRange,
  RANGE_PRESETS,
  spanLabel,
  type DateRange,
  type RangePreset,
} from '@/lib/review-periods';
import { BreakdownSections, ScoreDistribution } from './Breakdowns';
import { PeriodTable } from './PeriodTable';
import { RaSection } from './RaUi';
import { DeltaText, Segmented, StatTile } from './review-ui';
import { AverageChart, CountChart } from './TimelineCharts';

type View = { granularity: ReviewGranularity; preset: RangePreset | null; range: DateRange };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The view is part of the address, so it survives "back" and can be sent to a colleague. */
function viewFromUrl(params: URLSearchParams): View {
  const granularity = REVIEW_GRANULARITIES.find((g) => g === params.get('by')) ?? 'week';
  const from = params.get('from');
  const to = params.get('to');
  if (from && to && DATE.test(from) && DATE.test(to) && from <= to) {
    return { granularity, preset: null, range: { from, to } };
  }
  const preset = RANGE_PRESETS.find((p) => p === params.get('range')) ?? DEFAULT_PRESET[granularity];
  return { granularity, preset, range: presetRange(preset, hotelToday()) };
}

function writeUrl(view: View) {
  const params = new URLSearchParams({ by: view.granularity });
  if (view.preset) params.set('range', view.preset);
  else if (view.range.from && view.range.to) {
    params.set('from', view.range.from);
    params.set('to', view.range.to);
  }
  window.history.replaceState(null, '', `?${params}`);
}

export function TrendsPage() {
  const t = useTranslations('reviews');
  const tNav = useTranslations('nav');
  const { locale } = useLocale();
  const { enterMobile } = useReceptionMobileMode();
  const searchParams = useSearchParams();
  const [view, setView] = useState<View>(() => viewFromUrl(new URLSearchParams(searchParams.toString())));
  const [open, setOpen] = useState<string | null>(null);
  const { granularity, preset, range } = view;

  const { data, error, isFetching } = useQuery({
    queryKey: ['review-timeline', granularity, range.from, range.to],
    queryFn: () => reviewApi.timeline(granularity, range),
    placeholderData: keepPreviousData,
  });

  const show = (next: View) => {
    setView(next);
    setOpen(null);
    writeUrl(next);
  };
  const pickPreset = (p: RangePreset) => show({ granularity, preset: p, range: presetRange(p, hotelToday()) });
  const pickGranularity = (g: ReviewGranularity) => {
    // Dates chosen by hand stay; a ready-made range changes to one that fits.
    if (!preset) return show({ ...view, granularity: g });
    const p = DEFAULT_PRESET[g];
    show({ granularity: g, preset: p, range: presetRange(p, hotelToday()) });
  };
  const pickDate = (edge: 'from' | 'to', value: string) => {
    if (!DATE.test(value)) return;
    const next = { from: range.from ?? data?.from ?? value, to: range.to ?? data?.to ?? value, [edge]: value };
    if (next.from > next.to) next[edge === 'from' ? 'to' : 'from'] = value;
    show({ granularity, preset: null, range: next });
  };

  const openFromChart = (start: string) => {
    if (data?.buckets.find((b) => b.start === start)?.reviewCount) setOpen(start);
  };

  const summary = data?.summary;
  const rate = summary ? per100(summary.reviewCount, summary.departures) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tNav('reviewAnalyzerTrends')}
        actions={<AppChromeTools onEnterMobile={enterMobile} />}
        toolbar={
          <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2">
            <Segmented
              label={t('granularity.label')}
              options={REVIEW_GRANULARITIES.map((g) => ({ value: g, label: t(`granularity.${g}`) }))}
              value={granularity}
              onChange={pickGranularity}
            />
            <Segmented
              label={t('range.label')}
              options={RANGE_PRESETS.map((p) => ({ value: p, label: t(`range.${p}`) }))}
              value={preset}
              onChange={pickPreset}
            />
            <div className="flex items-center gap-2 text-xs text-sidebar-muted">
              <DateInput
                size="sm"
                aria-label={t('range.from')}
                value={range.from ?? data?.from ?? ''}
                max={hotelToday()}
                onChange={(e) => pickDate('from', e.target.value)}
              />
              <span aria-hidden>–</span>
              <DateInput
                size="sm"
                aria-label={t('range.to')}
                value={range.to ?? data?.to ?? ''}
                max={hotelToday()}
                onChange={(e) => pickDate('to', e.target.value)}
              />
            </div>
          </div>
        }
      />
      <AppPageBody>
        <div className="mx-auto max-w-[1400px] space-y-4 p-4 md:p-6">
          {error ? <p className="text-sm text-rose-300">{t('loadError')}</p> : null}
          {!data || !summary ? (
            error ? null : <p className="text-sm text-sidebar-muted">{t('loading')}</p>
          ) : (
            <div className={isFetching ? 'space-y-4 opacity-60 transition-opacity' : 'space-y-4'}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <StatTile label={t('averageIn', { span: spanLabel(data.from, data.to, locale) })} value={formatScore(summary.averageScore, locale)}>
                  {summary.previous ? (
                    <span title={spanLabel(summary.previous.from, summary.previous.to, locale)}>
                      <DeltaText delta={reviewScoreDelta(summary.averageScore, summary.previous.averageScore)} />{' '}
                      {t('vsBefore', { score: formatScore(summary.previous.averageScore, locale) })}
                    </span>
                  ) : null}
                </StatTile>
                <StatTile label={t('table.reviews')} value={formatNumber(summary.reviewCount, locale)}>
                  {summary.previous ? t('countBefore', { count: summary.previous.reviewCount }) : null}
                </StatTile>
                <StatTile
                  label={t('topShare')}
                  value={
                    summary.reviewCount
                      ? `${formatNumber((summary.bands.top / summary.reviewCount) * 100, locale, { maximumFractionDigits: 0 })} %`
                      : '–'
                  }
                >
                  {t('ofReviews', { count: summary.bands.top, total: summary.reviewCount })}
                </StatTile>
                <StatTile
                  label={t('per100')}
                  value={rate == null ? '–' : formatNumber(rate, locale, ONE_DECIMAL)}
                >
                  {rate == null ? t('noDepartures') : t('per100Hint')}
                </StatTile>
              </div>

              {summary.reviewCount === 0 ? (
                <RaSection title={t('averageTitle')}>
                  <p className="text-sm text-sidebar-muted">{t('noReviews')}</p>
                </RaSection>
              ) : (
                <>
                  <RaSection title={t('averageTitle')} action={<Hint>{t('clickHint')}</Hint>}>
                    <AverageChart timeline={data} onSelect={openFromChart} />
                  </RaSection>
                  <RaSection title={t('countTitle')}>
                    <CountChart timeline={data} onSelect={openFromChart} />
                  </RaSection>
                  <RaSection title={t(`tableTitle.${data.granularity}`)}>
                    <PeriodTable
                      timeline={data}
                      open={open}
                      onToggle={(start) => setOpen(open === start ? null : start)}
                    />
                  </RaSection>
                  <RaSection title={t('distributionTitle')}>
                    <ScoreDistribution timeline={data} />
                  </RaSection>
                  <BreakdownSections timeline={data} />
                </>
              )}
            </div>
          )}
        </div>
      </AppPageBody>
    </div>
  );
}

function Hint({ children }: { children: string }) {
  return <span className="hidden text-xs text-sidebar-muted sm:inline">{children}</span>;
}
