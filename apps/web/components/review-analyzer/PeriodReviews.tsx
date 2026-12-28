'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useLocale } from '@/lib/locale-context';
import { reviewApi } from '@/lib/review-analyzer-api';
import { dayLabel, formatScore } from '@/lib/review-periods';

const SHOWN = 50;

/** The reviews behind one figure, so that every average can be checked. */
export function PeriodReviews({ from, to }: { from: string; to: string }) {
  const t = useTranslations('reviews');
  const { locale } = useLocale();
  const query = new URLSearchParams({ from, to });
  const { data, error } = useQuery({
    queryKey: ['review-period-reviews', from, to],
    queryFn: () => reviewApi.reviews(`?${query}&take=${SHOWN}`),
  });

  if (error) return <p className="text-sm text-rose-300">{t('loadError')}</p>;
  if (!data) return <p className="text-sm text-sidebar-muted">{t('loading')}</p>;
  if (!data.items.length) return <p className="text-sm text-sidebar-muted">{t('noReviews')}</p>;

  return (
    <div>
      <ul className="max-h-[26rem] divide-y divide-sidebar-border/40 overflow-y-auto pr-1">
        {data.items.map((r) => (
          <li key={r.id} className="flex gap-3 py-2.5">
            <span className="w-9 shrink-0 text-base font-semibold tabular-nums text-white">
              {formatScore(r.score, locale)}
            </span>
            <div className="min-w-0 flex-1 text-[13px] leading-relaxed">
              <p className="text-xs text-sidebar-muted">
                {[dayLabel(r.reviewedAt.slice(0, 10), locale), r.guestName, r.guestCountry, r.travelType]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {r.positiveText ? <ReviewLine sign="+" label={t('liked')} text={r.positiveText} /> : null}
              {r.negativeText ? <ReviewLine sign="−" label={t('disliked')} text={r.negativeText} /> : null}
              {!r.positiveText && !r.negativeText ? (
                <p className="text-sidebar-muted">{r.fullText || t('noText')}</p>
              ) : null}
              <Link
                href={`/r/review-analyzer/reviews?${query}&id=${r.id}`}
                className="text-xs text-sidebar-muted underline-offset-2 hover:text-white hover:underline"
              >
                {t('openReview')}
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {data.total > data.items.length ? (
        <Link
          href={`/r/review-analyzer/reviews?${query}`}
          className="mt-2 inline-block text-xs text-white underline underline-offset-2"
        >
          {t('openAll', { count: data.total })}
        </Link>
      ) : null}
    </div>
  );
}

function ReviewLine({ sign, label, text }: { sign: string; label: string; text: string }) {
  return (
    <p className="text-slate-200">
      <span className={sign === '+' ? 'text-emerald-300' : 'text-rose-300'} title={label}>
        {sign}
        <span className="sr-only"> {label}:</span>
      </span>{' '}
      {text}
    </p>
  );
}
