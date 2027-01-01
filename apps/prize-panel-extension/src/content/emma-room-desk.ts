/**
 * One place that knows which rooms are open, being assigned or done. The check-in list and the open
 * reservation only draw what is in here, so EMMA may redraw its table whenever it likes.
 *
 * Rule for every assignment: EMMA is asked right before it. A reservation that has a room keeps it,
 * and nothing changes for a guest who is checked in. What exactly is allowed says roomWriteBlock().
 */
import { roomWriteBlock, type RoomAutoRoomDto, type RoomSuggestion } from '@housekeeping/shared';
import type { EmmaRoom } from './emma-room-assign';

export type RoomPlanItem = { reservationId: string; suggestion: RoomSuggestion | null; waiting?: boolean };
/** `auto` = rooms our server gave by itself. */
export type RoomPlan = { items: RoomPlanItem[]; auto: RoomAutoRoomDto[] };

export type RoomRow =
  | { kind: 'busy'; room: string }
  | { kind: 'done'; room: string }
  /** refused = EMMA answered no, so the same room will not work a second time. */
  | { kind: 'error'; room: string; message: string; refused: boolean };

/** Which of the suggested rooms "assign all" gives out; ready = inspected and clean ones. */
export const ASSIGN_WHICH = ['all', 'inspected', 'clean', 'ready'] as const;
export type AssignWhich = (typeof ASSIGN_WHICH)[number];
export type AssignAllProgress = { phase: 'checking' | 'assigning'; done: number; total: number };
export type AssignAllResult = { done: number; failed: number; total: number };
/** EMMA said no twice: our server plans without this room for a while. */
export type RoomRefusal = { reservationId: string; roomNumber: string; message: string };

export type RoomDeskDeps = {
  emma: {
    readRoom: (reservationId: string) => Promise<EmmaRoom>;
    readArrivals: () => Promise<EmmaRoom[]>;
    assign: (reservationId: string, roomNumber: string) => Promise<void>;
    isRefusal: (err: unknown) => boolean;
  };
  server: {
    plan: () => Promise<RoomPlan>;
    reportRooms: (
      rooms: Array<{ reservationId: string; roomNumber: string | null }>,
      refused?: RoomRefusal[],
    ) => Promise<RoomPlan>;
    accept: (items: Array<{ reservationId: string; roomNumber: string }>) => Promise<RoomPlan>;
    keep: (reservationId: string, roomNumber: string) => Promise<RoomPlan>;
    shift: (reservationId: string, direction: 'up' | 'down') => Promise<RoomSuggestion | null>;
    readyNow: (reservationId: string) => Promise<RoomSuggestion | null>;
  };
  /** Something to redraw. */
  onChange: () => void;
  /** These reservations have a room now that EMMA's own table does not show yet. */
  onAssigned: (rows: Array<{ id: string; room: string }>) => void;
  texts: {
    notTaken: () => string;
    closed: () => string;
    checkedIn: () => string;
    emmaFailed: (err: unknown) => string;
    serverFailed: (err: unknown) => string;
  };
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
};

const PLAN_MS = 20_000;
const PLAN_ERROR_MS = 5_000;
/** Rows without a room and without a suggestion: ask EMMA again this often. */
const RECHECK_MS = 30_000;
const RECHECK_CLOSED_MS = 10 * 60_000;
/** An assigned room that EMMA's table still does not show is looked up again after this time. */
const DONE_MS = 60_000;
/** A room can become free again when its guest gets a better one. */
const TAKEN_MS = 60_000;
/** A room the server has changed: ask EMMA's table to read the row again, at most this often. */
const MOVED_MS = 60_000;
/** Four at a time: fast, and EMMA stays usable for everybody. */
const PARALLEL = 4;
/** EMMA sometimes shows a new room only a moment later. */
const SETTLE_MS = [1_500, 3_000, 5_000];
/** EMMA was busy with the reservation or the room: a moment later the same room often works. */
const BUSY_MS = 1_500;
/** "Assign all": every round has a fresh plan without the rooms EMMA refused. */
const MAX_ROUNDS = 10;
/** Booked a moment ago: our server fetches the booking within seconds. */
const NEW_BOOKING_MS = 5_000;
const NEW_BOOKING_TRIES = 3;
/** After this many different rooms it is the reservation EMMA does not want to change. */
const MAX_ROOMS_PER_GUEST = 5;

export function reservationKey(id: string): string {
  const raw = id.trim();
  return raw.replace(/^0+/, '') || raw;
}

function isWanted(which: AssignWhich, { roomStatus, stillOccupied }: RoomSuggestion): boolean {
  if (which === 'all') return true;
  if (stillOccupied) return false;
  return (which !== 'clean' && roomStatus === 'INSPECTED') || (which !== 'inspected' && roomStatus === 'CLEAN');
}

export type RoomDesk = ReturnType<typeof createRoomDesk>;

export function createRoomDesk(deps: RoomDeskDeps) {
  const now = deps.now ?? (() => Date.now());
  const wait = deps.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let items: Map<string, RoomPlanItem> | null = null;
  /** Rooms from our server that can still change: reservation → room. */
  let auto = new Map<string, string>();
  let error: string | null = null;
  let loadedAt = 0;
  let loading: Promise<void> | null = null;
  /** Answers can overtake each other. Only one asked for later may replace the plan. */
  let asked = 0;
  let applied = 0;
  let allRunning = false;

  const rows = new Map<string, RoomRow & { at: number }>();
  const live = new Map<string, EmmaRoom & { at: number }>();
  const checkedAt = new Map<string, number>();
  const keeping = new Set<string>();
  const movedAt = new Map<string, number>();
  /** EMMA said yes but does not show the room yet. It may still come, so nobody else gets it. */
  const unseen = new Map<string, { room: string; at: number }>();

  async function takePlan(request: () => Promise<RoomPlan>): Promise<void> {
    const turn = ++asked;
    const next = await request();
    if (turn < applied) return;
    applied = turn;
    items = new Map(next.items.map((item) => [reservationKey(item.reservationId), item]));
    auto = new Map(
      next.auto.flatMap((row) =>
        row.kept || row.waiting ? [] : [[reservationKey(row.reservationId), row.roomNumber]],
      ),
    );
    error = null;
    loadedAt = now();
  }

  function load(force = false): Promise<void> {
    // "Assign all" gets its own plans; an older one must not come in between.
    if (allRunning && !force) return Promise.resolve();
    if (!force && loadedAt && now() - loadedAt < (error ? PLAN_ERROR_MS : PLAN_MS)) return Promise.resolve();
    if (loading && !force) return loading;
    const run = takePlan(deps.server.plan)
      .catch((err: unknown) => {
        // An older plan is still better than none.
        if (!items) error = deps.texts.serverFailed(err);
        loadedAt = now();
      })
      .finally(() => {
        if (loading === run) loading = null;
        deps.onChange();
      });
    loading = run;
    return run;
  }

  function setRow(key: string, row: RoomRow | null) {
    if (row) rows.set(key, { ...row, at: now() });
    else rows.delete(key);
    deps.onChange();
  }

  function remember(room: EmmaRoom): EmmaRoom {
    live.set(reservationKey(room.reservationId), { ...room, at: now() });
    return room;
  }

  /** EMMA's own table still has to show these rooms. */
  function announce(ids: string[]) {
    const done = ids.flatMap((id) => {
      const row = rows.get(reservationKey(id));
      return row?.kind === 'done' ? [{ id, room: row.room }] : [];
    });
    if (done.length) deps.onAssigned(done);
  }

  async function readRooms(ids: string[]): Promise<Map<string, EmmaRoom>> {
    const found = new Map<string, EmmaRoom>();
    if (ids.length > 2) {
      for (const room of await deps.emma.readArrivals()) found.set(reservationKey(remember(room).reservationId), room);
    }
    // Guests in the queue can be missing in the arrivals list.
    await pool(
      ids.filter((id) => !found.has(reservationKey(id))),
      async (id) => {
        const room = await deps.emma.readRoom(id).catch(() => null);
        if (room) found.set(reservationKey(id), remember(room));
      },
    );
    return found;
  }

  /** Somebody else got this room since the plan was made. Older news are in the plan already. */
  function taken(roomNumber: string, key: string): boolean {
    const recent = (at: number) => now() - at < TAKEN_MS;
    for (const [other, row] of rows) {
      if (other !== key && row.kind !== 'error' && row.room === roomNumber && recent(row.at)) return true;
    }
    for (const [other, room] of live) {
      if (other !== key && room.room === roomNumber && recent(room.at)) return true;
    }
    for (const [other, room] of unseen) {
      if (other !== key && room.room === roomNumber && recent(room.at)) return true;
    }
    return false;
  }

  /**
   * Writes one room. The caller still has to confirm() it. `by` is one click for one guest, or
   * "assign all", which leaves everybody alone who already waits at the desk.
   */
  async function put(
    id: string,
    roomNumber: string,
    by: 'person' | 'list',
  ): Promise<'assigned' | 'has-room' | 'skipped' | 'failed'> {
    const key = reservationKey(id);
    if (rows.get(key)?.kind === 'busy') return 'failed';
    setRow(key, { kind: 'busy', room: roomNumber });
    const fail = (message: string, refused: boolean) => {
      setRow(key, { kind: 'error', room: roomNumber, message, refused });
      return 'failed' as const;
    };
    try {
      // Never from memory: the guest may have come to the desk a second ago.
      const before = remember(await deps.emma.readRoom(id));
      const why = roomWriteBlock(before, by);
      if (why && before.room) {
        setRow(key, { kind: 'done', room: before.room });
        return 'has-room';
      }
      if (why === 'waiting') {
        setRow(key, null);
        return 'skipped';
      }
      if (why) return fail(why === 'checked_in' ? deps.texts.checkedIn() : deps.texts.closed(), true);
      if (taken(roomNumber, key)) return fail(deps.texts.notTaken(), true);
      await deps.emma.assign(id, roomNumber);
    } catch (err) {
      live.delete(key);
      return fail(deps.texts.emmaFailed(err), deps.emma.isRefusal(err));
    }
    remember({ ...live.get(key)!, room: roomNumber });
    setRow(key, { kind: 'done', room: roomNumber });
    return 'assigned';
  }

  /** Looks up what EMMA really has, then tells our server. Returns the ids EMMA did not take over. */
  async function confirm(ids: string[]): Promise<string[]> {
    if (!ids.length) return [];
    announce(ids);
    let open = ids;
    for (const pause of [0, ...SETTLE_MS]) {
      if (pause) await wait(pause);
      const rooms = await readRooms(open).catch(() => null);
      // EMMA said yes and cannot be asked now: believe it.
      if (!rooms) {
        open = [];
        break;
      }
      open = open.filter((id) => {
        const key = reservationKey(id);
        const room = rooms.get(key);
        if (!room) return false;
        if (room.room) setRow(key, { kind: 'done', room: room.room });
        return !room.room;
      });
      if (!open.length) break;
    }
    for (const id of open) {
      const key = reservationKey(id);
      const row = rows.get(key);
      if (row?.room) unseen.set(key, { room: row.room, at: now() });
      setRow(key, { kind: 'error', room: row?.room ?? '', message: deps.texts.notTaken(), refused: true });
    }
    const lost = new Set(open);
    const accepted = ids.flatMap((id) => {
      const row = rows.get(reservationKey(id));
      return !lost.has(id) && row?.kind === 'done' ? [{ reservationId: id, roomNumber: row.room }] : [];
    });
    if (accepted.length) await tellServer(() => deps.server.accept(accepted));
    return open;
  }

  /** The room is in EMMA either way; our server also learns it with its next sync. */
  async function tellServer(request: () => Promise<RoomPlan>): Promise<void> {
    for (const pause of [0, 2_000]) {
      if (pause) await wait(pause);
      try {
        await takePlan(request);
        deps.onChange();
        return;
      } catch {
        // once more
      }
    }
  }

  function reportable(rooms: Iterable<EmmaRoom>) {
    return [...rooms].flatMap((room) =>
      room.room && !/^\d{1,4}$/.test(room.room)
        ? []
        : [{ reservationId: room.reservationId, roomNumber: room.room }],
    );
  }

  /** The check mark in the list. */
  async function assign(id: string): Promise<void> {
    const key = reservationKey(id);
    let suggestion = items?.get(key)?.suggestion;
    if (suggestion && taken(suggestion.roomNumber, key)) {
      await load(true);
      suggestion = items?.get(key)?.suggestion;
    }
    if (!suggestion) return;
    const outcome = await put(id, suggestion.roomNumber, 'person');
    if (outcome === 'assigned') await confirm([id]);
    if (outcome === 'has-room') {
      announce([id]);
      await tellServer(() => deps.server.reportRooms(reportable([live.get(key)!])));
    }
  }

  /** After an error: the same room again, or another one when EMMA refused it. */
  async function retry(id: string): Promise<void> {
    const key = reservationKey(id);
    const row = rows.get(key);
    if (row?.kind !== 'error') return;
    if (!row.refused) {
      rows.delete(key);
      await assign(id);
      return;
    }
    setRow(key, { kind: 'busy', room: row.room });
    try {
      await otherRoom(id, row);
      setRow(key, null);
    } catch (err) {
      setRow(key, { ...row, message: deps.texts.serverFailed(err) });
    }
  }

  /** A room for this guest from a plan without the one EMMA has just refused. */
  async function otherRoom(id: string, row: { room: string; message: string }): Promise<string | null> {
    const planned = () => items?.get(reservationKey(id))?.suggestion?.roomNumber ?? null;
    if (planned() && planned() !== row.room) return planned();
    await takePlan(() =>
      deps.server.reportRooms([], [{ reservationId: id, roomNumber: row.room, message: row.message }]),
    );
    const next = planned();
    return next !== row.room ? next : null;
  }

  /** Rows of today that EMMA shows without a room and that are not in the plan. */
  async function check(ids: string[]): Promise<void> {
    const due = [...new Set(ids)].filter((id) => {
      const key = reservationKey(id);
      const every = live.get(key)?.closed ? RECHECK_CLOSED_MS : RECHECK_MS;
      return now() - (checkedAt.get(key) ?? -Infinity) >= every;
    });
    if (!due.length || allRunning) return;
    for (const id of due) checkedAt.set(reservationKey(id), now());
    const rooms = await readRooms(due).catch(() => null);
    if (!rooms) return;
    const answers = due.flatMap((id) => {
      const room = rooms.get(reservationKey(id));
      return room ? [{ ...room, reservationId: id }] : [];
    });
    const late: string[] = [];
    for (const room of answers) {
      const key = reservationKey(room.reservationId);
      if (rows.get(key)?.kind === 'busy') continue;
      if (room.room) {
        setRow(key, { kind: 'done', room: room.room });
        late.push(room.reservationId);
      } else if (rows.get(key)?.kind === 'done') setRow(key, null);
    }
    announce(late);
    const report = reportable(answers.filter((room) => !room.closed));
    if (report.length) await takePlan(() => deps.server.reportRooms(report)).catch(() => undefined);
    deps.onChange();
  }

  /**
   * Goes round until every guest has a room or nothing more can be done, so one click is enough.
   * What EMMA refuses is tried once more on its own, because EMMA may only have been busy. After a
   * second no the next round has a plan without that room.
   */
  async function assignAll(
    onProgress: (progress: AssignAllProgress) => void,
    which: AssignWhich = 'all',
  ): Promise<AssignAllResult> {
    if (allRunning) return { done: 0, failed: 0, total: 0 };
    allRunning = true;
    const tried = new Set<string>();
    const settled = new Set<string>();
    const givenUp = new Set<string>();
    const refusals = new Map<string, number>();
    let refused: RoomRefusal[] = [];
    /** Guests without a room in EMMA, also those nobody has a suggestion for. */
    let open: string[] = [];

    const report = (phase: AssignAllProgress['phase'] = 'assigning') =>
      onProgress({ phase, done: settled.size, total: tried.size });

    /** True when it is worth trying again. */
    async function give(id: string, room: string, assigned: string[]): Promise<boolean> {
      const key = reservationKey(id);
      const outcome = await put(id, room, 'list');
      if (outcome === 'assigned') assigned.push(id);
      if (outcome === 'has-room') settled.add(key);
      if (outcome === 'skipped') tried.delete(key);
      report();
      const known = live.get(key);
      if (outcome !== 'failed') return false;
      if (known?.closed || known?.checkedIn) givenUp.add(key);
      return !givenUp.has(key);
    }

    async function settle(assigned: string[]): Promise<string[]> {
      const lost = await confirm(assigned);
      for (const id of assigned) if (!lost.includes(id)) settled.add(reservationKey(id));
      report();
      return lost;
    }

    async function round(first: boolean): Promise<'again' | 'new-booking' | 'over'> {
      // EMMA first, then a plan made from exactly these rooms.
      const arrivals = (await deps.emma.readArrivals()).map(remember);
      const news = refused;
      await takePlan(() => deps.server.reportRooms(reportable(arrivals), ...(news.length ? [news] : [])));
      refused = [];
      // With a choice of rooms the other guests are meant to stay without one.
      open =
        which === 'all'
          ? arrivals.filter((row) => !roomWriteBlock(row, 'list')).map((row) => reservationKey(row.reservationId))
          : [];

      const todo = [...items!.values()].flatMap((item) => {
        const key = reservationKey(item.reservationId);
        const known = live.get(key);
        if (!item.suggestion || item.waiting || rows.get(key)?.kind === 'busy') return [];
        if (!isWanted(which, item.suggestion)) return [];
        if (settled.has(key) || givenUp.has(key)) return [];
        if (known && roomWriteBlock(known, 'list')) return [];
        return [{ id: item.reservationId, room: item.suggestion.roomNumber }];
      });
      for (const { id } of todo) tried.add(reservationKey(id));
      if (first || todo.length) report();
      if (!todo.length) {
        return open.some((key) => !settled.has(key) && !givenUp.has(key) && !items!.has(key)) ? 'new-booking' : 'over';
      }

      const assigned: string[] = [];
      const again: typeof todo = [];
      await pool(todo, async (item) => {
        if (await give(item.id, item.room, assigned)) again.push(item);
      });
      if (again.length) await wait(BUSY_MS);
      for (const { id, room } of again) {
        const key = reservationKey(id);
        if (!(await give(id, room, assigned))) continue;
        const row = rows.get(key);
        const count = (refusals.get(key) ?? 0) + 1;
        refusals.set(key, count);
        if (count >= MAX_ROOMS_PER_GUEST) givenUp.add(key);
        if (row?.kind === 'error' && row.refused && !taken(room, key)) {
          refused.push({ reservationId: id, roomNumber: room, message: row.message });
        }
      }

      // EMMA said yes but shows no room. Never another one then: the first may still turn up.
      const lost = await settle(assigned);
      const repeated: string[] = [];
      for (const id of lost) {
        const room = rows.get(reservationKey(id))?.room;
        if (room) await give(id, room, repeated);
        givenUp.add(reservationKey(id));
      }
      await settle(repeated);
      return 'again';
    }

    try {
      report('checking');
      let waits = 0;
      for (let i = 0; i < MAX_ROUNDS; i++) {
        try {
          const next = await round(i === 0);
          if (next === 'over' || (next === 'new-booking' && ++waits > NEW_BOOKING_TRIES)) break;
          if (next === 'new-booking') await wait(NEW_BOOKING_MS);
        } catch (err) {
          // What has been done so far still counts.
          if (!tried.size) throw err;
          await wait(BUSY_MS);
        }
      }
      const left = [...new Set([...tried, ...open])].filter((key) => !settled.has(key));
      return { done: settled.size, failed: left.length, total: settled.size + left.length };
    } finally {
      // Not reported yet when the last round was the last one allowed.
      const news = refused;
      if (news.length) await takePlan(() => deps.server.reportRooms([], news)).catch(() => undefined);
      allRunning = false;
      deps.onChange();
    }
  }

  /** The check mark next to "automatic": this room stays with the guest. */
  async function keep(id: string): Promise<void> {
    const key = reservationKey(id);
    const room = auto.get(key);
    if (!room || keeping.has(key)) return;
    keeping.add(key);
    deps.onChange();
    try {
      await takePlan(() => deps.server.keep(id, room));
    } catch {
      // The server may have moved the guest this second: show what is true now.
      await load(true);
    } finally {
      keeping.delete(key);
      deps.onChange();
    }
  }

  /** "Higher", "lower", "arriving now" in the open reservation. */
  async function change(id: string, how: 'up' | 'down' | 'now'): Promise<RoomSuggestion | null> {
    const next = how === 'now' ? await deps.server.readyNow(id) : await deps.server.shift(id, how);
    if (next) {
      rows.delete(reservationKey(id));
      // Shown at once; the plan of the others follows.
      items ??= new Map();
      items.set(reservationKey(id), { reservationId: id, suggestion: next });
      deps.onChange();
      void load(true);
    }
    return next;
  }

  return {
    load,
    assign,
    retry,
    check,
    assignAll,
    change,
    keep,
    /** The room EMMA shows, when our server gave it and may still change it. */
    autoRoom(id: string, shown: string): { busy: boolean } | null {
      const key = reservationKey(id);
      const room = auto.get(key);
      if (!room) return null;
      if (room === shown) return { busy: keeping.has(key) };
      // Changed since EMMA has drawn its table.
      const mark = `${key}|${shown}|${room}`;
      if (now() - (movedAt.get(mark) ?? -Infinity) >= MOVED_MS) {
        movedAt.set(mark, now());
        deps.onAssigned([{ id, room }]);
      }
      return null;
    },
    error: () => error,
    loaded: () => items !== null,
    busy: () => allRunning,
    item: (id: string) => items?.get(reservationKey(id)) ?? null,
    row: (id: string): RoomRow | null => rows.get(reservationKey(id)) ?? null,
    /** EMMA's own table shows the room now, so there is nothing left to say here. */
    shownInEmma(id: string) {
      const key = reservationKey(id);
      if (rows.get(key)?.kind === 'busy') return;
      rows.delete(key);
      checkedAt.delete(key);
    },
    /** Done some time ago, but EMMA still shows an empty field: somebody may have taken it out again. */
    doubtful(id: string): boolean {
      const row = rows.get(reservationKey(id));
      return row?.kind === 'done' && now() - row.at > DONE_MS;
    },
    /** The room was written into the open reservation. */
    noteAssigned(id: string, room: string): Promise<void> {
      setRow(reservationKey(id), { kind: 'done', room });
      return tellServer(() => deps.server.accept([{ reservationId: id, roomNumber: room }]));
    },
    /** How many guests get a room from "assign all". */
    counts(): Record<AssignWhich, number> {
      const count = { all: 0, inspected: 0, clean: 0, ready: 0 };
      for (const [key, { suggestion, waiting }] of items ?? []) {
        if (!suggestion || waiting || rows.get(key)?.kind === 'done') continue;
        for (const which of ASSIGN_WHICH) if (isWanted(which, suggestion)) count[which] += 1;
      }
      return count;
    },
  };
}

async function pool<T>(list: T[], work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...list];
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, queue.length) }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    }),
  );
}
