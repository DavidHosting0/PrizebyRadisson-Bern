'use client';

import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  REVIEW_DESIGN_TITLES,
  type ReviewPrintFormat,
  type ReviewQrCodeRow,
  type ReviewQrMaterial,
  type ReviewQrPlacement,
} from '@housekeeping/shared';
import { AppPageChrome, AppPageBody } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { Button } from '@/components/ui/Button';
import { useRole } from '@/lib/auth-context';
import { formatNumber } from '@/lib/format-locale';
import { useLocale } from '@/lib/locale-context';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';
import { dayLabel, hotelToday, ONE_DECIMAL, per100, presetRange, spanLabel, type RangePreset } from '@/lib/review-periods';
import { downloadGuestCard, downloadPrintFile, reviewQrApi } from '@/lib/review-qr-api';
import { RaSection } from '../RaUi';
import { Segmented, StatTile } from '../review-ui';
import { REVIEW_COLORS } from '../review-style';
import { compareQrCodes, QR_GROUPINGS, type QrGrouping } from './qr-compare';
import { QrCodeDialog } from './QrCodeDialog';
import { QrSettingsDialog } from './QrSettingsDialog';
import { QrWeekCharts } from './QrWeekCharts';

const PRESETS = ['30d', '90d', '12m', 'year'] as const satisfies readonly RangePreset[];

type Dialog = { kind: 'new' } | { kind: 'edit'; code: ReviewQrCodeRow } | { kind: 'settings' };

export function QrCodesPage() {
  const t = useTranslations('reviews.qr');
  const tReviews = useTranslations('reviews');
  const tNav = useTranslations('nav');
  const { locale } = useLocale();
  const isAdmin = useRole() === 'ADMIN';
  const { enterMobile } = useReceptionMobileMode();
  const [preset, setPreset] = useState<(typeof PRESETS)[number]>('90d');
  const [grouping, setGrouping] = useState<QrGrouping>('code');
  const [showArchived, setShowArchived] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const range = presetRange(preset, hotelToday());

  const { data, error } = useQuery({
    queryKey: ['review-qr', 'stats', range.from, range.to],
    queryFn: () => reviewQrApi.stats(range),
    placeholderData: keepPreviousData,
  });

  const codes = data?.codes ?? [];
  const byId = useMemo(() => new Map((data?.codes ?? []).map((c) => [c.id, c])), [data]);
  // Archived codes still count where they were scanned in this period.
  const compared = compareQrCodes(
    codes.filter((c) => c.active || c.scans > 0),
    grouping,
  );
  const mostScans = Math.max(1, ...compared.map((r) => r.scans));
  const archived = codes.filter((c) => !c.active).length;
  const percent = (share: number) => `${formatNumber(share * 100, locale, { maximumFractionDigits: 0 })} %`;
  const nameOf = (key: string) =>
    grouping === 'code'
      ? (byId.get(key)?.name ?? key)
      : grouping === 'placement'
        ? t(`placements.${key as ReviewQrPlacement}`)
        : t(`materials.${key as ReviewQrMaterial}`);

  const reviewCount = data?.weeks.reduce((n, w) => n + w.reviewCount, 0) ?? 0;
  const departures = data?.weeks.reduce((n, w) => n + (w.departures ?? 0), 0) ?? 0;
  const rate = per100(reviewCount, departures);

  const th = 'whitespace-nowrap px-3 py-2 font-medium';
  const td = 'px-3 py-2.5 text-right tabular-nums';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tNav('reviewAnalyzerQr')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin ? (
              <Button variant="ghostOnDark" onClick={() => setDialog({ kind: 'settings' })}>
                {t('settingsButton')}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => setDialog({ kind: 'new' })}>
              {t('newButton')}
            </Button>
            <AppChromeTools onEnterMobile={enterMobile} />
          </div>
        }
        toolbar={
          <Segmented
            label={tReviews('range.label')}
            options={PRESETS.map((p) => ({ value: p, label: tReviews(`range.${p}`) }))}
            value={preset}
            onChange={setPreset}
          />
        }
      />
      <AppPageBody>
        <div className="mx-auto max-w-[1400px] space-y-4 p-4 md:p-6">
          {error ? <p className="text-sm text-rose-300">{t('loadError')}</p> : null}
          {!data ? (
            error ? null : <p className="text-sm text-sidebar-muted">{t('loading')}</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <StatTile label={t('scans')} value={formatNumber(data.scans, locale)}>
                  {tReviews('countBefore', { count: data.previousScans })}
                </StatTile>
                <StatTile label={tReviews('table.reviews')} value={formatNumber(reviewCount, locale)}>
                  {spanLabel(data.from, data.to, locale)}
                </StatTile>
                <StatTile
                  label={tReviews('per100')}
                  value={rate == null ? '–' : formatNumber(rate, locale, ONE_DECIMAL)}
                >
                  {tReviews('per100Hint')}
                </StatTile>
              </div>

              <RaSection
                title={t('compareTitle')}
                action={
                  <Segmented
                    label={t('groupLabel')}
                    options={QR_GROUPINGS.map((g) => ({ value: g, label: t(`group.${g}`) }))}
                    value={grouping}
                    onChange={setGrouping}
                  />
                }
              >
                {data.scans === 0 ? <p className="mb-3 text-sm text-sidebar-muted">{t('noScans')}</p> : null}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[34rem] text-[13px] text-slate-200">
                    <thead className="text-xs text-sidebar-muted">
                      <tr className="border-b border-sidebar-border/60">
                        <th className={clsx(th, 'text-left')}>{t(`group.${grouping}`)}</th>
                        <th className={clsx(th, 'w-1/3')} aria-hidden />
                        <th className={clsx(th, 'text-right')}>{t('scans')}</th>
                        <th className={clsx(th, 'text-right')}>{t('share')}</th>
                        <th className={clsx(th, 'text-right')} title={t('perPieceHint')}>
                          {t('perPiece')}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {compared.map((row) => (
                        <tr key={row.key} className="border-b border-sidebar-border/30">
                          <td className="px-3 py-2.5 font-medium text-white">{nameOf(row.key)}</td>
                          <td className="px-3 py-2.5" aria-hidden>
                            <span
                              className="block h-3 rounded-r"
                              style={{
                                width: `${(row.scans / mostScans) * 100}%`,
                                minWidth: row.scans ? 3 : 0,
                                background: REVIEW_COLORS.scans,
                              }}
                            />
                          </td>
                          <td className={clsx(td, 'font-semibold text-white')}>{formatNumber(row.scans, locale)}</td>
                          <td className={td}>{row.share == null ? '–' : percent(row.share)}</td>
                          <td className={td}>
                            {row.perPiece == null ? '–' : formatNumber(row.perPiece, locale, ONE_DECIMAL)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </RaSection>

              <RaSection title={t('effectTitle')}>
                <p className="mb-4 max-w-3xl text-[13px] leading-relaxed text-sidebar-muted">{t('effectHint')}</p>
                <QrWeekCharts weeks={data.weeks} />
              </RaSection>

              <RaSection
                title={t('printTitle')}
                action={
                  archived ? (
                    <button
                      type="button"
                      className="text-xs text-white underline underline-offset-2"
                      onClick={() => setShowArchived(!showArchived)}
                    >
                      {showArchived ? t('hideArchived') : t('showArchived', { count: archived })}
                    </button>
                  ) : null
                }
              >
                <p className="mb-2 max-w-3xl text-[13px] leading-relaxed text-sidebar-muted">{t('printHint')}</p>
                <ul className="divide-y divide-sidebar-border/40">
                  {codes
                    .filter((c) => c.active || showArchived)
                    .map((code) => (
                      <CodeRow key={code.id} code={code} onEdit={() => setDialog({ kind: 'edit', code })} />
                    ))}
                </ul>
              </RaSection>

              <RaSection title={t('guestCardTitle')}>
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                  <p className="max-w-3xl text-[13px] leading-relaxed text-sidebar-muted">{t('guestCardHint')}</p>
                  <PrintButtons save={downloadGuestCard} />
                </div>
              </RaSection>
            </>
          )}
        </div>
      </AppPageBody>
      {dialog?.kind === 'settings' ? <QrSettingsDialog onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === 'new' ? <QrCodeDialog code={null} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === 'edit' ? <QrCodeDialog code={dialog.code} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}

const ACTION = 'rounded-lg px-2.5 py-1.5 text-[13px] transition-colors disabled:opacity-50';

function PrintButtons({ save, poster }: { save: (format: ReviewPrintFormat) => Promise<void>; poster?: boolean }) {
  const t = useTranslations('reviews.qr');
  const print = useMutation({ mutationFn: save });
  return (
    <>
      {print.error ? <span className="text-xs text-rose-300">{t('actionError')}</span> : null}
      <div className="flex flex-wrap items-center gap-1.5">
        {(['shop', 'office'] as const).map((format) => (
          <button
            key={format}
            type="button"
            disabled={print.isPending}
            onClick={() => print.mutate(format)}
            className={clsx(ACTION, 'border border-sidebar-border bg-sidebar text-white hover:bg-sidebar-hover')}
          >
            {t(`print.${format === 'office' && poster ? 'officePoster' : format}`)}
          </button>
        ))}
      </div>
    </>
  );
}

function CodeRow({ code, onEdit }: { code: ReviewQrCodeRow; onEdit: () => void }) {
  const t = useTranslations('reviews.qr');
  const { locale } = useLocale();
  const queryClient = useQueryClient();
  const archive = useMutation({
    mutationFn: () => reviewQrApi.update(code.id, { active: !code.active }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['review-qr'] }),
  });

  return (
    <li className={clsx('flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3', !code.active && 'opacity-60')}>
      <div className="min-w-0">
        <p className="text-sm font-medium text-white">{code.name}</p>
        <p className="text-xs text-sidebar-muted">
          {[
            t(`materials.${code.material}`),
            t(`placements.${code.placement}`),
            code.design === 'CLASSIC' ? null : `«${REVIEW_DESIGN_TITLES[code.design]}»`,
            code.quantity ? t('pieces', { count: code.quantity }) : null,
            code.url.replace(/^https:\/\//, ''),
            code.lastScanAt
              ? t('lastScan', { date: dayLabel(hotelToday(new Date(code.lastScanAt)), locale) })
              : t('neverScanned'),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {archive.error ? <p className="mt-1 text-xs text-rose-300">{t('actionError')}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <PrintButtons save={(format) => downloadPrintFile(code, format)} poster={code.material === 'POSTER'} />
        <button type="button" onClick={onEdit} className={clsx(ACTION, 'text-sidebar-muted hover:text-white')}>
          {t('edit')}
        </button>
        <button
          type="button"
          disabled={archive.isPending}
          onClick={() => archive.mutate()}
          className={clsx(ACTION, 'text-sidebar-muted hover:text-white')}
        >
          {code.active ? t('archive') : t('restore')}
        </button>
      </div>
    </li>
  );
}
