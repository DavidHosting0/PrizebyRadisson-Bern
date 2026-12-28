'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import type {
  BreakfastDayEntryDto,
  BreakfastForecastDayDto,
  BreakfastSpecialWishDto,
  BreakfastTodayDto,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { usePermission } from '@/lib/auth-context';
import {
  addDaysIso,
  apiErrorStatus,
  arrivalBuckets,
  BREAKFAST_TODAY_QUERY_KEY,
  computeTotals,
  filterEntries,
  groupWishesByRoom,
  patchServed,
  prefixMatches,
  sortEntriesByRoom,
  type BreakfastFilter,
} from '@/lib/breakfast-board';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { useWakeLock } from '@/lib/hooks/useWakeLock';
import { useToast } from '@/components/toast/ToastProvider';
import { BREAKFAST_ROOM_MAX_DIGITS, BreakfastNumpad } from './BreakfastNumpad';
import {
  BREAKFAST_MAX_PERSONS,
  BREAKFAST_MIN_PERSONS,
  BreakfastCheckInCard,
  BreakfastRoomDisplay,
} from './breakfast/BreakfastCheckInPanel';
import { IconKeypad, IconX } from './breakfast/BreakfastIcons';
import { BreakfastRoomRow, BreakfastRoomTile, BreakfastTileSkeleton } from './breakfast/BreakfastRoomTile';
import { BreakfastServiceBar } from './breakfast/BreakfastServiceBar';
import {
  BreakfastClock,
  BreakfastFilterTabs,
  BreakfastKioskControls,
} from './breakfast/BreakfastToolbar';
import { BreakfastUndoBar, type BreakfastUndoState } from './breakfast/BreakfastUndoBar';

const LARGE_TEXT_KEY = 'hk_kitchen_breakfast_large_text';
const KEEP_AWAKE_KEY = 'hk_kitchen_breakfast_keep_awake';
const DEFAULT_BOOK_PERSONS = 2;

type ServeVars = { entry: BreakfastDayEntryDto; served: boolean };

/**
 * Kitchen breakfast board (/k/breakfast). Landscape tablet first: service overview on top, room tiles
 * on the left, room read-out + numpad on the right. Phones get a list with a quick "here" button and
 * the numpad in a bottom sheet.
 */
export function BreakfastBoard() {
  const t = useTranslations('kitchen');
  const tCommon = useTranslations('common');
  const format = useFormatter();
  const toast = useToast();
  const qc = useQueryClient();
  const canWrite = usePermission('BREAKFAST_WRITE');
  const canReadWishes = usePermission('BREAKFAST_WISHES_READ');
  const isWide = useMediaQuery('(min-width: 768px)', true);
  const isXl = useMediaQuery('(min-width: 1280px)', true);
  const now = useNow({ updateInterval: 30_000 });
  const wake = useWakeLock(KEEP_AWAKE_KEY);

  const [filter, setFilter] = useState<BreakfastFilter>('open');
  const [input, setInput] = useState('');
  const [bookPersons, setBookPersons] = useState(DEFAULT_BOOK_PERSONS);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<BreakfastUndoState | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [largeText, setLargeText] = useState(false);

  useEffect(() => {
    setLargeText(window.localStorage.getItem(LARGE_TEXT_KEY) === '1');
  }, []);

  const toggleLargeText = useCallback(() => {
    setLargeText((prev) => {
      window.localStorage.setItem(LARGE_TEXT_KEY, prev ? '0' : '1');
      return !prev;
    });
  }, []);

  const changeInput = useCallback((next: string) => {
    setInput(next.slice(0, BREAKFAST_ROOM_MAX_DIGITS));
    setError(null);
    setBookPersons(DEFAULT_BOOK_PERSONS);
  }, []);

  // ---- data -------------------------------------------------------------------------------

  const todayQ = useQuery({
    queryKey: BREAKFAST_TODAY_QUERY_KEY,
    queryFn: () => api<BreakfastTodayDto>('/breakfast/today'),
    refetchInterval: 20_000,
  });
  const serviceDate = todayQ.data?.serviceDate;

  const wishesQ = useQuery({
    queryKey: ['breakfast', 'wishes', serviceDate, 'OPEN'],
    queryFn: () =>
      api<BreakfastSpecialWishDto[]>(`/breakfast/wishes?date=${serviceDate}&status=OPEN`),
    enabled: canReadWishes && Boolean(serviceDate),
    refetchInterval: 60_000,
  });

  const tomorrow = serviceDate ? addDaysIso(serviceDate, 1) : null;
  const forecastQ = useQuery({
    queryKey: ['breakfast', 'forecast', tomorrow, tomorrow],
    queryFn: () =>
      api<BreakfastForecastDayDto[]>(`/breakfast/forecast?from=${tomorrow}&to=${tomorrow}`),
    enabled: Boolean(tomorrow),
    staleTime: 5 * 60_000,
  });

  const entries = useMemo(() => sortEntriesByRoom(todayQ.data?.entries ?? []), [todayQ.data]);
  const wishesByRoom = useMemo(() => groupWishesByRoom(wishesQ.data ?? []), [wishesQ.data]);
  const totals = useMemo(() => computeTotals(entries, wishesByRoom), [entries, wishesByRoom]);
  const buckets = useMemo(() => arrivalBuckets(entries, now), [entries, now]);
  const visible = useMemo(() => filterEntries(entries, filter), [entries, filter]);
  const match = useMemo(
    () => (input ? (entries.find((e) => e.room.roomNumber === input) ?? null) : null),
    [entries, input],
  );
  const suggestions = useMemo(
    () => (match ? [] : prefixMatches(entries, input)),
    [entries, input, match],
  );
  const tomorrowGuests = forecastQ.data
    ? (forecastQ.data.find((d) => d.serviceDate === tomorrow)?.totalPersons ?? 0)
    : undefined;
  const genericWish = !canReadWishes;

  // ---- mutations --------------------------------------------------------------------------

  const serveMut = useMutation({
    mutationFn: ({ entry, served }: ServeVars) =>
      api<BreakfastDayEntryDto>(`/breakfast/entries/${entry.id}/serve`, {
        method: 'PATCH',
        body: JSON.stringify({ served }),
      }),
    onMutate: async ({ entry, served }) => {
      await qc.cancelQueries({ queryKey: BREAKFAST_TODAY_QUERY_KEY });
      qc.setQueryData<BreakfastTodayDto>(BREAKFAST_TODAY_QUERY_KEY, (data) =>
        data ? patchServed(data, entry.id, served ? new Date().toISOString() : null) : data,
      );
    },
    onError: (_err, { entry }) => {
      // Put back only this room; other check-ins running at the same time stay.
      qc.setQueryData<BreakfastTodayDto>(BREAKFAST_TODAY_QUERY_KEY, (data) =>
        data ? { ...data, entries: data.entries.map((e) => (e.id === entry.id ? entry : e)) } : data,
      );
      toast.push(t('error.saveFailed', { room: entry.room.roomNumber }), 'warning');
    },
    onSettled: () => qc.invalidateQueries({ queryKey: BREAKFAST_TODAY_QUERY_KEY }),
  });

  const bookMut = useMutation({
    mutationFn: (payload: { roomNumber: string; persons: number }) =>
      api<BreakfastDayEntryDto>('/breakfast/entries', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (created) => {
      qc.setQueryData<BreakfastTodayDto>(BREAKFAST_TODAY_QUERY_KEY, (data) =>
        data && data.serviceDate === created.serviceDate
          ? { ...data, entries: [...data.entries.filter((e) => e.id !== created.id), created] }
          : data,
      );
      void qc.invalidateQueries({ queryKey: ['breakfast'] });
    },
    onError: (err, vars) =>
      setError(
        apiErrorStatus(err) === 404
          ? t('error.roomNotFound', { room: vars.roomNumber })
          : t('error.generic'),
      ),
  });

  const arrive = useCallback(
    (entry: BreakfastDayEntryDto) => {
      if (!canWrite || entry.servedAt) return;
      serveMut.mutate({ entry, served: true });
      setUndo({
        key: Date.now(),
        entryId: entry.id,
        roomNumber: entry.room.roomNumber,
        persons: entry.persons,
      });
      changeInput('');
      setSheetOpen(false);
    },
    [canWrite, serveMut, changeInput],
  );

  const resetArrival = useCallback(
    (entry: BreakfastDayEntryDto) => {
      if (!canWrite || !entry.servedAt) return;
      serveMut.mutate({ entry, served: false });
    },
    [canWrite, serveMut],
  );

  const undoArrival = useCallback(() => {
    if (!undo) return;
    const entry = entries.find((e) => e.id === undo.entryId);
    setUndo(null);
    if (entry?.servedAt) serveMut.mutate({ entry, served: false });
  }, [undo, entries, serveMut]);

  const clearUndo = useCallback(() => setUndo(null), []);

  const book = useCallback(() => {
    if (!canWrite || !input || bookMut.isPending) return;
    const persons = Math.min(BREAKFAST_MAX_PERSONS, Math.max(BREAKFAST_MIN_PERSONS, bookPersons));
    bookMut.mutate({ roomNumber: input, persons });
  }, [canWrite, input, bookMut, bookPersons]);

  const openRoom = useCallback(
    (roomNumber: string) => {
      changeInput(roomNumber);
      if (!isWide) setSheetOpen(true);
    },
    [changeInput, isWide],
  );

  // ---- hardware keyboard (USB / Bluetooth numpads on the kitchen tablet) --------------------

  const keyHandler = useRef<(e: KeyboardEvent) => void>();
  keyHandler.current = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
    ) {
      return;
    }
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      if (input.length < BREAKFAST_ROOM_MAX_DIGITS) changeInput(input + e.key);
      if (!isWide) setSheetOpen(true);
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      changeInput(input.slice(0, -1));
    } else if (e.key === 'Escape') {
      if (sheetOpen) setSheetOpen(false);
      changeInput('');
    } else if (e.key === 'Enter' && !target?.closest('button, a')) {
      if (match && !match.servedAt) {
        e.preventDefault();
        arrive(match);
      }
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandler.current?.(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- rendering --------------------------------------------------------------------------

  const counts: Record<BreakfastFilter, number> = {
    open: totals.openRooms,
    arrived: totals.arrivedRooms,
    all: totals.totalRooms,
  };

  const emptyText =
    entries.length === 0
      ? t('board.emptyAll')
      : filter === 'open'
        ? t('board.emptyOpen')
        : filter === 'arrived'
          ? t('board.emptyArrived')
          : t('board.emptyAll');

  const card = (
    <BreakfastCheckInCard
      input={input}
      match={match}
      suggestions={suggestions}
      wishes={match ? wishesByRoom.get(match.room.id) : undefined}
      genericWish={genericWish}
      canWrite={canWrite}
      bookPersons={bookPersons}
      onBookPersonsChange={setBookPersons}
      onBook={book}
      booking={bookMut.isPending}
      onPick={changeInput}
      onArrive={arrive}
      onReset={resetArrival}
      error={error}
    />
  );

  const kiosk = (
    <BreakfastKioskControls
      wakeSupported={wake.supported}
      wakeEnabled={wake.enabled}
      onToggleWake={wake.toggle}
      large={largeText}
      onToggleLarge={toggleLargeText}
      compact={!isXl}
    />
  );

  const staleNote =
    todayQ.isError && todayQ.data ? (
      <p
        role="status"
        className="shrink-0 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-sm font-medium text-amber-200"
      >
        {t('board.stale', {
          time: format.dateTime(new Date(todayQ.dataUpdatedAt), { hour: '2-digit', minute: '2-digit' }),
        })}
      </p>
    ) : null;

  const shell =
    'flex min-h-0 flex-1 flex-col gap-3 px-4 pb-1 pt-3 md:px-5';

  if (todayQ.isError && !todayQ.data) {
    return (
      <div className={shell}>
        <div className="m-auto flex max-w-sm flex-col items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] px-6 py-8 light:bg-white text-center">
          <p className="text-base font-semibold text-white">{t('board.loadFailed')}</p>
          <button
            type="button"
            onClick={() => void todayQ.refetch()}
            className="min-h-[48px] rounded-xl bg-action px-6 text-[15px] font-bold text-white"
          >
            {tCommon('retry')}
          </button>
        </div>
      </div>
    );
  }

  const loading = todayQ.isPending;

  if (isWide) {
    return (
      <div className={shell}>
        {staleNote}
        <BreakfastServiceBar
          totals={totals}
          buckets={buckets}
          showAllergies={canReadWishes}
          tomorrowGuests={tomorrowGuests}
        />
        <div className="flex min-h-0 flex-1 gap-3 lg:gap-5">
          <section
            aria-label={t('board.roomList')}
            className="relative flex min-w-0 flex-1 flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <BreakfastFilterTabs value={filter} counts={counts} onChange={setFilter} />
              <div className="flex items-center gap-3">
                <BreakfastClock serviceDate={serviceDate} />
                <span aria-hidden className="h-8 w-px bg-sidebar-border" />
                {kiosk}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pr-1 [mask-image:linear-gradient(#000_calc(100%-32px),transparent)]">
              <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 pb-20">
                {loading ? (
                  <BreakfastTileSkeleton rows={false} />
                ) : (
                  visible.map((entry) => (
                    <BreakfastRoomTile
                      key={entry.id}
                      entry={entry}
                      wishes={wishesByRoom.get(entry.room.id)}
                      genericWish={genericWish}
                      large={largeText}
                      selected={match?.id === entry.id}
                      onSelect={() => changeInput(entry.room.roomNumber)}
                    />
                  ))
                )}
              </div>
              {loading && <span className="sr-only">{tCommon('loading')}</span>}
              {!loading && visible.length === 0 && (
                <p className="-mt-14 text-center text-base text-sidebar-muted">{emptyText}</p>
              )}
            </div>
            {undo && (
              <BreakfastUndoBar
                undo={undo}
                onUndo={undoArrival}
                onExpire={clearUndo}
                className="absolute bottom-2 left-1/2 max-w-[calc(100%-1rem)] -translate-x-1/2"
              />
            )}
          </section>
          <aside
            aria-label={t('checkIn.panelLabel')}
            className="flex w-[320px] shrink-0 flex-col gap-2.5 lg:w-[380px]"
          >
            <BreakfastRoomDisplay input={input} match={match} />
            {card}
            <BreakfastNumpad value={input} onChange={changeInput} />
          </aside>
        </div>
      </div>
    );
  }

  // Phone
  return (
    <div className={shell}>
      {staleNote}
      <BreakfastServiceBar
        totals={totals}
        buckets={buckets}
        showAllergies={canReadWishes}
        tomorrowGuests={tomorrowGuests}
      />
      <div className="flex items-center gap-2">
        <BreakfastFilterTabs
          value={filter}
          counts={counts}
          onChange={setFilter}
          className="min-w-0 flex-1 [&>button]:px-2"
        />
      </div>
      <ul aria-label={t('board.roomList')} className="-mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-1 pb-2">
        {loading && <BreakfastTileSkeleton rows />}
        {!loading &&
          visible.map((entry) => (
            <BreakfastRoomRow
              key={entry.id}
              entry={entry}
              wishes={wishesByRoom.get(entry.room.id)}
              genericWish={genericWish}
              large={largeText}
              canWrite={canWrite}
              onOpen={() => openRoom(entry.room.roomNumber)}
              onQuickArrive={() => arrive(entry)}
            />
          ))}
        {!loading && visible.length === 0 && (
          <li className="py-8 text-center text-base text-sidebar-muted">{emptyText}</li>
        )}
      </ul>
      <div className="relative flex shrink-0 items-center gap-2">
        {undo && (
          <BreakfastUndoBar
            undo={undo}
            onUndo={undoArrival}
            onExpire={clearUndo}
            className="absolute inset-x-0 bottom-[calc(100%+0.5rem)]"
          />
        )}
        <button
          type="button"
          onClick={() => {
            changeInput('');
            setSheetOpen(true);
          }}
          className="flex min-h-[56px] flex-1 items-center justify-center gap-2.5 rounded-2xl bg-action px-3 text-[17px] font-bold leading-tight text-white shadow-[0_6px_18px_rgba(59,111,160,0.35)] transition duration-tap active:scale-[0.98]"
        >
          <IconKeypad className="h-[22px] w-[22px] shrink-0" />
          {t('checkIn.openPad')}
        </button>
        {kiosk}
      </div>

      {sheetOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60">
          <button
            type="button"
            aria-label={tCommon('close')}
            className="min-h-[3rem] flex-1 cursor-default"
            onClick={() => setSheetOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('checkIn.panelLabel')}
            className="flex max-h-[92dvh] flex-col gap-2.5 rounded-t-[22px] border-t border-sidebar-border bg-sidebar px-4 pb-[calc(1rem+var(--safe-bottom))] pt-2.5"
          >
            <div className="flex items-center justify-between">
              <span aria-hidden className="mx-auto h-1 w-10 rounded-full bg-white/20" />
            </div>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <BreakfastRoomDisplay input={input} match={match} />
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label={tCommon('close')}
                className="flex h-16 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/10 text-slate-300"
              >
                <IconX className="h-6 w-6" />
              </button>
            </div>
            <div className={clsx('flex min-h-[10rem] flex-col')}>{card}</div>
            <BreakfastNumpad value={input} onChange={changeInput} />
          </div>
        </div>
      )}
    </div>
  );
}
