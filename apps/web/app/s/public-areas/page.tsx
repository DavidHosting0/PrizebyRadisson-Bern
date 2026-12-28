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
const FREQUENCY_DAYS = [1, 2, 3, 7];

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
        }),
      }),
    onSuccess: () => {
      setName('');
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
                  <div className="min-w-[140px] flex-1">
                    <p className="font-semibold text-white">{a.name}</p>
                    <p className="text-xs text-sidebar-muted">
                      {kindLabel(a.kind)}
                      {a.floor != null ? ` · ${floorLabel(a.floor)}` : ''}
                      {a.isDueToday ? ` · ${t('dueToday')}` : ''}
                      {!a.isActive ? ` · ${t('inactive')}` : ''}
                    </p>
                  </div>
                  <select
                    className={APP_DARK_INPUT + ' min-h-[44px]'}
                    value={a.frequencyDays}
                    onChange={(e) =>
                      patch.mutate({ id: a.id, body: { frequencyDays: Number(e.target.value) } })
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
