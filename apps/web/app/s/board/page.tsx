'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import {
  hotelTodayIso,
  intlLocale,
  type DailyCleaningPlanResponse,
  type DailyCleaningTaskDto,
  type RoomOccupancy,
} from '@housekeeping/shared';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { AutoAssignSetupModal } from '@/components/supervisor/AutoAssignModal';
import { RoomSlideOver } from '@/components/supervisor/RoomSlideOver';
import {
  PersonPhoto,
  RoomPopover,
  StayChip,
  compareCrew,
  countKinds,
  floorNumber,
  groupByFloor,
  isSupervisor,
  roomFloor,
  stayKind,
  useCrewTexts,
  type CrewMember,
  type StayKind,
} from '@/components/supervisor/room-assignment-parts';
import { AppPageChrome, AppPageBody } from '@/components/nav/AppPageChrome';
import { CaretRight, DuoCleaning } from '@/components/nav/duotone-icons';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/toast/ToastProvider';
import { useNavCounts } from '@/lib/hooks/useNavCounts';
import { useFloorLabel } from '@/lib/hooks/useFloorLabel';
import { useLocale } from '@/lib/locale-context';

type BoardRoom = {
  id: string;
  roomNumber: string;
  floor: number | null;
  derivedStatus: string;
  occupancy?: RoomOccupancy | null;
};

type AssignmentRow = {
  id: string;
  roomId: string;
  room: { id: string; roomNumber: string; floor: number | null };
  housekeeper: { id: string; name: string; titlePrefix: string };
};

/** How far a room is; null while nobody has started. */
type RoomState = 'cleaning' | 'cleaned' | 'done';

type BoardTile = BoardRoom & {
  kind: StayKind;
  state: RoomState | null;
  isDepartureToday: boolean;
  inspected: boolean;
  overdueDays: number;
  /** Who has it today. */
  userId: string | null;
  /** Left for tomorrow. */
  isDeferred: boolean;
};

type Person = { id: string; name: string };
type Filter = 'free' | 'guest' | 'restant' | RoomState;
type Drag = { tile: BoardTile; x: number; y: number; offsetX: number; offsetY: number };

const DRAG_THRESHOLD = 6;
/** From here on a person's card takes the whole width. */
const WIDE_CARD_ROOMS = 40;

const FILTERS: Record<Filter, (tile: BoardTile) => boolean> = {
  free: (tile) => tile.kind === 'free',
  guest: (tile) => tile.kind === 'guest',
  restant: (tile) => tile.kind === 'restant' || tile.kind === 'extensive',
  cleaning: (tile) => tile.state === 'cleaning',
  cleaned: (tile) => tile.state === 'cleaned',
  done: (tile) => tile.state === 'done',
};
const FILTER_KEYS = Object.keys(FILTERS) as Filter[];
const STATE_FILTERS: readonly Filter[] = ['cleaning', 'cleaned', 'done'];

function roomState(room: BoardRoom, task?: DailyCleaningTaskDto): RoomState | null {
  if (room.derivedStatus === 'INSPECTED') return 'done';
  if (room.derivedStatus === 'CLEAN') return 'cleaned';
  if (room.derivedStatus === 'IN_PROGRESS') return 'cleaning';
  // A stayover is finished in the task list, the room itself stays as it was.
  return task?.completedAt ? 'done' : null;
}

/** Public cleaning of a person, or a public area nobody has yet. */
function PublicTaskRow({
  task,
  assignees,
  busy,
  onReassign,
  onComplete,
}: {
  task: DailyCleaningTaskDto;
  assignees: Person[];
  busy: boolean;
  onReassign: (userId: string) => void;
  onComplete: () => void;
}) {
  const t = useTranslations('supervisorPages.board');
  return (
    <div className="ra-task">
      <span className="fo-tile">
        <DuoCleaning className="h-5 w-5" />
      </span>
      <span className="ra-cut">{task.publicAreaName ?? t('publicCleaning')}</span>
      {task.completedAt ? (
        <span className="ra-sub">{t('completed')}</span>
      ) : (
        <>
          <span className="ra-swap" title={t('reassign')}>
            <CaretRight />
            <select
              aria-label={t('reassign')}
              value={task.assigneeUserId ?? ''}
              disabled={busy}
              onChange={(e) => e.target.value && onReassign(e.target.value)}
            >
              <option value="">{t('reassign')}</option>
              {assignees.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </span>
          <button type="button" className="ra-btn" disabled={busy} onClick={onComplete}>
            {t('markDone')}
          </button>
        </>
      )}
    </div>
  );
}

export default function SupervisorBoardPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const t = useTranslations('supervisor');
  const tBoard = useTranslations('supervisorPages.board');
  const tPlan = useTranslations('supervisor.autoAssignModal');
  const tHouse = useTranslations('nav.house');
  const tNav = useTranslations('nav');
  const tFloors = useTranslations('floorPlan');
  const tCommon = useTranslations('common');
  const texts = useCrewTexts();
  const floorLabel = useFloorLabel();
  const { locale } = useLocale();
  // Whole-house numbers, shared with the sidebar (which is folded to icons on the board).
  const { data: navCounts } = useNavCounts(true);
  const houseRooms = navCounts?.rooms ?? null;
  const today = hotelTodayIso();
  const [floor, setFloor] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter | null>(null);
  const [panelRoomId, setPanelRoomId] = useState<string | null>(null);
  const [autoOpen, setAutoOpen] = useState(false);
  const [menu, setMenu] = useState<{ roomId: string; anchor: DOMRect } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const pressed = useRef<Drag | null>(null);
  /** The click that ends a drag does not open the room. */
  const dragged = useRef(false);

  const { data: rooms } = useQuery({
    queryKey: ['rooms', 'supervisor', ''],
    queryFn: () => api<BoardRoom[]>('/rooms'),
  });
  const { data: assignments } = useQuery({
    queryKey: ['assignments'],
    queryFn: () => api<AssignmentRow[]>('/assignments'),
  });
  const { data: plan } = useQuery({
    queryKey: ['assignments', 'daily-plan', today],
    queryFn: () =>
      api<DailyCleaningPlanResponse>(`/assignments/daily-plan?date=${encodeURIComponent(today)}`),
  });

  /** Every room on the board: given to someone, still open, or left for tomorrow. */
  const tiles = useMemo(() => {
    const taskByRoom = new Map(
      (plan?.tasks ?? []).flatMap((task) => (task.roomId ? [[task.roomId, task] as const] : [])),
    );
    const ownerByRoom = new Map((assignments ?? []).map((a) => [a.roomId, a.housekeeper.id]));
    const deferredByRoom = new Map((plan?.deferredRooms ?? []).map((d) => [d.roomId, d]));
    const toTile = (room: BoardRoom): BoardTile => {
      const task = taskByRoom.get(room.id);
      const occupancy = room.occupancy;
      const deferred = deferredByRoom.get(room.id);
      return {
        ...room,
        kind: stayKind({
          isRestant: task ? task.workType === 'RESTANT' : occupancy?.isRestant,
          isExtensiveRestant: task?.isExtensiveRestant || occupancy?.isExtensiveRestant,
          isDepartureToday: occupancy?.isDepartureToday,
          checkedOut: occupancy?.checkOut || occupancy?.ocoDone,
        }),
        state: roomState(room, task),
        isDepartureToday: occupancy?.isDepartureToday === true,
        inspected: room.derivedStatus === 'INSPECTED',
        overdueDays: Math.max(0, deferred?.overdueDays ?? task?.overdueDays ?? 0),
        userId: deferred ? null : (ownerByRoom.get(room.id) ?? null),
        isDeferred: Boolean(deferred),
      };
    };
    const known = new Set((rooms ?? []).map((r) => r.id));
    const missing = (plan?.deferredRooms ?? [])
      .filter((d) => rooms && !known.has(d.roomId))
      .map((d) => ({
        id: d.roomId,
        roomNumber: d.roomNumber,
        floor: d.floor,
        derivedStatus: 'DIRTY',
      }));
    return [...(rooms ?? []), ...missing]
      .map(toTile)
      .filter(
        (tile) =>
          tile.isDeferred ||
          tile.userId !== null ||
          // CLEAN waits for the inspection and INSPECTED is done, so nobody has to clean them.
          tile.derivedStatus === 'DIRTY' ||
          tile.derivedStatus === 'IN_PROGRESS',
      );
  }, [rooms, assignments, plan]);

  const open = tiles.filter((tile) => !tile.userId && !tile.isDeferred);
  const deferred = tiles.filter((tile) => tile.isDeferred);
  const tilesByUser = useMemo(() => {
    const map = new Map<string, BoardTile[]>();
    for (const tile of tiles) {
      if (tile.userId) map.set(tile.userId, [...(map.get(tile.userId) ?? []), tile]);
    }
    return map;
  }, [tiles]);
  const floors = useMemo(
    () =>
      [...new Set(tiles.map(roomFloor))]
        .filter((f): f is number => f !== null)
        .sort((a, b) => a - b),
    [tiles],
  );

  const publicTasks = useMemo(
    () => (plan?.tasks ?? []).filter((task) => task.kind === 'PUBLIC_AREA'),
    [plan],
  );
  const openPublic = publicTasks.filter((task) => !task.assigneeUserId);

  /** Today's crew and everyone who has something to do today. */
  const crew = useMemo(() => {
    const known = new Map((plan?.allCleaners ?? []).map((c) => [c.id, c]));
    const names = new Map<string, string>();
    for (const c of plan?.workingToday ?? []) names.set(c.id, c.name);
    for (const a of assignments ?? []) names.set(a.housekeeper.id, a.housekeeper.name);
    const onPublic = new Set(publicTasks.map((task) => task.assigneeUserId));
    for (const id of onPublic) {
      if (id && !names.has(id)) names.set(id, known.get(id)?.name ?? '…');
    }
    const inspectors = new Set((plan?.inspectorsToday ?? []).map((i) => i.id));
    return [...names]
      .map(([id, name]): CrewMember => {
        const person = known.get(id);
        return {
          id,
          name,
          isSupervisor: person ? isSupervisor(person) : false,
          isLate: person?.isLateShift === true,
          isPublic: onPublic.has(id),
          isInspector: inspectors.has(id),
          roomDelta: person?.roomDelta ?? 0,
        };
      })
      .sort(compareCrew);
  }, [plan, assignments, publicTasks]);
  /** Everyone else who could take a room. */
  const others = useMemo(() => {
    const onCrew = new Set(crew.map((p) => p.id));
    return (plan?.allCleaners ?? []).filter((c) => !onCrew.has(c.id));
  }, [plan, crew]);

  const loaded = Boolean(rooms && assignments && plan);
  const nothingYet =
    plan?.status !== 'SAVED' &&
    assignments?.length === 0 &&
    publicTasks.every((task) => !task.assigneeUserId);

  const invalidateAll = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['assignments'] });
    void qc.invalidateQueries({ queryKey: ['rooms'] });
  }, [qc]);

  /** To a person, to nobody (null), or left for tomorrow. */
  const move = useMutation({
    mutationFn: async ({ tile, to }: { tile: BoardTile; to: string | 'tomorrow' | null }) => {
      if (to === 'tomorrow') {
        return api('/assignments/daily-plan/skip', {
          method: 'POST',
          body: JSON.stringify({ roomId: tile.id, date: today }),
        });
      }
      if (tile.isDeferred) {
        await api(
          `/assignments/daily-plan/skip/${tile.id}?date=${encodeURIComponent(today)}`,
          { method: 'DELETE' },
        );
        if (!to) return;
      }
      return to
        ? api('/assignments', {
            method: 'POST',
            body: JSON.stringify({ roomId: tile.id, housekeeperUserId: to }),
          })
        : api(`/assignments/room/${tile.id}`, { method: 'DELETE' });
    },
    onSettled: invalidateAll,
    onError: () => toast.push(tBoard('moveFailed'), 'warning'),
  });
  const moveRoom = move.mutate;

  const savePlan = useMutation({
    mutationFn: () =>
      api(`/assignments/daily-plan/save?date=${encodeURIComponent(today)}`, { method: 'POST' }),
    onSuccess: invalidateAll,
  });

  const resetDay = useMutation({
    mutationFn: () =>
      api(`/assignments/daily-plan/reset?date=${encodeURIComponent(today)}`, { method: 'POST' }),
    onSuccess: () => {
      invalidateAll();
      toast.push(tBoard('restartDone'), 'success');
    },
    onError: (e: Error) => {
      try {
        const j = JSON.parse(e.message) as { message?: string | string[] };
        const msg = Array.isArray(j.message) ? j.message.join(', ') : j.message;
        toast.push(msg || e.message || tBoard('restartFailed'), 'warning');
      } catch {
        toast.push(e.message || tBoard('restartFailed'), 'warning');
      }
    },
  });

  const patchPublic = useMutation({
    mutationFn: ({ taskId, assigneeUserId }: { taskId: string; assigneeUserId: string }) =>
      api(`/assignments/daily-plan/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ assigneeUserId, pinned: true }),
      }),
    onSuccess: invalidateAll,
  });

  const completePublic = useMutation({
    mutationFn: (taskId: string) =>
      api(`/assignments/daily-plan/tasks/${taskId}/complete`, { method: 'POST' }),
    onSuccess: invalidateAll,
  });

  useEffect(() => {
    const zoneAt = (e: PointerEvent) =>
      document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest<HTMLElement>('[data-drop-zone]')?.dataset.dropZone ?? null;

    function onMove(e: PointerEvent) {
      const from = dragRef.current ?? pressed.current;
      if (!from) return;
      if (!dragRef.current) {
        if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_THRESHOLD) return;
        document.body.style.cursor = 'grabbing';
        document.body.style.userSelect = 'none';
        dragged.current = true;
        setMenu(null);
      }
      dragRef.current = { ...from, x: e.clientX, y: e.clientY };
      setDrag(dragRef.current);
      setDropTarget(zoneAt(e));
    }

    function end() {
      dragRef.current = null;
      pressed.current = null;
      setDrag(null);
      setDropTarget(null);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }

    function onUp(e: PointerEvent) {
      const current = dragRef.current;
      const target = current && zoneAt(e);
      end();
      if (!current) return;
      window.setTimeout(() => {
        dragged.current = false;
      });
      const { tile } = current;
      const from = tile.isDeferred ? 'tomorrow' : (tile.userId ?? 'unassigned');
      if (!target || target === from) return;
      moveRoom({ tile, to: target === 'unassigned' ? null : target });
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', end);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [moveRoom]);

  function onPress(e: ReactPointerEvent<HTMLElement>, tile: BoardTile) {
    // A finger scrolls the page; on a touch screen a tap opens the room instead.
    if (e.button !== 0 || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    pressed.current = {
      tile,
      x: e.clientX,
      y: e.clientY,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
    };
  }

  function stateText(tile: BoardTile) {
    const text = tile.state
      ? {
          cleaning: tBoard('stateCleaning'),
          cleaned: tBoard('stateCleaned'),
          done: tBoard(tile.inspected ? 'stateInspected' : 'stateDone'),
        }[tile.state]
      : texts.stay(tile.kind, tile.isDepartureToday);
    return tile.overdueDays > 0
      ? `${text} · ${tBoard('overdueDays', { days: tile.overdueDays })}`
      : text;
  }

  const fits = (tile: BoardTile) =>
    (!filter || FILTERS[filter](tile)) && (floor === null || roomFloor(tile) === floor);
  const filterCounts = FILTER_KEYS.map((key) => ({
    key,
    count: tiles.filter(FILTERS[key]).length,
  })).filter(({ key, count }) => count > 0 || key === filter);
  const firstState = filterCounts.find(({ key }) => STATE_FILTERS.includes(key))?.key;

  function roomTile(tile: BoardTile) {
    const text = stateText(tile);
    const openMenu = (el: HTMLElement) =>
      setMenu({ roomId: tile.id, anchor: el.getBoundingClientRect() });
    return (
      <button
        key={tile.id}
        type="button"
        className={clsx(
          'ra-tile',
          `is-${tile.state ?? tile.kind}`,
          !fits(tile) && 'is-faded',
          drag?.tile.id === tile.id && 'is-moving',
        )}
        title={text}
        aria-label={`${tPlan('roomTitle', { room: tile.roomNumber })}, ${text}`}
        aria-haspopup="dialog"
        onPointerDown={(e) => onPress(e, tile)}
        onClick={(e) => {
          if (!dragged.current) openMenu(e.currentTarget);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          openMenu(e.currentTarget);
        }}
      >
        {tile.roomNumber}
        <StayChip kind={tile.kind} />
      </button>
    );
  }

  const roomsByFloor = (list: BoardTile[]) => (
    <div className="ra-floors">
      {groupByFloor(list).map(([f, onFloor]) => (
        <div key={f} className="ra-floor">
          <span title={floorLabel(f)}>{floorNumber(f)}</span>
          <div className="ra-tiles">{onFloor.map(roomTile)}</div>
        </div>
      ))}
    </div>
  );

  const publicRow = (task: DailyCleaningTaskDto) => (
    <PublicTaskRow
      key={task.id}
      task={task}
      assignees={[...crew, ...others]}
      busy={patchPublic.isPending || completePublic.isPending}
      onReassign={(assigneeUserId) => patchPublic.mutate({ taskId: task.id, assigneeUserId })}
      onComplete={() => completePublic.mutate(task.id)}
    />
  );

  function personCard(person: CrewMember) {
    const mine = tilesByUser.get(person.id) ?? [];
    const tasks = publicTasks.filter((task) => task.assigneeUserId === person.id);
    const cleaned = mine.filter((tile) => tile.state === 'cleaned' || tile.state === 'done').length;
    return (
      <section
        key={person.id}
        data-drop-zone={person.id}
        className={clsx(
          'ra-card',
          mine.length > WIDE_CARD_ROOMS && 'is-wide',
          dropTarget === person.id && 'is-over',
        )}
      >
        <div className="ra-card-head">
          <PersonPhoto name={person.name} />
          <div>
            <h2 className="ra-cut">
              {person.name} <small>{texts.tags(person)}</small>
            </h2>
            <p className="ra-sub">{texts.rooms(countKinds(mine.map((tile) => tile.kind)))}</p>
          </div>
          {mine.length > 0 && <span className="ra-count">{mine.length}</span>}
        </div>
        {mine.length > 0 && (
          <div className="ra-progress">
            <i aria-hidden>
              <b style={{ width: `${(cleaned / mine.length) * 100}%` }} />
            </i>
            {tBoard('cleanedOf', { done: cleaned, total: mine.length })}
          </div>
        )}
        {tasks.map(publicRow)}
        {mine.length > 0 && roomsByFloor(mine)}
      </section>
    );
  }

  const people = nothingYet ? [] : crew;
  const isWide = (p: CrewMember) => (tilesByUser.get(p.id)?.length ?? 0) > WIDE_CARD_ROOMS;
  const openKinds = countKinds(open.map((tile) => tile.kind));
  const canSave = plan?.suggested && plan.status !== 'SAVED';
  const saved =
    plan?.status === 'SAVED' && plan.savedAt
      ? tBoard('savedAt', {
          when: new Date(plan.savedAt).toLocaleString(intlLocale(locale), {
            dateStyle: 'short',
            timeStyle: 'short',
          }),
        })
      : canSave
        ? t('unsavedAssignment')
        : null;
  const house = houseRooms
    ? tHouse('summary', {
        dirty: houseRooms.dirty,
        inProgress: houseRooms.inProgress,
        toInspect: houseRooms.toInspect,
      })
    : null;
  const menuTile = menu ? tiles.find((tile) => tile.id === menu.roomId) : undefined;
  const toChoice = (p: Person) => ({
    id: p.id,
    name: p.name,
    rooms: tilesByUser.get(p.id)?.length ?? 0,
  });
  const linkClass =
    'inline-flex min-h-[40px] items-center rounded-btn border border-sidebar-border bg-sidebar-hover px-3 text-sm font-medium text-white transition hover:bg-white/10';

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col md:h-full">
      <AppPageChrome
        title={t('roomAssignmentButton')}
        description={[saved, house].filter(Boolean).join(' · ') || undefined}
        actions={
          <>
            <Link href="/s/public-areas" className={linkClass}>
              {tNav('publicAreas')}
            </Link>
            <Link href="/s/departures" className={linkClass}>
              {tNav('departures')}
            </Link>
            {canSave && (
              <Button
                variant="secondary"
                className="shrink-0 border-sidebar-border bg-sidebar-hover px-3 text-white hover:bg-white/10"
                disabled={savePlan.isPending}
                onClick={() => savePlan.mutate()}
              >
                {savePlan.isPending ? tCommon('saving') : tBoard('saveToday')}
              </Button>
            )}
            {!nothingYet && (
              <Button
                variant="ghost"
                className="shrink-0 bg-transparent px-3 text-rose-300 hover:border-transparent hover:bg-rose-500/15 hover:text-rose-200"
                disabled={resetDay.isPending}
                onClick={() => {
                  if (window.confirm(tBoard('restartConfirm'))) resetDay.mutate();
                }}
              >
                {resetDay.isPending ? tBoard('restarting') : tBoard('restart')}
              </Button>
            )}
            <Button variant="action" className="shrink-0" onClick={() => setAutoOpen(true)}>
              {tBoard(nothingYet ? 'distribute' : 'redistribute')}
            </Button>
          </>
        }
        toolbar={
          <div className="ra ra-tools">
            <div className="ra-tabs" role="group" aria-label={tBoard('filterRooms')}>
              <button type="button" aria-pressed={!filter} onClick={() => setFilter(null)}>
                {tCommon('all')} <span>{tiles.length}</span>
              </button>
              {filterCounts.map(({ key, count }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  className={clsx(key === firstState && 'ml-2')}
                  onClick={() => setFilter(filter === key ? null : key)}
                >
                  {STATE_FILTERS.includes(key) && <i className={`ra-swatch is-${key}`} aria-hidden />}
                  {
                    {
                      free: tPlan('statGone'),
                      guest: tPlan('statStillIn'),
                      restant: tPlan('restants'),
                      cleaning: tBoard('filterCleaning'),
                      cleaned: tBoard('filterCleaned'),
                      done: tBoard('filterDone'),
                    }[key]
                  }{' '}
                  <span>{count}</span>
                </button>
              ))}
            </div>
            <select
              className="ra-select"
              aria-label={tFloors('floor')}
              value={floor ?? ''}
              onChange={(e) => setFloor(e.target.value === '' ? null : Number(e.target.value))}
            >
              <option value="">{tFloors('allFloors')}</option>
              {floors.map((f) => (
                <option key={f} value={f}>
                  {floorLabel(f)}
                </option>
              ))}
            </select>
          </div>
        }
      />

      <AppPageBody>
        <div className="ra ra-board">
          <div className="ra-board-body">
            {!loaded ? (
              <p className="ra-sub">{tCommon('loading')}</p>
            ) : (
              <>
                {(open.length > 0 || openPublic.length > 0) && (
                  <section
                    data-drop-zone="unassigned"
                    className={clsx('ra-card is-wide', dropTarget === 'unassigned' && 'is-over')}
                  >
                    <div className="ra-card-head">
                      <div>
                        <h2>{tBoard(nothingYet ? 'toDistribute' : 'withoutPerson')}</h2>
                        <p className="ra-sub">{texts.rooms(openKinds)}</p>
                      </div>
                      {open.length > 0 && <span className="ra-count">{open.length}</span>}
                    </div>
                    {openPublic.map(publicRow)}
                    {open.length > 0 && roomsByFloor(open)}
                  </section>
                )}
                {nothingYet && open.length === 0 && (
                  <p className="ra-sub">{tBoard('nothingToClean')}</p>
                )}
                {(!nothingYet || deferred.length > 0) && (
                  <div className="ra-people">
                    {people.filter((p) => !isWide(p)).map(personCard)}
                    <section
                      data-drop-zone="tomorrow"
                      className={clsx('ra-card ra-later', dropTarget === 'tomorrow' && 'is-over')}
                    >
                      <div className="ra-card-head">
                        <div>
                          <h2>{tBoard('forTomorrow')}</h2>
                          <p className="ra-sub">
                            {deferred.length > 0
                              ? tCommon('roomCount', { count: deferred.length })
                              : tBoard('tomorrowEmpty')}
                          </p>
                        </div>
                      </div>
                      {deferred.length > 0 && roomsByFloor(deferred)}
                    </section>
                  </div>
                )}
                {people.filter(isWide).map(personCard)}
              </>
            )}
          </div>
        </div>
      </AppPageBody>

      {drag && (
        <div
          className="ra ra-ghost"
          style={{
            transform: `translate3d(${drag.x - drag.offsetX}px, ${drag.y - drag.offsetY}px, 0)`,
          }}
          aria-hidden
        >
          <div className={`ra-tile is-${drag.tile.state ?? drag.tile.kind}`}>
            {drag.tile.roomNumber}
            <StayChip kind={drag.tile.kind} />
          </div>
        </div>
      )}

      {menu && menuTile && (
        <RoomPopover
          ownKeyboard
          anchor={menu.anchor}
          roomNumber={menuTile.roomNumber}
          subtitle={[
            floorLabel(roomFloor(menuTile)),
            menuTile.kind === 'restant' || menuTile.kind === 'extensive'
              ? tPlan('restant')
              : menuTile.isDepartureToday && tPlan('departure'),
            menuTile.occupancy?.mainGuestName &&
              tBoard('guest', { name: menuTile.occupancy.mainGuestName }),
          ]
            .filter(Boolean)
            .join(' · ')}
          state={
            <>
              {menuTile.state ? (
                <i className={`ra-swatch is-${menuTile.state}`} aria-hidden />
              ) : (
                <StayChip kind={menuTile.kind} />
              )}
              {stateText(menuTile)}
            </>
          }
          people={crew.map(toChoice)}
          others={others.map(toChoice)}
          currentId={menuTile.userId}
          details={{
            label: tBoard('details'),
            onClick: () => {
              setMenu(null);
              setPanelRoomId(menuTile.id);
            },
          }}
          extra={
            menuTile.isDeferred
              ? undefined
              : {
                  label: tBoard('forTomorrow'),
                  onClick: () => {
                    setMenu(null);
                    moveRoom({ tile: menuTile, to: 'tomorrow' });
                  },
                }
          }
          noneLabel={menuTile.isDeferred ? tBoard('backToToday') : tPlan('noPerson')}
          noneDisabled={!menuTile.isDeferred && !menuTile.userId}
          onAssign={(userId) => {
            setMenu(null);
            if (userId !== menuTile.userId || menuTile.isDeferred) {
              moveRoom({ tile: menuTile, to: userId });
            }
          }}
          onClose={() => setMenu(null)}
        />
      )}

      <RoomSlideOver roomId={panelRoomId} open={!!panelRoomId} onClose={() => setPanelRoomId(null)} />
      <AutoAssignSetupModal
        open={autoOpen}
        onClose={() => setAutoOpen(false)}
        date={today}
        onRan={invalidateAll}
      />
    </div>
  );
}
