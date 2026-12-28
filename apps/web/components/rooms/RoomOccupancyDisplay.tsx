'use client';

import type { GuestStaySignals, RoomOccupancy } from '@housekeeping/shared';
import { useTranslations } from 'next-intl';
import { GuestStayTypeIcons } from '@/components/reception/GuestStayTypeIcons';

function toStaySignals(occupancy: RoomOccupancy): GuestStaySignals {
  return {
    stayover: occupancy.stayover,
    isRestant: occupancy.isRestant,
    isExtensiveRestant: occupancy.isExtensiveRestant,
    nightsInHouse: occupancy.nightsInHouse,
    isArrivalToday: occupancy.isArrivalToday,
    isDepartureToday: occupancy.isDepartureToday,
    checkOut: occupancy.checkOut,
    ocoDone: occupancy.ocoDone,
  };
}

type OccupancyTranslator = ReturnType<typeof useTranslations<'occupancy'>>;

function occupancyHint(occupancy: RoomOccupancy, t: OccupancyTranslator): string | null {
  const guest = occupancy.mainGuestName?.trim();
  if (occupancy.isDepartureToday) {
    const checkedOut = occupancy.checkOut || occupancy.ocoDone;
    const status = checkedOut ? t('checkedOut') : t('guestStillInRoom');
    return guest ? t('guestWithStatus', { guest, status }) : t('departureTodayWithStatus', { status });
  }
  if (guest) return guest;
  if (occupancy.isArrivalToday) return t('checkedInToday');
  if (occupancy.isExtensiveRestant) return t('extensiveRestant');
  if (occupancy.isRestant) return t('restant');
  return t('occupied');
}

export function RoomOccupancyBadges({
  occupancy,
  onColor,
  size = 'sm',
}: {
  occupancy: RoomOccupancy | null | undefined;
  onColor?: boolean;
  size?: 'xs' | 'sm' | 'md';
}) {
  if (!occupancy) return null;
  return <GuestStayTypeIcons stay={toStaySignals(occupancy)} size={size} onColor={onColor} />;
}

export function RoomOccupancyGuestLine({
  occupancy,
  compact,
  onColor,
  colorClass = onColor ? 'text-white/95' : 'text-ink-muted',
}: {
  occupancy: RoomOccupancy | null | undefined;
  compact?: boolean;
  onColor?: boolean;
  colorClass?: string;
}) {
  const t = useTranslations('occupancy');
  if (!occupancy) return null;
  const text = occupancyHint(occupancy, t);
  if (!text) return null;
  return (
    <p
      className={`truncate font-medium ${colorClass} ${compact ? 'text-[10px] leading-tight' : 'text-xs'}`}
      title={occupancy.mainGuestName?.trim() || text}
    >
      {text}
    </p>
  );
}

export function RoomOccupancySection({
  occupancy,
  tone = 'light',
}: {
  occupancy: RoomOccupancy | null | undefined;
  tone?: 'light' | 'dark';
}) {
  const t = useTranslations('occupancy');
  const dark = tone === 'dark';

  if (!occupancy) {
    return (
      <section
        className={
          dark
            ? 'rounded-xl border border-sidebar-border/60 bg-sidebar p-4'
            : 'rounded-xl border border-border bg-surface-muted/30 p-4'
        }
      >
        <h3
          className={
            dark
              ? 'text-xs font-bold uppercase tracking-wider text-sidebar-muted'
              : 'text-xs font-bold uppercase tracking-wider text-ink-muted'
          }
        >
          {t('sectionTitle')}
        </h3>
        <p className={dark ? 'mt-2 text-sm text-sidebar-muted' : 'mt-2 text-sm text-ink-muted'}>
          {t('noActiveGuest')}
        </p>
      </section>
    );
  }

  const departureStatus =
    occupancy.checkOut || occupancy.ocoDone ? t('checkedOut') : t('guestStillInRoom');

  return (
    <section
      className={
        dark
          ? 'rounded-xl border border-sidebar-border/60 bg-sidebar p-4'
          : 'rounded-xl border border-border bg-surface-muted/30 p-4'
      }
    >
      <h3
        className={
          dark
            ? 'text-xs font-bold uppercase tracking-wider text-sidebar-muted'
            : 'text-xs font-bold uppercase tracking-wider text-ink-muted'
        }
      >
        {t('sectionTitle')}
      </h3>
      <dl className="mt-3 space-y-2 text-sm">
        <div>
          <dt
            className={
              dark
                ? 'text-xs font-semibold uppercase tracking-wide text-sidebar-muted'
                : 'text-xs font-semibold uppercase tracking-wide text-ink-muted'
            }
          >
            {t('guest')}
          </dt>
          <dd className={dark ? 'mt-0.5 font-medium text-white' : 'mt-0.5 font-medium text-ink'}>
            {occupancy.mainGuestName?.trim() || '—'}
          </dd>
        </div>
        <div>
          <dt
            className={
              dark
                ? 'text-xs font-semibold uppercase tracking-wide text-sidebar-muted'
                : 'text-xs font-semibold uppercase tracking-wide text-ink-muted'
            }
          >
            {t('departure')}
          </dt>
          <dd className={dark ? 'mt-0.5 text-white' : 'mt-0.5 text-ink'}>
            {occupancy.departureDate}
            {occupancy.expectedDepartureTime ? ` · ${occupancy.expectedDepartureTime}` : ''}
          </dd>
        </div>
        <div>
          <dt
            className={
              dark
                ? 'text-xs font-semibold uppercase tracking-wide text-sidebar-muted'
                : 'text-xs font-semibold uppercase tracking-wide text-ink-muted'
            }
          >
            {t('status')}
          </dt>
          <dd className="mt-1 flex flex-wrap items-center gap-2">
            <RoomOccupancyBadges occupancy={occupancy} />
            {occupancy.isDepartureToday && (
              <span
                className={
                  dark
                    ? occupancy.checkOut || occupancy.ocoDone
                      ? 'text-sm font-medium text-emerald-300'
                      : 'text-sm font-medium text-amber-200'
                    : occupancy.checkOut || occupancy.ocoDone
                      ? 'text-sm font-medium text-emerald-700'
                      : 'text-sm font-medium text-amber-800'
                }
              >
                {departureStatus}
              </span>
            )}
            {!occupancy.isDepartureToday &&
              !occupancy.isRestant &&
              !occupancy.isArrivalToday && (
              <span className={dark ? 'text-sidebar-muted' : 'text-ink-muted'}>{t('inHouse')}</span>
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}
