'use client';

import clsx from 'clsx';
import { useLocale, useTranslations } from 'next-intl';
import {
  HOTEL_TIME_ZONE,
  ROOM_AUTO_ASSIGN,
  dateTimeFormat,
  intlLocale,
  type RoomAutoDto,
  type SupportedLocale,
} from '@housekeeping/shared';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { PermissionToggle } from '@/components/admin/PermissionToggle';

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

/** What the automatic assignment is doing right now. Admins get the switch, everybody else sees its state. */
export function RoomAutoCard({
  auto,
  saving = false,
  onSwitch,
}: {
  auto: RoomAutoDto | undefined;
  saving?: boolean;
  onSwitch?: (enabled: boolean) => void;
}) {
  const t = useTranslations('roomSuggest');
  const locale = useLocale();
  const title = t('auto.title');
  const description = t('auto.description', {
    from: ROOM_AUTO_ASSIGN.fromHour,
    until: ROOM_AUTO_ASSIGN.untilHour,
    percent: ROOM_AUTO_ASSIGN.sharePercent,
    everybody: ROOM_AUTO_ASSIGN.everybodyFromHour,
  });
  const figures = [
    { label: t('auto.inspected'), value: auto?.figures.inspected },
    { label: t('auto.given'), value: auto?.rooms.length },
    { label: t('open'), value: auto?.figures.withoutRoom },
    { label: t('auto.unfinished'), value: auto?.figures.unfinished },
  ];
  return (
    <section className={`${APP_DARK_CARD} p-1`}>
      {onSwitch ? (
        <PermissionToggle
          title={title}
          description={description}
          checked={auto?.enabled ?? false}
          disabled={!auto || saving}
          onChange={onSwitch}
        />
      ) : (
        <div className="px-3 py-3">
          <div className="flex items-center justify-between gap-4">
            <p className="min-w-0 font-medium text-white">{title}</p>
            {auto ? (
              <span
                className={clsx(
                  'inline-flex shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium',
                  auto.enabled
                    ? 'border-emerald-400/30 bg-emerald-500/20 text-emerald-200'
                    : 'border-sidebar-border bg-white/5 text-slate-300',
                )}
              >
                {t(auto.enabled ? 'auto.on' : 'auto.off')}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 max-w-4xl text-sm text-sidebar-muted">{description}</p>
        </div>
      )}
      {auto?.problem ? (
        <p role="status" className="mx-3 mb-3 mt-1 rounded-lg border border-amber-400/30 bg-amber-500/15 px-3 py-2 text-sm text-amber-200">
          {t(`auto.problem.${auto.problem.code}`, { time: hotelTime(auto.problem.at, locale) })}
        </p>
      ) : null}
      <dl
        className={clsx(
          'grid grid-cols-2 gap-x-6 gap-y-4 border-t border-sidebar-border/60 pb-3 pt-4 md:grid-cols-4',
          // The switch has a transparent border of one pixel; the figures stand right below its text.
          onSwitch ? 'px-[13px]' : 'px-3',
        )}
      >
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
