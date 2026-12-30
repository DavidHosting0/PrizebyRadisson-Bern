'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RoomAutoDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { AppPageBody, AppPageChrome } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { QUIET_BUTTON, RoomAutoCard } from '@/components/reception/RoomAutoAssign';

type RoomPlan = { auto?: RoomAutoDto };

/** The same data as the front office page "Room suggestions". */
const PLAN_KEY = ['room-suggestions', 'plan'];

export default function AdminRoomAssignmentPage() {
  const t = useTranslations('roomSuggest');
  const tNav = useTranslations('nav');
  const tAdmin = useTranslations('admin.nav');
  const tCommon = useTranslations('common');
  const qc = useQueryClient();

  const plan = useQuery({
    queryKey: PLAN_KEY,
    queryFn: () => api<RoomPlan>('/reservations/room-suggestions'),
    refetchInterval: 30_000,
  });
  const change = useMutation({
    mutationFn: (enabled: boolean) =>
      api<RoomPlan>('/reservations/room-suggestions/auto', { method: 'POST', body: JSON.stringify({ enabled }) }),
    onSuccess: async (next) => {
      // An answer that is still on its way is older than this one.
      await qc.cancelQueries({ queryKey: PLAN_KEY });
      qc.setQueryData(PLAN_KEY, next);
    },
    onError: () => void qc.invalidateQueries({ queryKey: PLAN_KEY }),
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tAdmin('zimmerzuteilung')}
        description={t('auto.adminDescription')}
        actions={<AppChromeTools />}
      />
      <AppPageBody>
        <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
          <RoomAutoCard auto={plan.data?.auto} saving={change.isPending} onSwitch={(enabled) => change.mutate(enabled)} />
          {change.isError || plan.isError ? (
            <p role="alert" className="text-sm text-red-300">
              {tCommon('error')}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p className="min-w-0 flex-1 basis-72 text-sm text-sidebar-muted">{t('auto.safe')}</p>
            <Link href="/r/room-suggestions" className={QUIET_BUTTON}>
              {tNav('roomSuggestions')}
            </Link>
          </div>
        </div>
      </AppPageBody>
    </div>
  );
}
