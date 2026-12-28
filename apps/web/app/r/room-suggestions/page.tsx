'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { roomsFreeAgainOn, type RoomHoldDto, type RoomSuggestion } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { formatHoldDay, holdRoomsLabel, todayInBern } from '@/lib/room-holds';
import { AppPageBody, AppPageChrome, APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { StatusBadge } from '@/components/StatusBadge';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';

type RoomSuggestionListItem = {
  reservationId: string;
  guestName: string | null;
  roomType: string | null;
  nights: number | null;
  numPax: number | null;
  children?: number;
  vipDesc: string | null;
  tier: string | null;
  chosen?: boolean;
  suggestion: RoomSuggestion | null;
};

/** not_ready is left out: the status column says it better. */
const REASON_KEYS = [
  'vip',
  'premium',
  'repeat',
  'one_night',
  'long_stay',
  'three_pax',
  'no_basement',
  'category_not_ready',
  'overbook_view',
  'overbook_corner',
  'overbook_standard',
  'wheelchair',
  'high_floor',
  'fills_floor',
  'group',
  'waiting',
  'basement_last',
] as const;

export default function RoomSuggestionsPage() {
  const tNav = useTranslations('nav');
  const t = useTranslations('roomSuggest');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const { enterMobile } = useReceptionMobileMode();
  const [search, setSearch] = useState('');

  const listQuery = useQuery({
    queryKey: ['room-suggestions', 'plan'],
    queryFn: () => api<{ items: RoomSuggestionListItem[] }>('/reservations/room-suggestions'),
    refetchInterval: 60_000,
  });
  const holdsQuery = useQuery({
    queryKey: ['room-holds'],
    queryFn: () => api<{ holds: RoomHoldDto[] }>('/room-holds'),
    refetchInterval: 60_000,
  });

  const items = useMemo(
    () =>
      [...(listQuery.data?.items ?? [])].sort((a, b) =>
        (a.guestName ?? '').localeCompare(b.guestName ?? '', locale, { sensitivity: 'base' }),
      ),
    [listQuery.data, locale],
  );
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((row) => {
      const hay = [row.guestName, row.reservationId, row.roomType, row.suggestion?.roomNumber]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, search]);

  const today = todayInBern();
  const running = (holdsQuery.data?.holds ?? []).filter((hold) => hold.fromDate <= today);
  const ready = items.filter((row) => row.suggestion?.readyNow).length;
  const without = items.filter((row) => !row.suggestion).length;
  const figures = [
    { label: t('open'), value: items.length },
    { label: t('readyCount'), value: ready },
    { label: t('notReadyCount'), value: items.length - ready - without },
    ...(without ? [{ label: t('withoutCount'), value: without }] : []),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tNav('roomSuggestions')}
        description={t('description')}
        actions={<AppChromeTools onEnterMobile={enterMobile} />}
      />
      <AppPageBody>
        <div className="mx-auto max-w-[1400px] space-y-4 p-4 md:p-6">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
            <dl className="flex flex-wrap gap-x-8 gap-y-2">
              {figures.map((figure) => (
                <div key={figure.label} className="flex flex-col-reverse">
                  <dt className="text-xs text-sidebar-muted">{figure.label}</dt>
                  <dd className="text-2xl font-semibold tabular-nums text-white">
                    {listQuery.data ? figure.value : '–'}
                  </dd>
                </div>
              ))}
            </dl>
            <Link
              href="/r/room-holds"
              className="rounded-btn border border-sidebar-border px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-sidebar-hover hover:text-white"
            >
              {t('holds')}
            </Link>
          </div>
          {running.length ? (
            <p className="text-sm text-slate-300">
              <span className="text-sidebar-muted">{t('held')}: </span>
              {running
                .map(
                  (hold) =>
                    `${holdRoomsLabel(hold, (floor) => t('floor', { floor }))} (→ ${formatHoldDay(roomsFreeAgainOn(hold), locale)})`,
                )
                .join(' · ')}
            </p>
          ) : null}
          <div className={`${APP_DARK_CARD} overflow-hidden`}>
            <div className="border-b border-sidebar-border/60 px-4 py-3">
              <input
                type="search"
                placeholder={t('search')}
                aria-label={t('search')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${APP_DARK_INPUT} w-full py-2.5`}
              />
            </div>
            {listQuery.isLoading ? (
              <p className="px-6 py-10 text-sm text-sidebar-muted">{tCommon('loading')}</p>
            ) : listQuery.isError ? (
              <p className="px-6 py-10 text-sm text-red-300">{tCommon('error')}</p>
            ) : rows.length === 0 ? (
              <p className="px-6 py-10 text-sm text-sidebar-muted">{t('empty')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm md:min-w-[820px]">
                  <thead className="text-xs text-sidebar-muted">
                    <tr className="border-b border-sidebar-border/60">
                      <th className="px-4 py-3 font-medium">{t('guest')}</th>
                      <th className="hidden px-4 py-3 font-medium md:table-cell">{t('booked')}</th>
                      <th className="px-4 py-3 font-medium">{t('suggested')}</th>
                      <th className="hidden px-4 py-3 font-medium md:table-cell">{t('status')}</th>
                      <th className="hidden px-4 py-3 font-medium md:table-cell" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const suggestion = row.suggestion;
                      const persons = (row.numPax ?? 0) + (row.children ?? 0);
                      const roomType = row.roomType?.replace(/-+$/, '') || '—';
                      const stay = [
                        t('nights', { count: row.nights ?? 1 }),
                        ...(persons ? [t('persons', { count: persons })] : []),
                      ].join(' · ');
                      return (
                        <tr
                          key={row.reservationId}
                          className="cursor-pointer border-b border-sidebar-border/40 text-white last:border-0 hover:bg-white/5"
                          onClick={() => router.push(`/r/reservations/${row.reservationId}`)}
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium">{row.guestName || '—'}</div>
                            <div className="text-xs tabular-nums text-sidebar-muted">{row.reservationId}</div>
                            <div className="mt-1 text-xs text-sidebar-muted md:hidden">{roomType}</div>
                            <div className="text-xs text-sidebar-muted md:hidden">{stay}</div>
                          </td>
                          <td className="hidden px-4 py-3 text-slate-300 md:table-cell">
                            <div>{roomType}</div>
                            <div className="text-xs text-sidebar-muted">{stay}</div>
                          </td>
                          <td className="px-4 py-3">
                            {suggestion ? (
                              <>
                                <div className="text-base font-semibold tabular-nums">{suggestion.roomNumber}</div>
                                {suggestion.floor != null ? (
                                  <div className="text-xs text-sidebar-muted">
                                    {t('floor', {
                                      floor: suggestion.floor < 0 ? `−${Math.abs(suggestion.floor)}` : suggestion.floor,
                                    })}
                                  </div>
                                ) : null}
                                <div className="mt-1.5 md:hidden">
                                  <SuggestedRoomStatus suggestion={suggestion} />
                                </div>
                              </>
                            ) : (
                              <span className="text-sidebar-muted">{t('none')}</span>
                            )}
                          </td>
                          <td className="hidden px-4 py-3 md:table-cell">
                            <SuggestedRoomStatus suggestion={suggestion} />
                          </td>
                          <td className="hidden px-4 py-3 text-xs text-sidebar-muted md:table-cell">
                            {suggestion
                              ? [
                                  ...(row.chosen ? [t('chosen')] : []),
                                  ...REASON_KEYS.filter((key) => suggestion.reasons.includes(key)).map((key) =>
                                    t(`reasons.${key}`),
                                  ),
                                ].join(' · ')
                              : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </AppPageBody>
    </div>
  );
}

function SuggestedRoomStatus({ suggestion }: { suggestion: RoomSuggestion | null }) {
  const t = useTranslations('roomSuggest');
  if (suggestion?.stillOccupied) {
    return (
      <span className="inline-flex rounded-full border border-sky-400/30 bg-sky-500/20 px-2.5 py-1 text-xs font-medium text-sky-200">
        {t('occupied')}
      </span>
    );
  }
  return suggestion?.roomStatus ? <StatusBadge status={suggestion.roomStatus} variant="dark" /> : null;
}
