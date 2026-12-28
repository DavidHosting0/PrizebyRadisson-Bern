'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  floorFromRoomNumber,
  roomsFreeAgainOn,
  type RoomAutoDto,
  type RoomAutoRoomDto,
  type RoomHoldDto,
  type RoomSuggestion,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { formatHoldDay, holdRoomsLabel, todayInBern } from '@/lib/room-holds';
import { AppPageBody, AppPageChrome, APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import {
  QUIET_BUTTON,
  RoomAutoCard,
  RoomAutoStartDialog,
  RoomAutoTestDialog,
  hotelTime,
} from '@/components/reception/RoomAutoAssign';
import { StatusBadge } from '@/components/StatusBadge';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';

type RoomSuggestionListItem = {
  reservationId: string;
  guestName: string | null;
  roomType: string | null;
  nights: number | null;
  numPax: number | null;
  children?: number;
  chosen?: boolean;
  suggestion: RoomSuggestion | null;
};

type RoomPlan = { items: RoomSuggestionListItem[]; auto?: RoomAutoDto };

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

const PLAN_KEY = ['room-suggestions', 'plan'];
const post = (path: string, body: unknown) =>
  api<RoomPlan>(`/reservations/${path}`, { method: 'POST', body: JSON.stringify(body) });

/** One guest in either table. */
type Row = {
  reservationId: string;
  guestName: string | null;
  roomType: string | null;
  nights: number | null;
  numPax: number | null;
  children?: number;
  roomNumber: string | null;
  roomStatus: string | null;
  stillOccupied: boolean;
  note: string;
  action?: ReactNode;
};

export default function RoomSuggestionsPage() {
  const tNav = useTranslations('nav');
  const t = useTranslations('roomSuggest');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const qc = useQueryClient();
  const { enterMobile } = useReceptionMobileMode();
  const [search, setSearch] = useState('');
  const [starting, setStarting] = useState(false);
  const [testing, setTesting] = useState<RoomAutoRoomDto | null>(null);
  /** Right after switching on, the first rooms come within seconds. */
  const busyUntil = useRef(0);

  const listQuery = useQuery({
    queryKey: PLAN_KEY,
    queryFn: () => api<RoomPlan>('/reservations/room-suggestions'),
    refetchInterval: () => (Date.now() < busyUntil.current ? 4_000 : 60_000),
  });
  const holdsQuery = useQuery({
    queryKey: ['room-holds'],
    queryFn: () => api<{ holds: RoomHoldDto[] }>('/room-holds'),
    refetchInterval: 60_000,
  });

  const takePlan = async (plan: RoomPlan) => {
    // An answer that is still on its way is older than this one.
    await qc.cancelQueries({ queryKey: PLAN_KEY });
    qc.setQueryData(PLAN_KEY, plan);
  };
  const reload = () => void qc.invalidateQueries({ queryKey: PLAN_KEY });
  const changeMut = useMutation({
    mutationFn: (input: { enabled?: boolean; live?: boolean }) => post('room-suggestions/auto', input),
    onSuccess: (plan) => {
      if (plan.auto?.enabled) busyUntil.current = Date.now() + 45_000;
      setStarting(false);
      return takePlan(plan);
    },
    onError: reload,
  });
  const keepMut = useMutation({
    mutationFn: (row: RoomAutoRoomDto) =>
      post(`${encodeURIComponent(row.reservationId)}/room-suggestion/keep`, {
        roomNumber: row.roomNumber,
        keep: !row.kept,
      }),
    onSuccess: takePlan,
    // Most likely the guest was just moved: show the new room.
    onError: reload,
  });

  const auto = listQuery.data?.auto;

  function autoRow(row: RoomAutoRoomDto): Row {
    const time = hotelTime(row.assignedAt, locale);
    const since = row.previousRoom
      ? t('auto.sinceMoved', { time, room: row.previousRoom })
      : t('auto.since', { time });
    const saving = keepMut.isPending && keepMut.variables.reservationId === row.reservationId;
    return {
      ...row,
      note: row.preview
        ? ''
        : [since, ...(row.waiting ? [t('reasons.waiting')] : row.kept ? [t('auto.kept')] : [])].join(' · '),
      action: row.preview ? (
        <button type="button" className={QUIET_BUTTON} onClick={() => setTesting(row)}>
          {t('auto.test')}
        </button>
      ) : auto?.enabled && !row.waiting ? (
        <button type="button" className={QUIET_BUTTON} disabled={saving} onClick={() => keepMut.mutate(row)}>
          {t(row.kept ? 'auto.release' : 'auto.keep')}
        </button>
      ) : null,
    };
  }

  function openRow({ suggestion, chosen, ...item }: RoomSuggestionListItem): Row {
    return {
      ...item,
      roomNumber: suggestion?.roomNumber ?? null,
      roomStatus: suggestion?.roomStatus ?? null,
      stillOccupied: suggestion?.stillOccupied ?? false,
      note: suggestion
        ? [
            ...(chosen ? [t('chosen')] : []),
            ...REASON_KEYS.filter((key) => suggestion.reasons.includes(key)).map((key) => t(`reasons.${key}`)),
          ].join(' · ')
        : '',
    };
  }

  const q = search.trim().toLowerCase();
  const sorted = useMemo(() => {
    const byName = <T extends { guestName: string | null }>(rows: T[]) =>
      [...rows].sort((a, b) => (a.guestName ?? '').localeCompare(b.guestName ?? '', locale, { sensitivity: 'base' }));
    const found = (row: Pick<Row, 'guestName' | 'reservationId' | 'roomType'>, room: string | undefined) =>
      [row.guestName, row.reservationId, row.roomType, room].filter(Boolean).join(' ').toLowerCase().includes(q);
    const given = listQuery.data?.auto?.rooms ?? [];
    // Only shown, not in EMMA yet: such a guest is in the upper table already.
    const shown = new Set(given.filter((row) => row.preview).map((row) => row.reservationId));
    return {
      given: byName(given.filter((row) => found(row, row.roomNumber))),
      open: byName(
        (listQuery.data?.items ?? []).filter(
          (row) => !shown.has(row.reservationId) && found(row, row.suggestion?.roomNumber),
        ),
      ),
    };
  }, [listQuery.data, locale, q]);

  const today = todayInBern();
  const running = (holdsQuery.data?.holds ?? []).filter((hold) => hold.fromDate <= today);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tNav('roomSuggestions')}
        description={t('description')}
        actions={<AppChromeTools onEnterMobile={enterMobile} />}
      />
      <AppPageBody>
        <div className="mx-auto max-w-[1400px] space-y-4 p-4 md:p-6">
          <RoomAutoCard
            auto={auto}
            saving={changeMut.isPending}
            onSwitch={(enabled) => changeMut.mutate({ enabled })}
            onStart={() => setStarting(true)}
          />
          {changeMut.isError ? (
            <p role="alert" className="text-sm text-red-300">
              {tCommon('error')}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              placeholder={t('search')}
              aria-label={t('search')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${APP_DARK_INPUT} w-full py-2.5 md:w-96`}
            />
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

          {auto?.enabled || auto?.rooms.length ? (
            <GuestSection
              title={t(auto.preview ? 'auto.planned' : 'auto.given')}
              hint={t(auto.preview ? 'auto.previewHint' : auto.enabled ? 'auto.givenHint' : 'auto.offHint')}
              last={auto.preview ? '' : t('auto.assigned')}
              alert={keepMut.isError ? t('auto.changed') : null}
              rows={sorted.given.map(autoRow)}
              empty={t(q ? 'noMatch' : auto.preview ? 'auto.plannedEmpty' : 'auto.givenEmpty')}
            />
          ) : null}
          <GuestSection
            title={t('open')}
            hint={t('openHint')}
            last={t('why')}
            rows={sorted.open.map(openRow)}
            empty={listQuery.isLoading ? tCommon('loading') : listQuery.isError ? tCommon('error') : t(q ? 'noMatch' : 'empty')}
          />
        </div>
      </AppPageBody>
      <RoomAutoStartDialog
        open={starting}
        busy={changeMut.isPending}
        onStart={() => changeMut.mutate({ live: true })}
        onClose={() => setStarting(false)}
      />
      {testing ? (
        <RoomAutoTestDialog
          row={testing}
          onClose={() => {
            setTesting(null);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}

/** Both tables have the same columns, so everything stands below each other. */
function GuestSection({
  title,
  hint,
  last,
  rows,
  empty,
  alert,
}: {
  title: string;
  hint: string;
  last: string;
  rows: Row[];
  empty: string;
  alert?: string | null;
}) {
  const t = useTranslations('roomSuggest');
  const router = useRouter();
  return (
    <section className={`${APP_DARK_CARD} overflow-hidden`}>
      <div className="border-b border-sidebar-border/60 px-4 py-3">
        <h2 className="text-sm font-semibold text-white">{title}</h2>
        <p className="mt-0.5 text-xs text-sidebar-muted">{hint}</p>
        {alert ? (
          <p role="alert" className="mt-1 text-xs text-amber-200">
            {alert}
          </p>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <p className="px-4 py-8 text-sm text-sidebar-muted">{empty}</p>
      ) : (
        <table className="w-full table-fixed text-left text-sm">
          <thead className="text-xs text-sidebar-muted">
            <tr className="border-b border-sidebar-border/60">
              <th className="px-4 py-3 font-medium md:w-[22%]">{t('guest')}</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell md:w-[19%]">{t('booked')}</th>
              <th className="w-[42%] px-4 py-3 font-medium md:w-[11%]">{t('room')}</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell md:w-[17%]">{t('status')}</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">{last}</th>
              <th className="hidden w-[160px] px-4 py-3 md:table-cell" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const persons = (row.numPax ?? 0) + (row.children ?? 0);
              const roomType = row.roomType?.replace(/-+$/, '').replace(/-+/, ' ') || '—';
              const stay = [
                t('nights', { count: row.nights ?? 1 }),
                ...(persons ? [t('persons', { count: persons })] : []),
              ].join(' · ');
              const floor = row.roomNumber ? floorFromRoomNumber(row.roomNumber) : null;
              const status = <RoomStatus status={row.roomStatus} stillOccupied={row.stillOccupied} />;
              const action = row.action ? <div onClick={(e) => e.stopPropagation()}>{row.action}</div> : null;
              return (
                <tr
                  key={row.reservationId}
                  className="cursor-pointer border-b border-sidebar-border/40 align-top text-white last:border-0 hover:bg-white/5 md:align-middle"
                  onClick={() => router.push(`/r/reservations/${row.reservationId}`)}
                >
                  <td className="px-4 py-3">
                    <div className="break-words font-medium">{row.guestName || '—'}</div>
                    <div className="text-xs tabular-nums text-sidebar-muted">{row.reservationId}</div>
                    <div className="mt-1 text-xs text-sidebar-muted md:hidden">{roomType}</div>
                    <div className="text-xs text-sidebar-muted md:hidden">{stay}</div>
                    {row.note ? <div className="mt-1 text-xs text-sidebar-muted md:hidden">{row.note}</div> : null}
                  </td>
                  <td className="hidden px-4 py-3 text-slate-300 md:table-cell">
                    <div>{roomType}</div>
                    <div className="text-xs text-sidebar-muted">{stay}</div>
                  </td>
                  <td className="px-4 py-3">
                    {row.roomNumber ? (
                      <>
                        <div className="text-base font-semibold tabular-nums">{row.roomNumber}</div>
                        {floor != null ? (
                          <div className="text-xs text-sidebar-muted">
                            {t('floor', { floor: floor < 0 ? `−${Math.abs(floor)}` : floor })}
                          </div>
                        ) : null}
                        <div className="mt-1.5 md:hidden">{status}</div>
                        {action ? <div className="mt-2 md:hidden">{action}</div> : null}
                      </>
                    ) : (
                      <span className="text-sidebar-muted">{t('none')}</span>
                    )}
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">{status}</td>
                  <td colSpan={action ? 1 : 2} className="hidden px-4 py-3 text-xs text-sidebar-muted md:table-cell">
                    {row.note}
                  </td>
                  {action ? <td className="hidden px-4 py-3 text-right md:table-cell">{action}</td> : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

function RoomStatus({ status, stillOccupied }: { status: string | null; stillOccupied: boolean }) {
  const t = useTranslations('roomSuggest');
  if (stillOccupied) {
    return (
      <span className="inline-flex rounded-full border border-sky-400/30 bg-sky-500/20 px-2.5 py-1 text-xs font-medium text-sky-200">
        {t('occupied')}
      </span>
    );
  }
  return status ? <StatusBadge status={status} variant="dark" /> : null;
}
