'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { ArrivalCheckRunDetail } from '@housekeeping/shared';
import { ArrivalCheckRunView } from '@/components/reception/ArrivalCheckRunView';
import { Button } from '@/components/ui/Button';
import {
  advanceMockRun,
  buildArrivalCheckMockRun,
  ARRIVAL_CHECK_MOCK_PRESETS,
  startAnimatedMockRun,
  type ArrivalCheckMockPreset,
} from '@/lib/arrival-check-mock';
import { AppPageChrome, AppPageBody, APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';

export default function AdminArrivalCheckPreviewPage() {
  const t = useTranslations('admin.arrivalPreview');
  const [preset, setPreset] = useState<ArrivalCheckMockPreset>('running');
  const [itemCount, setItemCount] = useState(8);
  const [animate, setAnimate] = useState(false);
  const [run, setRun] = useState<ArrivalCheckRunDetail>(() =>
    buildArrivalCheckMockRun('running', 8),
  );

  const applyPreset = useCallback(
    (nextPreset: ArrivalCheckMockPreset, count = itemCount) => {
      setPreset(nextPreset);
      if (nextPreset === 'running') {
        setRun(startAnimatedMockRun(count));
        setAnimate(true);
      } else {
        setRun(buildArrivalCheckMockRun(nextPreset, count));
        setAnimate(false);
      }
    },
    [itemCount],
  );

  useEffect(() => {
    if (!animate || preset !== 'running') return;
    const timer = window.setInterval(() => {
      setRun((prev) => {
        const next = advanceMockRun(prev);
        if (next.status === 'COMPLETED') {
          window.setTimeout(() => setAnimate(false), 0);
        }
        return next;
      });
    }, 1400);
    return () => window.clearInterval(timer);
  }, [animate, preset]);

  function handleItemCountChange(count: number) {
    setItemCount(count);
    applyPreset(preset, count);
  }

  function handleStepForward() {
    setRun((prev) => advanceMockRun(prev));
  }

  function handleRestartAnimation() {
    setRun(startAnimatedMockRun(itemCount));
    setAnimate(true);
    setPreset('running');
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={t('title')}
        description={t('subtitle')}
        actions={<AppChromeTools />}
      />
      <AppPageBody>
        <div className="space-y-8 p-4 md:p-6">
      <div className="grid gap-8 xl:grid-cols-[minmax(0,340px)_1fr]">
        <div className={APP_DARK_CARD + ' h-fit space-y-5 p-5'}>
          <div>
            <h2 className="text-sm font-semibold text-white">{t('scenario')}</h2>
            <p className="mt-1 text-xs text-sidebar-muted">
              {t('scenarioHint')}
            </p>
          </div>

          <div className="space-y-2">
            {ARRIVAL_CHECK_MOCK_PRESETS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`w-full rounded-lg border px-3 py-2.5 text-left text-sm transition ${
                  preset === key
                    ? 'border-action/40 bg-action/10 font-medium text-white ring-1 ring-action/20'
                    : 'border-sidebar-border text-sidebar-muted hover:bg-white/5 hover:text-white'
                }`}
              >
                {t(`preset.${key}`)}
              </button>
            ))}
          </div>

          <label className="block text-sm">
            <span className="font-medium text-white">{t('queue')}</span>
            <input
              type="range"
              min={3}
              max={12}
              value={itemCount}
              onChange={(e) => handleItemCountChange(Number(e.target.value))}
              className="mt-2 w-full"
            />
            <span className="mt-1 block text-xs tabular-nums text-sidebar-muted">{itemCount}</span>
          </label>

          <div className="flex flex-col gap-2 border-t border-sidebar-border/60 pt-4">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-white">
              <input
                type="checkbox"
                checked={animate}
                onChange={(e) => {
                  if (e.target.checked) {
                    handleRestartAnimation();
                  } else {
                    setAnimate(false);
                  }
                }}
                className="rounded border-sidebar-border"
              />
              {t('autoAdvance')}
            </label>
            <Button
              type="button"
              variant="secondary"
              className="min-h-[40px] border border-sidebar-border bg-transparent text-white hover:bg-white/10"
              onClick={handleStepForward}
            >
              {t('step')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="min-h-[40px] border border-sidebar-border bg-transparent text-white hover:bg-white/10"
              onClick={handleRestartAnimation}
            >
              {t('restart')}
            </Button>
          </div>

          <p className="text-xs leading-relaxed text-sidebar-muted">
            {t('note')}
          </p>
        </div>

        <div className="min-w-0">
          <ArrivalCheckRunView run={run} preview />
        </div>
      </div>
        </div>
      </AppPageBody>
    </div>
  );
}
