'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AppPageChrome, AppPageBody } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';
import { Button } from '@/components/ui/Button';
import { reviewApi } from '@/lib/review-analyzer-api';
import { useReviewTexts } from '@/lib/review-texts';
import { RaBadge, priorityTone } from './RaUi';

export function AlertsPage() {
  const tNav = useTranslations('nav');
  const t = useTranslations('reviewAnalyzer');
  const locale = useLocale();
  const { known, alert } = useReviewTexts();
  const { enterMobile } = useReceptionMobileMode();
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);

  const load = () => reviewApi.alerts(true).then(setRows).catch(() => setRows([]));

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome title={tNav('reviewAnalyzerAlerts')} actions={<AppChromeTools onEnterMobile={enterMobile} />} />
      <AppPageBody>
        <div className="space-y-3 p-4 md:p-6">
          {rows.map((a) => {
            const type = String(a.type);
            const text = alert({ type, title: String(a.title), message: String(a.message) });
            return (
              <div
                key={String(a.id)}
                className="rounded-card border border-sidebar-border/60 px-4 py-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <RaBadge tone={priorityTone(String(a.severity))}>{known('priority', String(a.severity))}</RaBadge>
                    <p className="text-sm font-semibold text-white">{text.title}</p>
                  </div>
                  {!a.acknowledgedAt ? (
                    <Button
                      variant="secondary"
                      onClick={async () => {
                        await reviewApi.ackAlert(String(a.id));
                        await load();
                      }}
                    >
                      {t('alerts.acknowledge')}
                    </Button>
                  ) : (
                    <span className="text-xs text-sidebar-muted">{t('alerts.acknowledged')}</span>
                  )}
                </div>
                <p className="mt-2 text-sm text-sidebar-muted">{text.message}</p>
                <p className="mt-1 text-[11px] text-sidebar-muted">
                  {new Date(String(a.createdAt)).toLocaleString(locale)} · {known('alerts.type', type)}
                </p>
              </div>
            );
          })}
          {!rows.length ? <p className="text-sm text-sidebar-muted">{t('alerts.none')}</p> : null}
        </div>
      </AppPageBody>
    </div>
  );
}
