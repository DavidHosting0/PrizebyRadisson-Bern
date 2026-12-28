'use client';

import { useEffect, useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  BarChart,
  Bar,
} from 'recharts';
import { useTranslations } from 'next-intl';
import { AppPageChrome, AppPageBody } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';
import { Button } from '@/components/ui/Button';
import { reviewApi } from '@/lib/review-analyzer-api';
import { useReviewTexts } from '@/lib/review-texts';
import type { ReviewAnalyzerOverview } from '@housekeeping/shared';
import { RaBadge, RaSection, RaStat, priorityTone } from './RaUi';
import { getTokens } from '@/lib/api';

function fmt(n: number, digits = 1) {
  return Number.isFinite(n) ? n.toFixed(digits) : '—';
}

export function ReviewAnalyzerDashboard() {
  const tNav = useTranslations('nav');
  const t = useTranslations('reviewAnalyzer');
  const { known, topic, importStatus } = useReviewTexts();
  const { enterMobile } = useReceptionMobileMode();
  const [data, setData] = useState<ReviewAnalyzerOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [jobStatus, setJobStatus] = useState<string | null>(null);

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
      setJobStatus(res.message ?? t('overview.importStarted'));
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

  const trend = (data?.scoreTrend ?? []).map((d) => ({
    ...d,
    label: String(d.date).slice(5, 10),
    averageScore: Math.round(Number(d.averageScore) * 10) / 10,
  }));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tNav('reviewAnalyzer')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => void runImport()}>
              {busy ? t('overview.importing') : t('overview.runImport')}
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
        <div className="space-y-4 p-4 md:p-6">
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          {!data ? (
            <p className="text-sm text-sidebar-muted">{t('loading')}</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <RaStat label={t('averageScore')} value={fmt(data.averageScore)} />
                <RaStat label={t('reviews')} value={data.reviewCount} />
                <RaStat label={t('positiveShare')} value={`${fmt(data.positivePct, 0)}%`} />
                <RaStat label={t('negativeShare')} value={`${fmt(data.negativePct, 0)}%`} />
                <RaStat
                  label={t('overview.openAlerts')}
                  value={data.criticalOpen}
                  hint={t('overview.openAlertsHint')}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <RaStat label={t('overview.last24h')} value={data.reviewsLast24h} />
                <RaStat label={t('overview.last7d')} value={data.reviewsLast7d} />
                <RaStat label={t('period.month')} value={data.reviewsThisMonth} />
              </div>

              {jobStatus ? (
                <p className="text-xs text-sky-300">{t('overview.importStatus', { status: importStatus(jobStatus) })}</p>
              ) : null}

              {data.latestImport ? (
                <p className="text-xs text-sidebar-muted">
                  {t('overview.lastImport', {
                    status: known('jobStatus', data.latestImport.status),
                    imported: data.latestImport.importedCount,
                    skipped: data.latestImport.skippedCount,
                  })}
                  {data.latestImport.errorMessage ? ` · ${data.latestImport.errorMessage}` : ''}
                </p>
              ) : (
                <p className="text-xs text-sidebar-muted">{t('overview.noImport')}</p>
              )}

              <RaSection title={t('overview.scoreTrend')}>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trend}>
                      <CartesianGrid stroke="var(--chart-grid)" />
                      <XAxis dataKey="label" stroke="var(--chart-axis)" fontSize={11} />
                      <YAxis
                        domain={[0, 10]}
                        stroke="var(--chart-axis)"
                        fontSize={11}
                        tickFormatter={(v) => Number(v).toFixed(1)}
                      />
                      <Tooltip
                        contentStyle={{ background: 'var(--chart-tip)', border: '1px solid var(--chart-tip-line)' }}
                        formatter={(value) => [
                          Number(value ?? 0).toFixed(1),
                          t('averageScore'),
                        ]}
                      />
                      <Line type="monotone" dataKey="averageScore" stroke="var(--chart-blue)" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </RaSection>

              <div className="grid gap-4 lg:grid-cols-2">
                <RaSection title={t('overview.topStrengths')}>
                  <ul className="space-y-2">
                    {data.topStrengths.map((s) => (
                      <li key={s.topicId} className="flex items-center justify-between text-sm text-white">
                        <span>{topic(s.name)}</span>
                        <span className="text-sidebar-muted">{s.mentions}</span>
                      </li>
                    ))}
                    {!data.topStrengths.length ? (
                      <li className="text-sm text-sidebar-muted">{t('noStrengths')}</li>
                    ) : null}
                  </ul>
                </RaSection>
                <RaSection title={t('overview.topProblems')}>
                  <ul className="space-y-2">
                    {data.topProblems.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 text-sm text-white">
                        <span>{topic(p.title)}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-sidebar-muted">{p.mentionCount}</span>
                          <RaBadge tone={priorityTone(p.priority)}>{known('priority', p.priority)}</RaBadge>
                        </div>
                      </li>
                    ))}
                    {!data.topProblems.length ? (
                      <li className="text-sm text-sidebar-muted">{t('overview.noProblems')}</li>
                    ) : null}
                  </ul>
                </RaSection>
              </div>

              <RaSection title={t('overview.volume')}>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={trend}>
                      <CartesianGrid stroke="var(--chart-grid)" />
                      <XAxis dataKey="label" stroke="var(--chart-axis)" fontSize={11} />
                      <YAxis stroke="var(--chart-axis)" fontSize={11} />
                      <Tooltip contentStyle={{ background: 'var(--chart-tip)', border: '1px solid var(--chart-tip-line)' }} />
                      <Bar dataKey="reviewCount" name={t('reviews')} fill="#64748b" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </RaSection>
            </>
          )}
        </div>
      </AppPageBody>
    </div>
  );
}
