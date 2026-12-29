'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import {
  HOTEL_TIME_ZONE,
  ROOM_AUTO_ASSIGN,
  dateTimeFormat,
  intlLocale,
  type RoomAutoDto,
  type RoomAutoRoomDto,
  type RoomAutoTestStep,
  type SupportedLocale,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { PermissionToggle } from '@/components/admin/PermissionToggle';
import { FormDialog } from '@/components/forms/FormDialog';
import { DuoDoor, IconCheck, IconX } from '@/components/nav/duotone-icons';

export const QUIET_BUTTON =
  'whitespace-nowrap rounded-btn border border-sidebar-border px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-sidebar-hover hover:text-white disabled:opacity-50';

/** Clock time in the hotel: "13:20". */
export function hotelTime(iso: string, locale: string): string {
  return dateTimeFormat(intlLocale(locale as SupportedLocale), {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: HOTEL_TIME_ZONE,
  }).format(new Date(iso));
}

/** Switch, figures and what is going on right now. */
export function RoomAutoCard({
  auto,
  saving,
  onSwitch,
  onStart,
}: {
  auto: RoomAutoDto | undefined;
  saving: boolean;
  onSwitch: (enabled: boolean) => void;
  onStart: () => void;
}) {
  const t = useTranslations('roomSuggest');
  const locale = useLocale();
  const figures = [
    { label: t('auto.inspected'), value: auto?.figures.inspected },
    { label: t(auto?.preview ? 'auto.planned' : 'auto.given'), value: auto?.rooms.length },
    { label: t('open'), value: auto?.figures.withoutRoom },
    { label: t('auto.unfinished'), value: auto?.figures.unfinished },
  ];
  return (
    <section className={`${APP_DARK_CARD} p-1`}>
      <PermissionToggle
        title={t('auto.title')}
        description={t('auto.description', {
          from: ROOM_AUTO_ASSIGN.fromHour,
          until: ROOM_AUTO_ASSIGN.untilHour,
          percent: ROOM_AUTO_ASSIGN.sharePercent,
          everybody: ROOM_AUTO_ASSIGN.everybodyFromHour,
        })}
        checked={auto?.enabled ?? false}
        disabled={!auto || saving}
        onChange={onSwitch}
      />
      {auto?.problem ? (
        <p role="status" className="mx-3 mb-3 mt-1 rounded-lg border border-amber-400/30 bg-amber-500/15 px-3 py-2 text-sm text-amber-200">
          {t(`auto.problem.${auto.problem.code}`, { time: hotelTime(auto.problem.at, locale) })}
        </p>
      ) : null}
      {auto?.preview ? (
        <div className="mx-3 mb-3 mt-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-sidebar-border/60 bg-white/5 px-3 py-3">
          <p className="min-w-0 flex-1 basis-64 text-sm text-slate-200">{t('auto.previewNotice')}</p>
          <button
            type="button"
            className="rounded-btn bg-action px-4 py-2 text-sm font-medium text-white transition hover:bg-action/90 disabled:opacity-50"
            disabled={saving}
            onClick={onStart}
          >
            {t('auto.start')}
          </button>
        </div>
      ) : null}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-sidebar-border/60 px-3 pb-3 pt-4 md:grid-cols-4">
        {figures.map((figure) => (
          <div key={figure.label} className="flex flex-col-reverse justify-end">
            <dt className="text-xs text-sidebar-muted">{figure.label}</dt>
            <dd className="text-2xl font-semibold tabular-nums text-white">{figure.value ?? '–'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** From only showing to writing the rooms into EMMA. */
export function RoomAutoStartDialog({
  open,
  busy,
  onStart,
  onClose,
}: {
  open: boolean;
  busy: boolean;
  onStart: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('roomSuggest');
  return (
    <FormDialog
      open={open}
      onClose={onClose}
      icon={<DuoDoor />}
      title={t('auto.startTitle')}
      submitLabel={t('auto.startYes')}
      busy={busy}
      onSubmit={onStart}
    >
      <p className="text-sm leading-relaxed">{t('auto.startText')}</p>
      <p className="text-sm leading-relaxed">{t('auto.startSafe')}</p>
    </FormDialog>
  );
}

/** Gives one guest the room in EMMA, changes it and changes it back, and says how that went. */
export function RoomAutoTestDialog({ row, onClose }: { row: RoomAutoRoomDto; onClose: () => void }) {
  const t = useTranslations('roomSuggest');
  const [steps, setSteps] = useState<RoomAutoTestStep[] | null>(null);
  const test = useMutation({
    mutationFn: () =>
      api<{ steps: RoomAutoTestStep[] }>(
        `/reservations/${encodeURIComponent(row.reservationId)}/room-suggestion/auto-test`,
        { method: 'POST' },
      ),
    onSuccess: (result) => setSteps(result.steps),
  });
  const over = steps !== null || test.isError;
  const labels = ['auto.testGiven', 'auto.testChanged', 'auto.testBack'] as const;
  const now = steps?.filter((step) => step.ok).at(-1)?.room;
  return (
    <FormDialog
      open
      // EMMA is being changed: the result should not get lost.
      onClose={() => !test.isPending && onClose()}
      icon={<DuoDoor />}
      title={t('auto.testTitle', { guest: row.guestName ?? row.reservationId })}
      submitLabel={t(over ? 'auto.testClose' : test.isPending ? 'auto.testBusy' : 'auto.testYes')}
      busy={test.isPending}
      onSubmit={() => (over ? onClose() : test.mutate())}
      cancelable={!over && !test.isPending}
    >
      {steps ? (
        <div role="status" className="space-y-3 text-sm leading-relaxed">
          <ul className="space-y-2">
            {steps.map((step, i) => (
              <li key={i} className="flex gap-2.5">
                {step.ok ? (
                  <IconCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
                ) : (
                  <IconX className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
                )}
                <span className="min-w-0">
                  {t(step.ok ? labels[i] : 'auto.testFailed', { room: step.room })}
                  {step.ok ? null : <span className="block text-sidebar-muted">{step.message ?? t('auto.testMoved')}</span>}
                </span>
              </li>
            ))}
          </ul>
          {steps.length === 1 && steps[0].ok ? <p>{t('auto.testNoSecond')}</p> : null}
          {now ? <p>{t('auto.testNow', { room: now })}</p> : null}
        </div>
      ) : test.isError ? (
        <p role="alert" className="text-sm leading-relaxed">
          {t('auto.testError')}
        </p>
      ) : (
        <p className="text-sm leading-relaxed">{t('auto.testText', { room: row.roomNumber })}</p>
      )}
    </FormDialog>
  );
}
