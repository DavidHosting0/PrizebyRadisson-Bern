'use client';

import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import type { EventRadarAiStatusDto, EventRadarSourceDto, OccupancyStatusDto } from '@housekeeping/shared';
import { CITY_KEY, IconExternal, IconSparkles } from './event-radar-style';

function sourceState(s: EventRadarSourceDto): 'off' | 'never' | 'error' | 'stale' | 'ok' {
  if (!s.enabled) return 'off';
  if (!s.lastRunAt) return 'never';
  if (s.lastError) return 'error';
  if (!s.lastSuccessAt || Date.now() - new Date(s.lastSuccessAt).getTime() > 24 * 3_600_000) return 'stale';
  return 'ok';
}

const DOT: Record<ReturnType<typeof sourceState>, string> = {
  ok: 'bg-emerald-400',
  stale: 'bg-amber-400',
  error: 'bg-rose-500',
  never: 'bg-slate-500',
  off: 'bg-slate-600',
};

function occupancyState(o: OccupancyStatusDto): 'ok' | 'stale' | 'error' | 'never' {
  if (!o.lastRun) return 'never';
  if (o.lastRun.status === 'failed') return 'error';
  if (!o.lastSuccessAt || Date.now() - new Date(o.lastSuccessAt).getTime() > 3 * 3_600_000) return 'stale';
  return 'ok';
}

/** Card for the hourly EMMA occupancy read, above the event sources. */
function OccupancyCard({
  status,
  locale,
  isAdmin,
  onCapture,
  capturing,
}: {
  status: OccupancyStatusDto;
  locale: string;
  isAdmin: boolean;
  onCapture: () => void;
  capturing: boolean;
}) {
  const t = useTranslations('eventRadar');
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
  const state = status.running ? 'ok' : occupancyState(status);
  return (
    <div className="rounded-card border border-sky-500/30 bg-[#16263a] p-4">
      <div className="flex flex-wrap items-start gap-3">
        <span className={clsx('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full', DOT[state])} />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-white">{t('occupancy.sourceName')}</p>
          <p className="text-xs text-sidebar-muted">
            {status.running ? t('occupancy.running') : t(`occupancy.state.${state}`)} ·{' '}
            {t('occupancy.schedule', { days: status.horizonDays })}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={onCapture}
            disabled={capturing || status.running}
            className="min-h-[36px] shrink-0 rounded-btn border border-sidebar-border bg-white/5 px-3 text-xs font-medium text-white hover:bg-white/10 disabled:opacity-50"
          >
            {status.running ? t('occupancy.running') : t('occupancy.captureNow')}
          </button>
        )}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-sidebar-muted">{t('occupancy.lastRun')}</dt>
          <dd className="text-slate-200">{status.lastRun ? fmt.format(new Date(status.lastRun.startedAt)) : '–'}</dd>
        </div>
        <div>
          <dt className="text-sidebar-muted">{t('occupancy.lastSuccess')}</dt>
          <dd className="text-slate-200">{status.lastSuccessAt ? fmt.format(new Date(status.lastSuccessAt)) : '–'}</dd>
        </div>
        <div>
          <dt className="text-sidebar-muted">{t('occupancy.nights')}</dt>
          <dd className="tabular-nums text-slate-200">{status.lastRun?.rowCount ?? '–'}</dd>
        </div>
        <div>
          <dt className="text-sidebar-muted">{t('occupancy.retention')}</dt>
          <dd className="text-slate-200">{t('occupancy.retentionValue')}</dd>
        </div>
      </dl>
      {status.lastRun?.status === 'failed' && status.lastRun.error && (
        <p className="mt-2 line-clamp-2 text-xs text-rose-300">{status.lastRun.error}</p>
      )}
    </div>
  );
}

function aiState(s: EventRadarAiStatusDto): 'off' | 'running' | 'error' | 'never' | 'ok' {
  if (!s.configured) return 'off';
  if (s.running) return 'running';
  if (!s.lastRun) return 'never';
  if (s.lastRun.error) return 'error';
  return 'ok';
}

const AI_DOT: Record<ReturnType<typeof aiState>, string> = {
  ok: 'bg-emerald-400',
  running: 'bg-emerald-400 animate-pulse',
  error: 'bg-rose-500',
  never: 'bg-slate-500',
  off: 'bg-slate-600',
};

/** Card for the AI estimate (Claude), above the event sources. */
function AiCard({
  status,
  locale,
  isAdmin,
  onAnalyse,
  starting,
}: {
  status: EventRadarAiStatusDto;
  locale: string;
  isAdmin: boolean;
  onAnalyse: () => void;
  starting: boolean;
}) {
  const t = useTranslations('eventRadar');
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
  const state = aiState(status);
  const run = status.lastRun;
  return (
    <div className="rounded-card border border-violet-400/30 bg-[#1f1d36] p-4">
      <div className="flex flex-wrap items-start gap-3">
        <span className={clsx('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full', AI_DOT[state])} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-medium text-white">
            <IconSparkles className="h-4 w-4 text-violet-300" />
            {t('ai.sourceName')}
          </p>
          <p className="text-xs text-sidebar-muted">
            {t(`ai.state.${state}`)} · {t('ai.schedule', { days: status.horizonDays })}
          </p>
        </div>
        {isAdmin && status.configured && (
          <button
            type="button"
            onClick={onAnalyse}
            disabled={starting || status.running}
            className="min-h-[36px] shrink-0 rounded-btn border border-sidebar-border bg-white/5 px-3 text-xs font-medium text-white hover:bg-white/10 disabled:opacity-50"
          >
            {status.running ? t('ai.state.running') : t('ai.analyseNow')}
          </button>
        )}
      </div>
      {status.configured ? (
        <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-sidebar-muted">{t('ai.lastRun')}</dt>
            <dd className="text-slate-200">{run ? fmt.format(new Date(run.startedAt)) : '–'}</dd>
          </div>
          <div>
            <dt className="text-sidebar-muted">{t('ai.analysedCount')}</dt>
            <dd className="tabular-nums text-slate-200">{status.analysedCount}</dd>
          </div>
          <div>
            <dt className="text-sidebar-muted">{t('ai.pending')}</dt>
            <dd className="tabular-nums text-slate-200">{run ? run.pending : '–'}</dd>
          </div>
          <div>
            <dt className="text-sidebar-muted">{t('ai.failed')}</dt>
            <dd className="tabular-nums text-slate-200">{run ? run.failed : '–'}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          {t('ai.setupHint')}{' '}
          {isAdmin && (
            <Link href="/a/ai" className="text-sky-300 hover:text-sky-200 hover:underline">
              {t('ai.setupLink')}
            </Link>
          )}
        </p>
      )}
      {run?.error && <p className="mt-2 line-clamp-2 text-xs text-rose-300">{run.error}</p>}
    </div>
  );
}

export function SourceStatusList({
  sources,
  occupancy,
  locale,
  isAdmin,
  onToggle,
  busy,
  onCaptureOccupancy,
  capturingOccupancy,
  ai,
  onAnalyse,
  startingAi,
}: {
  sources: EventRadarSourceDto[];
  occupancy?: OccupancyStatusDto;
  ai?: EventRadarAiStatusDto;
  onAnalyse: () => void;
  startingAi: boolean;
  locale: string;
  isAdmin: boolean;
  onToggle: (id: string, enabled: boolean) => void;
  busy: boolean;
  onCaptureOccupancy: () => void;
  capturingOccupancy: boolean;
}) {
  const t = useTranslations('eventRadar');
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });

  return (
    <div className="space-y-3 p-4">
      {occupancy && (
        <OccupancyCard
          status={occupancy}
          locale={locale}
          isAdmin={isAdmin}
          onCapture={onCaptureOccupancy}
          capturing={capturingOccupancy}
        />
      )}
      {ai && <AiCard status={ai} locale={locale} isAdmin={isAdmin} onAnalyse={onAnalyse} starting={startingAi} />}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {sources.map((s) => {
          const state = sourceState(s);
          return (
            <li key={s.id} className="rounded-card border border-sidebar-border/60 bg-[#1A2332] p-4">
              <div className="flex items-start gap-3">
                <span className={clsx('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full', DOT[state])} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-white">{s.name}</p>
                  <p className="text-xs text-sidebar-muted">
                    {t(CITY_KEY[s.city])} · {t(`sources.state.${state}`)}
                  </p>
                </div>
                {isAdmin && (
                  <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-xs text-sidebar-muted">
                    <input
                      type="checkbox"
                      checked={s.enabled}
                      disabled={busy}
                      onChange={(e) => onToggle(s.id, e.target.checked)}
                      className="rounded border-sidebar-border"
                    />
                    {t('sources.active')}
                  </label>
                )}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <dt className="text-sidebar-muted">{t('sources.lastRun')}</dt>
                  <dd className="text-slate-200">{s.lastRunAt ? fmt.format(new Date(s.lastRunAt)) : '–'}</dd>
                </div>
                <div>
                  <dt className="text-sidebar-muted">{t('sources.upcoming')}</dt>
                  <dd className="tabular-nums text-slate-200">{s.upcomingCount}</dd>
                </div>
              </dl>
              {s.lastError && <p className="mt-2 line-clamp-2 text-xs text-rose-300">{s.lastError}</p>}
              <a
                href={s.homepage}
                target="_blank"
                rel="noreferrer noopener"
                className="mt-3 inline-flex items-center gap-1.5 text-xs text-sky-300 hover:text-sky-200 hover:underline"
              >
                {s.homepage.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                <IconExternal className="h-3.5 w-3.5" />
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
