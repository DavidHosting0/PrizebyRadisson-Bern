'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { reviewScoreDelta, type ReviewAnalyzerOverview, type ReviewPeriodCard } from '@housekeeping/shared';
import { AppPageChrome, AppPageBody } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';
import { Button } from '@/components/ui/Button';
import { reviewApi } from '@/lib/review-analyzer-api';
import { getTokens } from '@/lib/api';
import { formatNumber } from '@/lib/format-locale';
import { useLocale } from '@/lib/locale-context';
import { useReviewTexts } from '@/lib/review-texts';
import { dayLabel, formatScore, hotelToday, presetRange, spanLabel } from '@/lib/review-periods';
import { RaBadge, RaSection, priorityTone } from './RaUi';
import { BandBar, DeltaText, StatTile } from './review-ui';
import { AverageChart, CountChart } from './TimelineCharts';

export function ReviewAnalyzerDashboard() {
  const t = useTranslations('reviews');
  const tNav = useTranslations('nav');
  const { known, topic, importStatus } = useReviewTexts();
  const { locale } = useLocale();
  const { enterMobile } = useReceptionMobileMode();
  const [data, setData] = useState<ReviewAnalyzerOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [jobStatus, setJobStatus] = useState<string | null>(null);
  const weeks = useQuery({
    queryKey: ['review-timeline', 'week', 'dashboard', data?.reviewCount],
    queryFn: () => reviewApi.timeline('week', presetRange('6m', hotelToday())),
    enabled: !!data,
  });

  const load = async () => {
    try {
      setError(null);
      const [overview, jobs] = await Promise.all([reviewApi.overview(), reviewApi.importJobs()]);
      setData(overview);
      const latest = jobs[0] as
        | { status?: string; errorMessage?: string | null; importedCount?: number; skippedCount?: number }
        | undefined;
      if (latest) {
        setJobStatus(
          `${latest.status}${latest.errorMessage ? ` — ${latest.errorMessage}` : ''}${
            latest.importedCount != null ? ` (+${latest.importedCount}/skip ${latest.skippedCount ?? 0})` : ''
          }`,
        );
        return latest.status === 'RUNNING';
      }
      setJobStatus(null);
      return false;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!busy && !jobStatus?.startsWith('RUNNING')) return;
    const id = setInterval(() => {
      void (async () => {
        const stillRunning = await load();
        if (!stillRunning) setBusy(false);
      })();
    }, 2500);
    return () => clearInterval(id);
  }, [busy, jobStatus]);

  const runImport = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = (await reviewApi.importNow()) as { message?: string; started?: boolean };
      setJobStatus(res.message ?? t('importing'));
      await load();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const download = async (format: 'csv' | 'xlsx' | 'pdf') => {
    const access = getTokens().access;
    const res = await fetch(reviewApi.exportUrl(format), {
      headers: access ? { Authorization: `Bearer ${access}` } : {},
    });
    if (!res.ok) throw new Error(await res.text());
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `review-export.${format === 'xlsx' ? 'xls' : format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tNav('reviewAnalyzer')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => void runImport()}>
              {busy ? t('importing') : t('runImport')}
            </Button>
            <Button variant="secondary" onClick={() => void download('csv')}>
              CSV
            </Button>
            <Button variant="secondary" onClick={() => void download('xlsx')}>
              Excel
            </Button>
            <Button variant="secondary" onClick={() => void download('pdf')}>
              PDF
            </Button>
            <AppChromeTools onEnterMobile={enterMobile} />
          </div>
        }
      />
      <AppPageBody>
        <div className="mx-auto max-w-[1400px] space-y-4 p-4 md:p-6">
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          {!data ? (
            error ? null : <p className="text-sm text-sidebar-muted">{t('loading')}</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {data.periods.map((p) => (
                  <PeriodCard key={p.granularity} period={p} dataSince={data.dataSince} />
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <StatTile label={t('allTime')} value={formatScore(data.reviewCount ? data.averageScore : null, locale)}>
                  {data.dataSince
                    ? t('allTimeHint', { count: data.reviewCount, date: dayLabel(data.dataSince, locale) })
                    : t('noReviews')}
                </StatTile>
                <StatTile
                  label={t('goal')}
                  value={data.nextGoal ? formatScore(data.nextGoal.target, locale) : '–'}
                >
                  {data.nextGoal ? t('goalHint', { count: data.nextGoal.tensNeeded }) : null}
                </StatTile>
                <StatTile label={t('positive')} value={`${formatNumber(Math.round(data.positivePct), locale)} %`}>
                  {t('negativeShare', { pct: Math.round(data.negativePct) })}
                </StatTile>
                <StatTile label={t('openAlerts')} value={data.criticalOpen}>
                  <Link href="/r/review-analyzer/alerts" className="underline-offset-2 hover:text-white hover:underline">
                    {t('toAlerts')}
                  </Link>
                </StatTile>
              </div>

              <RaSection
                title={t('weeklyTitle')}
                action={
                  <Link
                    href="/r/review-analyzer/trends"
                    className="text-xs text-white underline underline-offset-2"
                  >
                    {t('toTrends')}
                  </Link>
                }
              >
                {weeks.data?.summary.reviewCount ? (
                  <div className="grid gap-6 xl:grid-cols-2">
                    <div>
                      <h3 className="mb-2 text-xs text-sidebar-muted">{t('averageTitle')}</h3>
                      <AverageChart timeline={weeks.data} heightClass="h-60" />
                    </div>
                    <div>
                      <h3 className="mb-2 text-xs text-sidebar-muted">{t('countTitle')}</h3>
                      <CountChart timeline={weeks.data} heightClass="h-60" />
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-sidebar-muted">
                    {weeks.error ? t('loadError') : weeks.data ? t('noReviews') : t('loading')}
                  </p>
                )}
              </RaSection>

              <div className="grid gap-4 lg:grid-cols-2">
                <RaSection title={t('topStrengths')}>
                  <ul className="space-y-2">
                    {data.topStrengths.map((s) => (
                      <li key={s.topicId} className="flex items-center justify-between text-sm text-white">
                        <span>{topic(s.name)}</span>
                        <span className="tabular-nums text-sidebar-muted">{s.mentions}</span>
                      </li>
                    ))}
                    {!data.topStrengths.length ? (
                      <li className="text-sm text-sidebar-muted">{t('nothingYet')}</li>
                    ) : null}
                  </ul>
                </RaSection>
                <RaSection title={t('topProblems')}>
                  <ul className="space-y-2">
                    {data.topProblems.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 text-sm text-white">
                        <span>{topic(p.title)}</span>
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums text-sidebar-muted">{p.mentionCount}</span>
                          <RaBadge tone={priorityTone(p.priority)}>{known('priority', p.priority)}</RaBadge>
                        </div>
                      </li>
                    ))}
                    {!data.topProblems.length ? (
                      <li className="text-sm text-sidebar-muted">{t('nothingYet')}</li>
                    ) : null}
                  </ul>
                </RaSection>
              </div>

              <p className="text-xs text-sidebar-muted">
                {jobStatus ? t('lastImport', { status: importStatus(jobStatus) }) : t('noImport')}
              </p>
            </>
          )}
        </div>
      </AppPageBody>
    </div>
  );
}

/** Today / this week / month / year next to the one before, up to the same day. */
function PeriodCard({ period, dataSince }: { period: ReviewPeriodCard; dataSince: string | null }) {
  const t = useTranslations('reviews');
  const { locale } = useLocale();
  const { granularity, previous } = period;
  // Our reviews may start in the middle of last year; half a year is no fair comparison.
  const comparable = dataSince != null && dataSince <= previous.from;
  return (
    <Link
      href={`/r/review-analyzer/trends?by=${granularity}`}
      className="block rounded-card border border-sidebar-border/60 bg-sidebar/40 px-4 py-3 transition-colors hover:border-sidebar-border hover:bg-sidebar"
    >
      <p className="flex items-baseline justify-between gap-2 text-xs text-sidebar-muted">
        <span className="text-[13px] font-medium text-white">{t(`current.${granularity}`)}</span>
        {t('reviewCount', { count: period.reviewCount })}
      </p>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="text-3xl font-semibold tracking-tight text-white">
          {formatScore(period.averageScore, locale)}
        </span>
        {comparable ? (
          <DeltaText delta={reviewScoreDelta(period.averageScore, previous.averageScore)} className="text-sm" />
        ) : null}
      </p>
      <div className="mt-2 h-2">
        <BandBar bands={period.bands} />
      </div>
      <p
        className="mt-2 text-xs text-sidebar-muted"
        title={previous.from === previous.to ? dayLabel(previous.from, locale) : spanLabel(previous.from, previous.to, locale)}
      >
        {comparable
          ? t(`before.${granularity}`, {
              score: formatScore(previous.averageScore, locale),
              count: previous.reviewCount,
            })
          : dataSince
            ? t('noComparison', { date: dayLabel(dataSince, locale) })
            : null}
      </p>
    </Link>
  );
}
