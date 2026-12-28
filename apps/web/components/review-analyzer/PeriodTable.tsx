'use client';

import clsx from 'clsx';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { ReviewTimeline, ReviewTopicCount } from '@housekeeping/shared';
import { useLocale } from '@/lib/locale-context';
import { formatNumber } from '@/lib/format-locale';
import { useReviewTexts } from '@/lib/review-texts';
import { formatScore, ONE_DECIMAL, per100, periodTitle, spanLabel } from '@/lib/review-periods';
import { BandBar, DeltaText, usePeriodNames } from './review-ui';
import { PeriodReviews } from './PeriodReviews';

const PAGE = 31;

/** One row per period, newest first; a click opens the reviews the figures come from. */
export function PeriodTable({
  timeline,
  open,
  onToggle,
}: {
  timeline: ReviewTimeline;
  open: string | null;
  onToggle: (start: string) => void;
}) {
  const t = useTranslations('reviews');
  const { locale } = useLocale();
  const names = usePeriodNames();
  const rows = useMemo(() => [...timeline.buckets].reverse(), [timeline]);
  const [limit, setLimit] = useState(PAGE);
  const openRow = useRef<HTMLTableRowElement>(null);
  const withDepartures = rows.some((r) => r.departures != null);
  const withYearAgo = timeline.granularity !== 'day' && rows.some((r) => r.yearAgo != null);
  const columns = 5 + (withDepartures ? 1 : 0) + (withYearAgo ? 1 : 0) + 2;

  useEffect(() => setLimit(PAGE), [timeline]);

  // A click in the chart can open a row further down; its reviews need room below it.
  useEffect(() => {
    if (!open) return;
    const index = rows.findIndex((r) => r.start === open);
    if (index >= limit) setLimit(index + 1);
    else {
      const box = openRow.current?.getBoundingClientRect();
      if (box && (box.top < 0 || box.bottom > window.innerHeight - 240)) {
        openRow.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
  }, [open, rows, limit]);

  const th = 'whitespace-nowrap px-3 py-2 text-left font-medium';
  const td = 'px-3 py-2.5 align-middle';

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-[13px] text-slate-200">
          <thead className="text-xs text-sidebar-muted">
            <tr className="border-b border-sidebar-border/60">
              <th className={th}>{t('table.period')}</th>
              <th className={clsx(th, 'text-right')}>{t('average')}</th>
              <th className={clsx(th, 'text-right')}>{t('table.change')}</th>
              {withYearAgo ? <th className={clsx(th, 'text-right')}>{t('yearAgo')}</th> : null}
              <th className={clsx(th, 'text-right')}>{t('table.reviews')}</th>
              <th className={th}>{t('table.spread')}</th>
              {withDepartures ? (
                <th className={clsx(th, 'text-right')} title={t('per100Hint')}>
                  {t('table.per100')}
                </th>
              ) : null}
              <th className={clsx(th, 'hidden xl:table-cell')}>{t('table.praise')}</th>
              <th className={clsx(th, 'hidden xl:table-cell')}>{t('table.complaint')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((row) => {
              const isOpen = row.start === open;
              const rate = per100(row.reviewCount, row.departures);
              return (
                <Fragment key={row.start}>
                  <tr
                    ref={isOpen ? openRow : undefined}
                    className={clsx(
                      'border-b border-sidebar-border/30',
                      row.reviewCount ? 'cursor-pointer hover:bg-white/[0.04]' : 'text-sidebar-muted',
                      isOpen && 'bg-white/[0.06]',
                    )}
                    onClick={() => row.reviewCount && onToggle(row.start)}
                  >
                    <td className={td}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        disabled={!row.reviewCount}
                        className="flex items-center gap-2 text-left"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggle(row.start);
                        }}
                      >
                        <span
                          aria-hidden
                          className={clsx(
                            'text-sidebar-muted transition-transform',
                            isOpen && 'rotate-90',
                            !row.reviewCount && 'invisible',
                          )}
                        >
                          ›
                        </span>
                        <span>
                          <span className="whitespace-nowrap font-medium text-white">
                            {periodTitle(row, timeline.granularity, locale, names)}
                          </span>
                          {timeline.granularity === 'week' ? (
                            <span className="block whitespace-nowrap text-xs text-sidebar-muted">
                              {spanLabel(row.start, row.end, locale)}
                            </span>
                          ) : null}
                          {row.running ? (
                            <span className="block text-xs text-sidebar-muted">{t('running')}</span>
                          ) : null}
                        </span>
                      </button>
                    </td>
                    <td className={clsx(td, 'text-right text-[15px] font-semibold tabular-nums text-white')}>
                      {formatScore(row.averageScore, locale)}
                    </td>
                    <td className={clsx(td, 'text-right')}>
                      <DeltaText delta={row.delta} />
                    </td>
                    {withYearAgo ? (
                      <td className={clsx(td, 'text-right tabular-nums')}>
                        {formatScore(row.yearAgo?.averageScore ?? null, locale)}
                      </td>
                    ) : null}
                    <td className={clsx(td, 'text-right tabular-nums')}>{row.reviewCount}</td>
                    <td className={td}>
                      <BandBar bands={row.bands} className="w-24" />
                    </td>
                    {withDepartures ? (
                      <td className={clsx(td, 'text-right tabular-nums')} title={t('per100Hint')}>
                        {rate == null ? '–' : formatNumber(rate, locale, ONE_DECIMAL)}
                      </td>
                    ) : null}
                    <td className={clsx(td, 'hidden xl:table-cell')}>
                      <Topic topic={row.topPositive} />
                    </td>
                    <td className={clsx(td, 'hidden xl:table-cell')}>
                      <Topic topic={row.topNegative} />
                    </td>
                  </tr>
                  {isOpen ? (
                    <tr className="border-b border-sidebar-border/30 bg-black/20">
                      <td colSpan={columns} className="px-3 py-3 md:px-8">
                        <PeriodReviews from={row.start} to={row.end} />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > limit ? (
        <button
          type="button"
          className="mt-3 text-[13px] text-white underline underline-offset-2"
          onClick={() => setLimit(limit + 60)}
        >
          {t('showMore', { count: rows.length - limit })}
        </button>
      ) : null}
    </div>
  );
}

function Topic({ topic }: { topic: ReviewTopicCount | null }) {
  const { topic: topicName } = useReviewTexts();
  if (!topic) return <span className="text-sidebar-muted">–</span>;
  return (
    <span className="whitespace-nowrap">
      {topicName(topic.name)} <span className="text-sidebar-muted">{topic.count}×</span>
    </span>
  );
}
