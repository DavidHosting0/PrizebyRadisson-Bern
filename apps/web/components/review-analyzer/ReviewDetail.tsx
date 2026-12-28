'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { GuestReviewRow } from '@/lib/review-analyzer-api';
import { useReviewTexts } from '@/lib/review-texts';
import { RaBadge, sentimentTone, priorityTone } from './RaUi';

export function ReviewDetail({
  review,
  onBack,
  backLabel,
}: {
  review: GuestReviewRow;
  onBack?: () => void;
  backLabel?: string;
}) {
  const t = useTranslations('reviewAnalyzer');
  const locale = useLocale();
  const { known, topic } = useReviewTexts();

  return (
    <div className="space-y-3 text-sm text-white">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-medium text-sky-300 hover:text-sky-200"
        >
          ← {backLabel ?? t('detail.back')}
        </button>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <RaBadge>{review.score.toFixed(1)}/10</RaBadge>
        <RaBadge tone={sentimentTone(review.analysis?.sentiment)}>
          {review.analysis ? known('sentiment', review.analysis.sentiment) : '—'}
        </RaBadge>
        <span className="text-xs text-sidebar-muted">
          {new Date(review.reviewedAt).toLocaleDateString(locale)}
        </span>
      </div>

      <div className="grid gap-1 text-xs text-sidebar-muted sm:grid-cols-2">
        <p>
          <span className="font-semibold text-white/70">{t('detail.guest')}</span>{' '}
          {review.guestName ?? '—'}
          {review.guestCountry ? ` · ${review.guestCountry}` : ''}
        </p>
        <p>
          <span className="font-semibold text-white/70">{t('detail.stay')}</span>{' '}
          {review.travelType ?? '—'}
          {review.roomCategory ? ` · ${review.roomCategory}` : ''}
          {review.language ? ` · ${review.language}` : ''}
        </p>
      </div>

      {review.positiveText ? (
        <div>
          <p className="text-xs font-semibold uppercase text-emerald-400/80">{t('detail.positive')}</p>
          <p className="mt-1 whitespace-pre-wrap text-sidebar-muted">{review.positiveText}</p>
        </div>
      ) : null}

      {review.negativeText ? (
        <div>
          <p className="text-xs font-semibold uppercase text-rose-400/80">{t('detail.negative')}</p>
          <p className="mt-1 whitespace-pre-wrap text-sidebar-muted">{review.negativeText}</p>
        </div>
      ) : null}

      <div>
        <p className="text-xs font-semibold uppercase text-sidebar-muted">{t('detail.fullText')}</p>
        <p className="mt-1 whitespace-pre-wrap text-sidebar-muted">{review.fullText}</p>
      </div>

      {review.analysis ? (
        <>
          <div>
            <p className="text-xs font-semibold uppercase text-sidebar-muted">{t('detail.aiSummary')}</p>
            <p className="mt-1">{review.analysis.summaryEn}</p>
          </div>
          {review.analysis.translationEn ? (
            <div>
              <p className="text-xs font-semibold uppercase text-sidebar-muted">{t('detail.translation')}</p>
              <p className="mt-1 whitespace-pre-wrap text-sidebar-muted">
                {review.analysis.translationEn}
              </p>
            </div>
          ) : null}
          <div>
            <p className="text-xs font-semibold uppercase text-sidebar-muted">{t('detail.positives')}</p>
            <ul className="mt-1 list-disc pl-4 text-emerald-300">
              {(review.analysis.positives as Array<{ text: string }>).map((p, i) => (
                <li key={i}>{p.text}</li>
              ))}
              {!review.analysis.positives?.length ? (
                <li className="list-none text-sidebar-muted">—</li>
              ) : null}
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-sidebar-muted">{t('detail.negatives')}</p>
            <ul className="mt-1 list-disc pl-4 text-rose-300">
              {(review.analysis.negatives as Array<{ text: string }>).map((p, i) => (
                <li key={i}>{p.text}</li>
              ))}
              {!review.analysis.negatives?.length ? (
                <li className="list-none text-sidebar-muted">—</li>
              ) : null}
            </ul>
          </div>
        </>
      ) : (
        <p className="text-sidebar-muted">{t('detail.notAnalyzed')}</p>
      )}

      {review.categoryScores?.length ? (
        <div>
          <p className="text-xs font-semibold uppercase text-sidebar-muted">{t('detail.categoryScores')}</p>
          <ul className="mt-1 grid grid-cols-2 gap-1 text-xs text-sidebar-muted">
            {review.categoryScores.map((c) => (
              <li key={c.category} className="flex justify-between gap-2">
                <span>{c.category}</span>
                <span className="tabular-nums text-white">{c.score.toFixed(1)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div>
        <p className="text-xs font-semibold uppercase text-sidebar-muted">{t('detail.topics')}</p>
        <ul className="mt-1 space-y-1">
          {review.mentions.map((m) => (
            <li key={m.id} className="flex flex-col gap-0.5 border-t border-sidebar-border/30 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span>
                  {topic(m.topic.name)} · {known('polarity', m.polarity)}
                </span>
                {m.priority ? <RaBadge tone={priorityTone(m.priority)}>{known('priority', m.priority)}</RaBadge> : null}
              </div>
              {m.evidence ? (
                <p className="text-xs text-sidebar-muted">“{m.evidence}”</p>
              ) : null}
              {m.cluster ? (
                <p className="text-[11px] text-sidebar-muted">{t('detail.cluster', { title: topic(m.cluster.title) })}</p>
              ) : null}
            </li>
          ))}
          {!review.mentions.length ? (
            <li className="text-xs text-sidebar-muted">{t('detail.noTopics')}</li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}
