'use client';

import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import type {
  AutoAssignPreviewResponse,
  AutoAssignRunOptions,
  CrewDayRule,
  DailyCleaningPlanResponse,
  DailyCleaningTaskDto,
} from '@housekeeping/shared';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { CaretRight, DuoBoard, IconX } from '@/components/nav/duotone-icons';
import { useFloorLabel } from '@/lib/hooks/useFloorLabel';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import {
  AskDialog,
  PersonPhoto,
  RoomPopover,
  StayChip,
  compareCrew,
  countKinds,
  groupByFloor,
  isOpenRoom,
  isSupervisor,
  roomFloor,
  stayKind,
  useCrewTexts,
  type CrewMember,
  type StayKind,
} from '@/components/supervisor/room-assignment-parts';

/** `manual`: the supervisor hands out the departures; `auto`: the app suggests who cleans what. */
export type RoomAssignmentMode = 'manual' | 'auto';

export type RoomAssignmentCrewOptions = {
  mode: RoomAssignmentMode;
  date?: string;
  workingTodayUserIds: string[];
  restantAssigneeUserIds: string[];
  lateShiftUserIds: string[];
  publicAssigneeUserIds: string[];
  inspectorUserIds: string[];
  /** What the supervisor set for single people, for this day only. */
  dayRules: CrewDayRule[];
};

/** One colour per person; white text is readable on all of them. */
const PERSON_COLORS = [
  '#2f6fb3',
  '#ad5220',
  '#7455b8',
  '#43793a',
  '#0f7a72',
  '#5b6b80',
  '#86690f',
  '#b03c68',
  '#80543f',
  '#9c3f3f',
  '#4f5fb8',
];

const WAIT_SECONDS = 5;

/** Splits the rooms evenly between the people. */
function seedEvenSplit(roomIds: string[], userIds: string[]): Record<string, string> {
  if (userIds.length === 0) return {};
  const ids = [...userIds].sort((a, b) => a.localeCompare(b));
  return Object.fromEntries(roomIds.map((roomId, i) => [roomId, ids[i % ids.length]!]));
}

function kindOf(task: DailyCleaningTaskDto): StayKind {
  return stayKind({
    isRestant: task.workType === 'RESTANT',
    isExtensiveRestant: task.isExtensiveRestant,
    isDepartureToday: task.isDepartureToday,
    checkedOut: task.guestCheckedOut,
  });
}

type Question = 'incomplete' | 'suggest' | 'clear' | 'discard' | 'exit';

export function RoomAssignmentPaintView({
  open,
  onClose,
  onExit,
  onSaved,
  crew,
}: {
  open: boolean;
  /** Back to the question who works today. */
  onClose: () => void;
  /** Out of the room assignment altogether. */
  onExit: () => void;
  onSaved?: () => void;
  crew: RoomAssignmentCrewOptions;
}) {
  const t = useTranslations('supervisor.autoAssignModal');
  const tCommon = useTranslations('common');
  const texts = useCrewTexts();
  const floorLabel = useFloorLabel();
  const qc = useQueryClient();
  const date = crew.date?.trim() || undefined;

  const planQ = useQuery({
    queryKey: ['assignments', 'daily-plan', 'paint', date ?? 'today'],
    queryFn: () =>
      api<DailyCleaningPlanResponse>(
        `/assignments/daily-plan${date ? `?date=${encodeURIComponent(date)}` : ''}`,
      ),
    enabled: open,
  });

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [roomAssign, setRoomAssign] = useState<Record<string, string>>({});
  const [seeded, setSeeded] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  const [waitSeconds, setWaitSeconds] = useState(WAIT_SECONDS);
  const [changed, setChanged] = useState(false);
  const [suggested, setSuggested] = useState(false);
  const [dropUserId, setDropUserId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ task: DailyCleaningTaskDto; anchor: DOMRect } | null>(null);
  const draggedRoomId = useRef<string | null>(null);

  const { departures, restants } = useMemo(() => {
    const rooms = (planQ.data?.tasks ?? []).filter(isOpenRoom);
    return {
      departures: rooms.filter((task) => task.workType === 'DIRTY'),
      restants: rooms.filter((task) => task.workType === 'RESTANT'),
    };
  }, [planQ.data]);
  const allRooms = useMemo(() => [...departures, ...restants], [departures, restants]);

  /** Colours go by the order here, so a person keeps theirs while the rooms move. */
  const people = useMemo(() => {
    const byId = new Map(planQ.data?.allCleaners.map((c) => [c.id, c]) ?? []);
    const deltas = new Map(crew.dayRules.map((r) => [r.userId, r.roomDelta ?? 0]));
    const ids = new Set([
      ...[...crew.workingTodayUserIds].sort((a, b) => a.localeCompare(b)),
      ...Object.values(roomAssign),
    ]);
    return [...ids].map((id, i) => {
      const person = byId.get(id);
      return {
        id,
        name: person?.name ?? '…',
        isSupervisor: person ? isSupervisor(person) : false,
        isLate: crew.lateShiftUserIds.includes(id),
        isPublic: crew.publicAssigneeUserIds.includes(id),
        isInspector: crew.inspectorUserIds.includes(id),
        roomDelta: deltas.get(id) ?? 0,
        color: PERSON_COLORS[i % PERSON_COLORS.length]!,
      } satisfies CrewMember & { color: string };
    });
  }, [planQ.data, crew, roomAssign]);
  const personById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const team = useMemo(() => [...people].sort(compareCrew), [people]);
  const kindsByUser = useMemo(() => {
    const map = new Map<string, StayKind[]>();
    for (const task of allRooms) {
      const userId = roomAssign[task.roomId!];
      if (userId) map.set(userId, [...(map.get(userId) ?? []), kindOf(task)]);
    }
    return map;
  }, [allRooms, roomAssign]);

  const options: AutoAssignRunOptions = {
    date,
    workingTodayUserIds: crew.workingTodayUserIds,
    restantAssigneeUserIds: crew.restantAssigneeUserIds,
    lateShiftUserIds: crew.lateShiftUserIds,
    publicAssigneeUserIds: crew.publicAssigneeUserIds,
    dayRules: crew.dayRules,
  };
  const suggestion = useMutation({
    mutationFn: () =>
      api<AutoAssignPreviewResponse>('/assignments/daily-plan/preview', {
        method: 'POST',
        body: JSON.stringify(options),
      }),
    onSuccess: (res) => {
      setRoomAssign(Object.fromEntries(res.roomAssignments.map((a) => [a.roomId, a.userId])));
      setSuggested(true);
      setChanged(false);
      setSelectedUserId(null);
      // The suggestion follows the checkouts of this moment, so the rooms have to show them too.
      void qc.invalidateQueries({ queryKey: ['assignments', 'daily-plan', 'paint'] });
    },
  });
  const requestSuggestion = suggestion.mutate;

  /** Who starts when rooms are handed out by hand. */
  const firstToPaint = useMemo(() => {
    const cleans = team.filter((p) => !p.isPublic && !crew.restantAssigneeUserIds.includes(p.id));
    return (cleans[0] ?? team[0])?.id ?? null;
  }, [team, crew.restantAssigneeUserIds]);

  useEffect(() => {
    if (!open || !planQ.data || planQ.isFetching || seeded) return;
    setSeeded(true);
    if (crew.mode === 'auto') {
      requestSuggestion();
      return;
    }
    // A saved day opens as it was saved, without people who are no longer in today's crew.
    // A new day starts empty, only the restants are already with the people chosen for them.
    const crewIds = new Set(crew.workingTodayUserIds);
    const saved = Object.fromEntries(
      allRooms.flatMap((task) =>
        task.assigneeUserId && crewIds.has(task.assigneeUserId)
          ? [[task.roomId!, task.assigneeUserId]]
          : [],
      ),
    );
    const isSaved = planQ.data.status === 'SAVED' && Object.keys(saved).length > 0;
    setRoomAssign(
      isSaved
        ? saved
        : seedEvenSplit(
            groupByFloor(restants).flatMap(([, rooms]) => rooms.map((task) => task.roomId!)),
            crew.restantAssigneeUserIds,
          ),
    );
    setSelectedUserId(firstToPaint);
  }, [
    open,
    planQ.data,
    planQ.isFetching,
    seeded,
    allRooms,
    restants,
    requestSuggestion,
    crew,
    firstToPaint,
  ]);

  // Saving with open rooms: the button waits a moment, so nobody clicks it by habit.
  useEffect(() => {
    if (question !== 'incomplete') return;
    setWaitSeconds(WAIT_SECONDS);
    const id = window.setInterval(() => setWaitSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [question]);

  const openCount = allRooms.filter((task) => !roomAssign[task.roomId!]).length;
  const givenCount = allRooms.length - openCount;

  const save = useMutation({
    mutationFn: async () => {
      await api<DailyCleaningPlanResponse>('/assignments/daily-plan/run', {
        method: 'POST',
        body: JSON.stringify({
          ...options,
          inspectorUserIds: crew.inspectorUserIds,
          dirtyRoomAssignments: Object.entries(roomAssign).map(([roomId, userId]) => ({
            roomId,
            userId,
          })),
        } satisfies AutoAssignRunOptions),
      });
      return api<DailyCleaningPlanResponse>(
        `/assignments/daily-plan/save${date ? `?date=${encodeURIComponent(date)}` : ''}`,
        { method: 'POST' },
      );
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['assignments'] });
      await qc.invalidateQueries({ queryKey: ['rooms'] });
      onSaved?.();
    },
  });

  function give(roomId: string, userId: string | null) {
    setChanged(true);
    setRoomAssign((prev) => {
      const next = { ...prev };
      if (userId) next[roomId] = userId;
      else delete next[roomId];
      return next;
    });
  }

  function tapRoom(task: DailyCleaningTaskDto, anchor: DOMRect) {
    if (!selectedUserId) setMenu({ task, anchor });
    else give(task.roomId!, roomAssign[task.roomId!] === selectedUserId ? null : selectedUserId);
  }

  function allowDrop(e: DragEvent, userId: string) {
    if (!draggedRoomId.current) return;
    e.preventDefault();
    setDropUserId(userId);
  }

  function clearAll() {
    setChanged(true);
    setSuggested(false);
    setRoomAssign({});
    setSelectedUserId((id) => id ?? firstToPaint);
  }

  const leave = (how: 'discard' | 'exit') => {
    if (changed) setQuestion(how);
    else if (how === 'exit') onExit();
    else onClose();
  };

  const rootRef = useRef<HTMLDivElement>(null);
  useOverlayKeyboard({
    open,
    containerRef: rootRef,
    initialFocus: false,
    // Escape takes one step back at a time.
    onClose: () => {
      if (question) setQuestion(null);
      else if (menu) setMenu(null);
      else if (selectedUserId) setSelectedUserId(null);
      else leave('discard');
    },
  });

  if (!open) return null;

  const isSuggestion = crew.mode === 'auto' || suggested;
  const busy = !seeded || suggestion.isPending;
  const stillIn = departures.filter((task) => kindOf(task) === 'guest').length;
  const extensive = restants.filter((task) => task.isExtensiveRestant).length;
  const selected = selectedUserId ? personById.get(selectedUserId) : undefined;
  const suggestLabel = t(isSuggestion ? 'suggestAgain' : 'assignAuto');
  const summary =
    openCount > 0
      ? t('openRooms', { open: openCount, total: allRooms.length })
      : t('allGiven', { total: allRooms.length });

  const questions: Record<
    Question,
    { title: string; text: string; confirm: string; disabled?: boolean; run: () => void }
  > = {
    incomplete: {
      title: t('incompleteTitle', { count: openCount }),
      text: t('incompleteText'),
      confirm: waitSeconds > 0 ? `${t('saveAnyway')} (${waitSeconds})` : t('saveAnyway'),
      disabled: waitSeconds > 0,
      run: () => save.mutate(),
    },
    suggest: {
      title: t('suggestTitle'),
      text: t('changesLost'),
      confirm: suggestLabel,
      run: () => requestSuggestion(),
    },
    clear: {
      title: t('clearTitle'),
      text: t('clearText'),
      confirm: t('clearConfirm'),
      run: clearAll,
    },
    discard: {
      title: t('discardTitle'),
      text: t('changesLost'),
      confirm: t('discardConfirm'),
      run: onClose,
    },
    exit: {
      title: t('discardTitle'),
      text: t('changesLost'),
      confirm: t('discardConfirm'),
      run: onExit,
    },
  };
  const asked = question ? questions[question] : null;

  function tile(task: DailyCleaningTaskDto) {
    const owner = personById.get(roomAssign[task.roomId!] ?? '');
    const kind = kindOf(task);
    const state = texts.stay(kind, task.isDepartureToday);
    const ownerName = owner?.name ?? t('open');
    return (
      <button
        key={task.id}
        type="button"
        draggable
        className={clsx(
          'ra-paint-tile',
          selected && owner && owner.id !== selected.id && 'is-faded',
        )}
        style={owner ? { background: owner.color } : undefined}
        title={state}
        aria-label={`${t('roomTitle', { room: task.roomNumber ?? '' })}, ${state}, ${ownerName}`}
        onClick={(e) => tapRoom(task, e.currentTarget.getBoundingClientRect())}
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', task.roomNumber ?? '');
          e.dataTransfer.effectAllowed = 'move';
          draggedRoomId.current = task.roomId;
        }}
        onDragEnd={() => {
          draggedRoomId.current = null;
          setDropUserId(null);
        }}
      >
        {task.roomNumber ?? '–'}
        <StayChip kind={kind} />
        <small>{ownerName}</small>
      </button>
    );
  }

  function section(title: string, detail: string, rooms: DailyCleaningTaskDto[], empty: string) {
    return (
      <section className="ra-card ra-section">
        <h2>
          {title}
          {rooms.length > 0 && <span>{detail}</span>}
        </h2>
        {rooms.length === 0 ? (
          <p className="ra-sub">{empty}</p>
        ) : (
          <div className="ra-floors">
            {groupByFloor(rooms).map(([floor, list]) => (
              <div key={floor} className="ra-floor">
                <span>{floorLabel(floor)}</span>
                <div className="ra-tiles">{list.map(tile)}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <div ref={rootRef} className="ra ra-paint" role="dialog" aria-modal="true" aria-label={t('title')}>
      <aside className="ra-team">
        <h2>{t('team')}</h2>
        <div className="ra-team-list ra-scroll" role="group" aria-label={t('team')}>
          {team.map((p) => {
            const kinds = kindsByUser.get(p.id) ?? [];
            const tags = texts.tags(p);
            return (
              <button
                key={p.id}
                type="button"
                className={clsx('ra-mate', dropUserId === p.id && 'is-over')}
                aria-pressed={selectedUserId === p.id}
                onClick={() => setSelectedUserId(selectedUserId === p.id ? null : p.id)}
                onDragEnter={(e) => allowDrop(e, p.id)}
                onDragOver={(e) => allowDrop(e, p.id)}
                onDragLeave={() => setDropUserId(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropUserId(null);
                  if (draggedRoomId.current) give(draggedRoomId.current, p.id);
                  draggedRoomId.current = null;
                }}
              >
                <PersonPhoto name={p.name} color={p.color} />
                <span>
                  <span className="ra-cut block">
                    <b>{p.name}</b> {tags && <small>{tags}</small>}
                  </span>
                  <small className="ra-cut is-note">{texts.rooms(countKinds(kinds))}</small>
                </span>
                <span className="ra-count">{kinds.length}</span>
              </button>
            );
          })}
        </div>
        <div className="ra-team-foot">
          <div className="fo-desk">
            <div>
              <span>
                <b>{departures.length - stillIn}</b>
                {t('statGone')}
              </span>
              <span>
                <b>{stillIn}</b>
                {t('statStillIn')}
              </span>
              <span>
                <b>{restants.length}</b>
                {t('restants')}
              </span>
            </div>
            <div className="fo-done" aria-hidden>
              <i style={{ width: `${(givenCount / Math.max(1, allRooms.length)) * 100}%` }} />
            </div>
            <p>{summary}</p>
          </div>
        </div>
      </aside>

      <main className="ra-main">
        <header className="ra-bar">
          <span className="fo-tile is-here ra-desktop">
            <DuoBoard className="h-6 w-6" />
          </span>
          <button
            type="button"
            className="fo-tile ra-phone"
            aria-label={tCommon('back')}
            onClick={() => leave('discard')}
          >
            <CaretRight className="h-4 w-4 rotate-180" />
          </button>
          <div>
            <h1 className="ra-cut">{t(isSuggestion ? 'suggestionTitle' : 'assignManual')}</h1>
            <p className="ra-sub">
              {selected ? (
                t('tapFor', { name: selected.name })
              ) : (
                <>
                  <span className="ra-desktop">{t('dragOrTap')}</span>
                  <span className="ra-phone">{t('tapAndChoose')}</span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            className="ra-x ra-phone"
            aria-label={tCommon('close')}
            onClick={() => leave('exit')}
          >
            <IconX className="h-[18px] w-[18px]" />
          </button>
        </header>
        <div className="ra-actions">
          <p className="ra-sub">{summary}</p>
          <button type="button" className="ra-btn ra-desktop" onClick={() => leave('discard')}>
            {tCommon('back')}
          </button>
          <button
            type="button"
            className="ra-btn"
            disabled={busy || save.isPending || givenCount === 0}
            onClick={() => setQuestion('clear')}
          >
            {t('clearAll')}
          </button>
          <button
            type="button"
            className="ra-btn"
            disabled={busy || save.isPending}
            onClick={() => (changed ? setQuestion('suggest') : requestSuggestion())}
          >
            {suggestLabel}
          </button>
          <button
            type="button"
            className="ra-btn is-main"
            disabled={busy || save.isPending || people.length === 0}
            onClick={() => (openCount > 0 ? setQuestion('incomplete') : save.mutate())}
          >
            {tCommon(save.isPending ? 'saving' : 'save')}
          </button>
        </div>
        <div className="ra-rooms ra-scroll">
          {save.isError && (
            <p className="ra-note" role="alert">
              {t('runError')}
            </p>
          )}
          {suggestion.isError && (
            <p className="ra-note" role="alert">
              {t('suggestError')}
            </p>
          )}
          {planQ.isError ? (
            <p className="ra-note" role="alert">
              {t('loadError')}
            </p>
          ) : busy ? (
            <p className="ra-sub" role="status">
              {suggestion.isPending ? t('suggesting') : tCommon('loading')}
            </p>
          ) : (
            <>
              {section(
                t('departures'),
                `${t('guestsGone', { count: departures.length - stillIn })}, ${t('guestsStillIn', { count: stillIn })}`,
                departures,
                t('noDepartures'),
              )}
              {section(
                t('restants'),
                t('restantsDetail', { normal: restants.length - extensive, extensive }),
                restants,
                t('noRestants'),
              )}
            </>
          )}
        </div>
      </main>

      {menu && (
        <RoomPopover
          anchor={menu.anchor}
          roomNumber={menu.task.roomNumber ?? ''}
          subtitle={[
            floorLabel(roomFloor(menu.task)),
            menu.task.workType === 'RESTANT'
              ? t('restant')
              : menu.task.isDepartureToday && t('departure'),
          ]
            .filter(Boolean)
            .join(' · ')}
          state={
            <>
              <StayChip kind={kindOf(menu.task)} />
              {texts.stay(kindOf(menu.task), menu.task.isDepartureToday)}
            </>
          }
          people={team.map((p) => ({
            id: p.id,
            name: p.name,
            color: p.color,
            rooms: kindsByUser.get(p.id)?.length ?? 0,
          }))}
          currentId={roomAssign[menu.task.roomId!] ?? null}
          noneLabel={t('noPerson')}
          noneDisabled={!roomAssign[menu.task.roomId!]}
          onAssign={(userId) => {
            give(menu.task.roomId!, userId);
            setMenu(null);
          }}
          onClose={() => setMenu(null)}
        />
      )}
      {asked && (
        <AskDialog
          title={asked.title}
          text={asked.text}
          confirm={asked.confirm}
          disabled={asked.disabled}
          onCancel={() => setQuestion(null)}
          onConfirm={() => {
            setQuestion(null);
            asked.run();
          }}
        />
      )}
    </div>
  );
}
