'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';

type ReviewText = 'sentiment' | 'polarity' | 'priority' | 'jobStatus' | 'topic' | 'alerts.type' | 'reports.kind';

/** Topics whose English name on the server does not give the slug right away. */
const TOPIC_SLUGS: Record<string, string> = {
  housekeeping: 'housekeeping-staff',
  'nearby-restaurants': 'restaurants-nearby',
};

type Alert = { type: string; title: string; message: string };

/**
 * The server stores its own texts for reviews in English: topics, alerts,
 * report titles. This gives them in the reader's language. Anything it does
 * not know, such as a topic the AI came up with, stays as it was stored.
 */
export function useReviewTexts() {
  const t = useTranslations('reviewAnalyzer');

  return useMemo(() => {
    const known = (group: ReviewText, value: string) => {
      const key = `${group}.${value}` as 'sentiment.POSITIVE';
      return t.has(key) ? t(key) : value;
    };

    const topic = (name: string) => {
      const slug = name.trim().toLowerCase().replace(/\s+/g, '-');
      const label = known('topic', TOPIC_SLUGS[slug] ?? slug);
      return label === slug ? name : label;
    };

    const alert = ({ type, title, message }: Alert): { title: string; message: string } => {
      if (type === 'SCORE_DROP') {
        const m = message.match(/^Average score fell to ([\d.]+) \(baseline ([\d.]+)\)/);
        if (m) return { title: t('alerts.scoreDropTitle'), message: t('alerts.scoreDropText', { score: m[1], baseline: m[2] }) };
      }
      if (type === 'ANOMALY') {
        const m = message.match(/^Negative share ([\d.]+)% vs baseline ([\d.]+)%/);
        if (m) return { title: t('alerts.anomalyTitle'), message: t('alerts.anomalyText', { share: m[1], baseline: m[2] }) };
      }
      if (type === 'NEGATIVE_TREND') {
        const name = title.match(/^(.+) trending up$/);
        const pct = message.match(/ increased by (\d+)% vs previous month/);
        if (name && pct) {
          return {
            title: t('alerts.trendTitle', { topic: topic(name[1]) }),
            message: t('alerts.trendText', { topic: topic(name[1]), pct: pct[1] }),
          };
        }
      }
      if (type === 'CRITICAL_REVIEW') {
        // The message is a quote from the review and stays as the guest wrote it.
        const name = title.match(/^Critical: (.+)$/);
        if (name) return { title: t('alerts.criticalTitle', { topic: topic(name[1]) }), message };
      }
      if (type === 'IMPORT_FAILED' && title === 'Review import failed') {
        return { title: t('alerts.importFailedTitle'), message };
      }
      return { title, message };
    };

    const reportTitle = (title: string, periodType: string, periodKey: string) =>
      /^(Daily|Weekly|Monthly) Guest Experience (Summary|Report) — /.test(title)
        ? t('reports.title', { kind: known('reports.kind', periodType), period: periodKey })
        : title;

    /** The AI writes its summaries in English; only the stand-in without AI is ours. */
    const reportSummary = (summary: string) =>
      /^\w+ guest experience (summary|report) generated from stored metrics\.$/.test(summary)
        ? t('reports.noSummary')
        : summary;

    /** "RUNNING — page 3 …": the status in words, the technical rest as it is. */
    const importStatus = (status: string) => status.replace(/^[A-Z]+/, (s) => known('jobStatus', s));

    return { known, topic, alert, reportTitle, reportSummary, importStatus };
  }, [t]);
}
