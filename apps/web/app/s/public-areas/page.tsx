'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { PublicAreaDto, PublicAreaKind } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { AppPageChrome, AppPageBody, APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { useSupervisorMobileMode } from '@/lib/supervisor-mobile-context';
import { useFloorLabel } from '@/lib/hooks/useFloorLabel';

const KINDS: PublicAreaKind[] = ['corridor', 'glass', 'elevator', 'staff', 'custom'];

/** Offered cleaning intervals in days. */
const FREQUENCY_DAYS = [1, 2, 3, 7, 14, 30, 90];
const TIMES_PER_DAY = [1, 2, 3, 4];

export default function PublicAreasPage() {
  const qc = useQueryClient();
  const t = useTranslations('supervisorPages.publicAreas');
  const tNav = useTranslations('nav');
  const tPlan = useTranslations('floorPlan');
  const tCommon = useTranslations('common');
  const floorLabel = useFloorLabel();
  const { enterMobile } = useSupervisorMobileMode();
  const { data: areas = [], isLoading, error } = useQuery({
    queryKey: ['public-areas'],
    queryFn: () => api<PublicAreaDto[]>('/public-areas'),
  });

  const [name, setName] = useState('');
  const [kind, setKind] = useState<PublicAreaKind>('corridor');
  const [floor, setFloor] = useState('');
  const [frequencyDays, setFrequencyDays] = useState(1);
  const [timesPerDay, setTimesPerDay] = useState(1);
  const [minutes, setMinutes] = useState('');

  const sync = useMutation({
    mutationFn: () =>
      api<{ created: number; skipped: number }>('/public-areas/sync-floor-plans', {
        method: 'POST',
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['public-areas'] }),
  });

  const create = useMutation({
    mutationFn: () =>
      api('/public-areas', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          kind,
          floor: floor.trim() ? Number(floor) : null,
          frequencyDays,
          timesPerDay: frequencyDays === 1 ? timesPerDay : 1,
          durationMinutes: Number(minutes) > 0 ? Math.round(Number(minutes)) : undefined,
        }),
      }),
    onSuccess: () => {
      setName('');
      setMinutes('');
      setTimesPerDay(1);
      qc.invalidateQueries({ queryKey: ['public-areas'] });
    },
  });

  const patch = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      api(`/public-areas/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['public-areas'] }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/public-areas/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['public-areas'] }),
  });

  const kindLabel = (k: PublicAreaKind): string =>
    k === 'custom' ? t('kindCustom') : k === 'corridor' ? tPlan('corridorName') : tPlan(k);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tNav('publicAreas')}
        description={t('subtitle')}
        actions={<AppChromeTools onEnterMobile={enterMobile} />}
      />

      <AppPageBody>
        <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              className="border border-sidebar-border bg-transparent text-white hover:bg-white/10"
              disabled={sync.isPending}
              onClick={() => sync.mutate()}
            >
              {sync.isPending ? t('syncing') : t('sync')}
            </Button>
            {sync.data && (
              <p className="self-center text-sm text-sidebar-muted">
                {t('syncResult', { created: sync.data.created, skipped: sync.data.skipped })}
              </p>
            )}
          </div>

          <div className={APP_DARK_CARD + ' space-y-3 p-5'}>
            <h2 className="text-sm font-semibold text-white">{t('addTitle')}</h2>
            <div className="flex flex-wrap gap-2">
              <input
                className={APP_DARK_INPUT + ' min-h-[44px] min-w-[160px] flex-1'}
                placeholder={t('name')}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <select
                className={APP_DARK_INPUT + ' min-h-[44px]'}
                value={kind}
                onChange={(e) => setKind(e.target.value as PublicAreaKind)}
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {kindLabel(k)}
                  </option>
                ))}
              </select>
              <input
                className={APP_DARK_INPUT + ' min-h-[44px] w-24'}
                placeholder={tPlan('floor')}
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
              />
              <select
                className={APP_DARK_INPUT + ' min-h-[44px]'}
                value={frequencyDays}
                onChange={(e) => setFrequencyDays(Number(e.target.value))}
              >
                {FREQUENCY_DAYS.map((days) => (
                  <option key={days} value={days}>
                    {t('frequency', { days })}
                  </option>
                ))}
              </select>
              {frequencyDays === 1 && (
                <select
                  className={APP_DARK_INPUT + ' min-h-[44px]'}
                  aria-label={t('times')}
                  value={timesPerDay}
                  onChange={(e) => setTimesPerDay(Number(e.target.value))}
                >
                  {TIMES_PER_DAY.map((count) => (
                    <option key={count} value={count}>
                      {t('perDay', { count })}
                    </option>
                  ))}
                </select>
              )}
              <input
                className={APP_DARK_INPUT + ' min-h-[44px] w-28'}
                type="number"
                min={1}
                placeholder={t('minutes')}
                aria-label={t('minutes')}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
              <Button
                variant="action"
                disabled={!name.trim() || create.isPending}
                onClick={() => create.mutate()}
              >
                {t('add')}
              </Button>
            </div>
          </div>

          {isLoading && <p className="text-sm text-sidebar-muted">{tCommon('loading')}</p>}
          {error && <p className="text-sm text-red-400">{t('loadError')}</p>}

          <ul className="space-y-3">
            {areas.map((a) => (
              <li key={a.id}>
                <div className={APP_DARK_CARD + ' flex flex-wrap items-center gap-3 p-4'}>
                  <div className="w-full">
                    <p className="font-semibold text-white">{a.name}</p>
                    <p className="text-xs text-sidebar-muted">
                      {kindLabel(a.kind)}
                      {a.floor != null ? ` · ${floorLabel(a.floor)}` : ''}
                      {!a.isActive ? ` · ${t('inactive')}` : ''}
                    </p>
                  </div>
                  <select
                    className={APP_DARK_INPUT + ' min-h-[44px]'}
                    value={a.frequencyDays}
                    onChange={(e) =>
                      patch.mutate({
                        id: a.id,
                        body: {
                          frequencyDays: Number(e.target.value),
                          ...(Number(e.target.value) > 1 ? { timesPerDay: 1 } : {}),
                        },
                      })
                    }
                  >
                    {FREQUENCY_DAYS.map((days) => (
                      <option key={days} value={days}>
                        {t('frequency', { days })}
                      </option>
                    ))}
                    {!FREQUENCY_DAYS.includes(a.frequencyDays) && (
                      <option value={a.frequencyDays}>{t('frequency', { days: a.frequencyDays })}</option>
                    )}
                  </select>
                  {(a.frequencyDays === 1 || a.timesPerDay > 1) && (
                    <select
                      className={APP_DARK_INPUT + ' min-h-[44px]'}
                      aria-label={t('times')}
                      value={a.timesPerDay}
                      onChange={(e) =>
                        patch.mutate({ id: a.id, body: { timesPerDay: Number(e.target.value) } })
                      }
                    >
                      {[...new Set([...TIMES_PER_DAY, a.timesPerDay])].map((count) => (
                        <option key={count} value={count}>
                          {t('perDay', { count })}
                        </option>
                      ))}
                    </select>
                  )}
                  <label className="flex items-center gap-2 text-xs text-sidebar-muted">
                    <input
                      key={a.durationMinutes ?? 'none'}
                      className={APP_DARK_INPUT + ' min-h-[44px] w-20'}
                      type="number"
                      min={1}
                      defaultValue={a.durationMinutes ?? ''}
                      onBlur={(e) => {
                        const next = Math.round(Number(e.target.value)) || null;
                        if (next !== a.durationMinutes && (next === null || next > 0)) {
                          patch.mutate({ id: a.id, body: { durationMinutes: next } });
                        }
                      }}
                    />
                    {t('minutes')}
                  </label>
                  <div className="ml-auto flex">
                    <Button
                      variant="ghost"
                      className="text-sidebar-muted hover:bg-white/10 hover:text-white"
                      onClick={() => patch.mutate({ id: a.id, body: { isActive: !a.isActive } })}
                    >
                      {a.isActive ? t('deactivate') : t('activate')}
                    </Button>
                    <Button
                      variant="ghost"
                      className="text-sidebar-muted hover:bg-white/10 hover:text-white"
                      onClick={() => remove.mutate(a.id)}
                    >
                      {tCommon('delete')}
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {!isLoading && areas.length === 0 && (
            <p className="text-sm text-sidebar-muted">
              {t('empty')}
            </p>
          )}
        </div>
      </AppPageBody>
    </div>
  );
}
