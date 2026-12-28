'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useLocale, useTranslations } from 'next-intl';
import {
  ROOM_HOLD_FLOORS,
  floorFromRoomNumber,
  lastDepartureBeforeHold,
  roomNumbersOnFloor,
  roomsFreeAgainOn,
  roomsOfHold,
  type RoomHoldConflictDto,
  type RoomHoldDto,
  type RoomHoldInput,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { formatHoldDay, holdRoomsLabel, todayInBern } from '@/lib/room-holds';
import { APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { Button } from '@/components/ui/Button';
import { DateInput } from '@/components/ui/DateInput';

type Draft = {
  fromDate: string;
  toDate: string;
  floors: number[];
  roomNumbers: string[];
  allowDepartureOnFirstDay: boolean;
  note: string;
};

const QUIET_BUTTON =
  'rounded-btn border border-sidebar-border px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-sidebar-hover hover:text-white disabled:opacity-50';

function emptyDraft(): Draft {
  const today = todayInBern();
  return { fromDate: today, toDate: today, floors: [], roomNumbers: [], allowDepartureOnFirstDay: false, note: '' };
}

export function RoomHoldsBoard() {
  const t = useTranslations('roomHolds');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const day = (iso: string) => formatHoldDay(iso, locale);

  const holdsQ = useQuery({
    queryKey: ['room-holds'],
    queryFn: () => api<{ holds: RoomHoldDto[] }>('/room-holds'),
    refetchInterval: 60_000,
  });

  const rooms = useMemo(() => roomsOfHold(draft), [draft]);
  const validPeriod = Boolean(draft.fromDate && draft.toDate && draft.toDate >= draft.fromDate);
  const ready = validPeriod && rooms.length > 0;

  const body = useMemo<RoomHoldInput>(() => ({ ...draft, note: draft.note.trim() || null }), [draft]);
  // The note does not change who is in the way.
  const question = JSON.stringify({ ...body, note: null });
  const asked = useDebounced(question, 250);
  const conflictsQ = useQuery({
    queryKey: ['room-holds', 'conflicts', asked],
    queryFn: () =>
      api<{ conflicts: RoomHoldConflictDto[] }>('/room-holds/conflicts', { method: 'POST', body: asked }),
    enabled: ready && asked === question,
    placeholderData: keepPreviousData,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['room-holds'] });
    void qc.invalidateQueries({ queryKey: ['room-suggestions'] });
  };
  const reset = () => {
    setDraft(emptyDraft());
    setEditingId(null);
  };

  const saveMut = useMutation({
    mutationFn: () =>
      api<RoomHoldDto>(editingId ? `/room-holds/${editingId}` : '/room-holds', {
        method: editingId ? 'PATCH' : 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      reset();
      refresh();
    },
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => api(`/room-holds/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => {
      setRemovingId(null);
      if (editingId === id) reset();
      refresh();
    },
  });

  function toggleFloor(floor: number) {
    setDraft((prev) => {
      const chosen = prev.floors.includes(floor);
      return {
        ...prev,
        floors: chosen ? prev.floors.filter((item) => item !== floor) : [...prev.floors, floor],
        roomNumbers: prev.roomNumbers.filter((room) => floorFromRoomNumber(room) !== floor),
      };
    });
  }

  function toggleRoom(room: string, floor: number) {
    setDraft((prev) => {
      if (prev.floors.includes(floor)) {
        // Taking one room out of a whole floor leaves the others selected.
        const others = roomNumbersOnFloor(floor).filter((item) => item !== room);
        return {
          ...prev,
          floors: prev.floors.filter((item) => item !== floor),
          roomNumbers: [...prev.roomNumbers, ...others],
        };
      }
      const next = prev.roomNumbers.includes(room)
        ? prev.roomNumbers.filter((item) => item !== room)
        : [...prev.roomNumbers, room];
      const onFloor = roomNumbersOnFloor(floor);
      if (!onFloor.every((item) => next.includes(item))) return { ...prev, roomNumbers: next };
      return {
        ...prev,
        floors: [...prev.floors, floor],
        roomNumbers: next.filter((item) => floorFromRoomNumber(item) !== floor),
      };
    });
  }

  function startEditing(hold: RoomHoldDto) {
    saveMut.reset();
    setEditingId(hold.id);
    setRemovingId(null);
    setDraft({
      fromDate: hold.fromDate,
      toDate: hold.toDate,
      floors: hold.floors,
      roomNumbers: hold.roomNumbers,
      allowDepartureOnFirstDay: hold.allowDepartureOnFirstDay,
      note: hold.note ?? '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.getElementById('room-hold-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (ready && !saveMut.isPending) saveMut.mutate();
  }

  const holds = holdsQ.data?.holds ?? [];
  const conflicts = conflictsQ.data?.conflicts ?? [];
  const today = todayInBern();

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <form
        id="room-hold-form"
        onSubmit={onSubmit}
        className={clsx(APP_DARK_CARD, 'min-w-0 space-y-6 p-5')}
        aria-label={editingId ? t('editTitle') : t('newTitle')}
      >
        <h2 className="text-base font-semibold text-white">{editingId ? t('editTitle') : t('newTitle')}</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium text-white">{t('from')}</span>
            <DateInput
              value={draft.fromDate}
              onChange={(e) => {
                const fromDate = e.target.value;
                setDraft((prev) => ({
                  ...prev,
                  fromDate,
                  toDate: fromDate && prev.toDate < fromDate ? fromDate : prev.toDate,
                }));
              }}
              required
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium text-white">{t('to')}</span>
            <DateInput
              value={draft.toDate}
              min={draft.fromDate > today ? draft.fromDate : today}
              onChange={(e) => {
                const toDate = e.target.value;
                setDraft((prev) => ({ ...prev, toDate }));
              }}
              required
            />
          </label>
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-white">{t('rooms')}</legend>
          <p className="mt-1 text-xs text-sidebar-muted">{t('roomsHint')}</p>
          <div className="mt-3 divide-y divide-sidebar-border/40">
            {ROOM_HOLD_FLOORS.map((floor) => {
              const wholeFloor = draft.floors.includes(floor);
              const label = t('floor', { floor: floor < 0 ? `−${Math.abs(floor)}` : floor });
              return (
                <div key={floor} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-start sm:gap-4">
                  <button
                    type="button"
                    aria-pressed={wholeFloor}
                    onClick={() => toggleFloor(floor)}
                    className={clsx(
                      'w-28 shrink-0 rounded-btn border px-3 py-1.5 text-left text-sm font-medium transition',
                      wholeFloor
                        ? 'border-action bg-action text-white'
                        : 'border-sidebar-border text-slate-200 hover:bg-sidebar-hover',
                    )}
                  >
                    {label}
                  </button>
                  <div className="flex flex-wrap gap-1.5">
                    {roomNumbersOnFloor(floor).map((room) => {
                      const chosen = wholeFloor || draft.roomNumbers.includes(room);
                      return (
                        <button
                          key={room}
                          type="button"
                          aria-pressed={chosen}
                          onClick={() => toggleRoom(room, floor)}
                          className={clsx(
                            'min-w-[44px] rounded-md border px-1.5 py-1.5 text-center text-xs tabular-nums transition',
                            chosen
                              ? 'border-action/60 bg-action/25 font-semibold text-white'
                              : 'border-sidebar-border/50 text-sidebar-muted hover:border-sidebar-border hover:text-white',
                          )}
                        >
                          {room}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </fieldset>

        <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-200">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-action"
            checked={draft.allowDepartureOnFirstDay}
            onChange={(e) => {
              const allowDepartureOnFirstDay = e.target.checked;
              setDraft((prev) => ({ ...prev, allowDepartureOnFirstDay }));
            }}
          />
          {t('firstDay')}
        </label>

        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-white">{t('note')}</span>
          <input
            className={clsx(APP_DARK_INPUT, 'w-full py-2.5')}
            maxLength={200}
            placeholder={t('notePlaceholder')}
            value={draft.note}
            onChange={(e) => {
              const note = e.target.value;
              setDraft((prev) => ({ ...prev, note }));
            }}
          />
        </label>

        <div className="space-y-1.5 border-t border-sidebar-border/40 pt-4 text-sm text-slate-300" aria-live="polite">
          <p className="font-medium text-white">
            {rooms.length ? t('selected', { count: rooms.length }) : t('none')}
          </p>
          {!validPeriod && draft.fromDate && draft.toDate ? (
            <p className="text-rose-300">{t('invalidPeriod')}</p>
          ) : null}
          {ready ? (
            <>
              <p>{t('lastDeparture', { date: day(lastDepartureBeforeHold(draft)) })}</p>
              <p>{t('freeAgain', { date: day(roomsFreeAgainOn(draft)) })}</p>
            </>
          ) : null}
          <p className="text-xs text-sidebar-muted">{t('scope')}</p>
        </div>

        {ready && conflictsQ.data ? (
          conflicts.length ? (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4">
              <p className="text-sm font-medium text-amber-100">{t('conflicts', { count: conflicts.length })}</p>
              <p className="mt-0.5 text-xs text-amber-200/80">{t('conflictsHint')}</p>
              <ul className="mt-3 divide-y divide-amber-400/15 text-sm">
                {conflicts.map((row) => (
                  <li key={row.reservationId} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5">
                    <span className="w-10 font-semibold tabular-nums text-white">{row.roomNumber}</span>
                    <a
                      href={`/r/reservations/${row.reservationId}`}
                      className="min-w-0 flex-1 truncate text-slate-100 underline-offset-2 hover:underline"
                    >
                      {row.guestName ?? row.reservationId}
                    </a>
                    <span className="text-xs text-amber-200/80">
                      {row.inHouse ? t('inHouse') : t('arrives', { date: day(row.arrivalDate) })}
                      {' · '}
                      {t('departs', { date: day(row.departureDate) })}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-emerald-200">{t('conflictsNone')}</p>
          )
        ) : null}

        {saveMut.isError ? <p className="text-sm text-rose-300">{t('error')}</p> : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="action" disabled={!ready || saveMut.isPending}>
            {saveMut.isPending ? t('saving') : editingId ? t('saveChanges') : t('save')}
          </Button>
          {editingId ? (
            <Button type="button" variant="ghostOnDark" onClick={reset}>
              {t('cancel')}
            </Button>
          ) : null}
        </div>
      </form>

      <section className={clsx(APP_DARK_CARD, 'h-fit min-w-0 p-5')}>
        <h2 className="text-base font-semibold text-white">{t('list')}</h2>
        {holdsQ.isLoading ? (
          <p className="mt-4 text-sm text-sidebar-muted">{tCommon('loading')}</p>
        ) : holdsQ.isError ? (
          <p className="mt-4 text-sm text-rose-300">{tCommon('error')}</p>
        ) : !holds.length ? (
          <p className="mt-4 text-sm text-sidebar-muted">{t('empty')}</p>
        ) : (
          <ul className="mt-2 divide-y divide-sidebar-border/40">
            {holds.map((hold) => {
              const running = hold.fromDate <= today;
              return (
                <li key={hold.id} className={clsx('space-y-1.5 py-4', editingId === hold.id && 'opacity-60')}>
                  <p
                    className={clsx(
                      'flex items-center gap-2 text-xs',
                      running ? 'text-emerald-200' : 'text-sidebar-muted',
                    )}
                  >
                    <span className={clsx('h-1.5 w-1.5 rounded-full', running ? 'bg-emerald-400' : 'bg-slate-500')} />
                    {running ? t('running') : t('upcoming')}
                  </p>
                  <p className="text-sm font-semibold text-white">
                    {holdRoomsLabel(hold, (floor) => t('floor', { floor }))}
                  </p>
                  <p className="text-sm text-slate-300">
                    {hold.fromDate === hold.toDate
                      ? day(hold.fromDate)
                      : t('period', { from: day(hold.fromDate), to: day(hold.toDate) })}
                  </p>
                  {hold.note ? <p className="text-sm text-slate-300">{hold.note}</p> : null}
                  {hold.allowDepartureOnFirstDay ? (
                    <p className="text-xs text-sidebar-muted">{t('firstDayAllowed')}</p>
                  ) : null}
                  {hold.createdBy ? (
                    <p className="text-xs text-sidebar-muted">{t('by', { name: hold.createdBy.name })}</p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2 pt-1.5">
                    {removingId === hold.id ? (
                      <>
                        <span className="text-xs text-slate-200">{t('removeConfirm')}</span>
                        <button
                          type="button"
                          className={clsx(QUIET_BUTTON, 'border-rose-400/40 text-rose-200')}
                          disabled={removeMut.isPending}
                          onClick={() => removeMut.mutate(hold.id)}
                        >
                          {t('removeYes')}
                        </button>
                        <button type="button" className={QUIET_BUTTON} onClick={() => setRemovingId(null)}>
                          {t('removeNo')}
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" className={QUIET_BUTTON} onClick={() => startEditing(hold)}>
                          {t('edit')}
                        </button>
                        <button type="button" className={QUIET_BUTTON} onClick={() => setRemovingId(hold.id)}>
                          {t('remove')}
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {removeMut.isError ? <p className="mt-2 text-sm text-rose-300">{t('error')}</p> : null}
      </section>
    </div>
  );
}

function useDebounced<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}
