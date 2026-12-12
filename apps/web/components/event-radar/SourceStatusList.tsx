'use client';

import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import type { EventRadarSourceDto } from '@housekeeping/shared';
import { CITY_KEY, IconExternal } from './event-radar-style';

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

export function SourceStatusList({
  sources,
  locale,
  isAdmin,
  onToggle,
  busy,
}: {
  sources: EventRadarSourceDto[];
  locale: string;
  isAdmin: boolean;
  onToggle: (id: string, enabled: boolean) => void;
  busy: boolean;
}) {
  const t = useTranslations('eventRadar');
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });

  return (
    <ul className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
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
  );
}
