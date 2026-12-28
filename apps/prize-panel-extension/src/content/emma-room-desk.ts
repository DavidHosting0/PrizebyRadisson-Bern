/**
 * One place that knows which rooms are open, being assigned or done. The check-in list and the open
 * reservation only draw what is in here, so EMMA may redraw its table whenever it likes.
 *
 * Rule for every assignment: EMMA is asked first. A reservation that has a room keeps it.
 */
import type { RoomSuggestion } from '@housekeeping/shared';
import type { EmmaRoom } from './emma-room-assign';

export type RoomPlanItem = { reservationId: string; suggestion: RoomSuggestion | null };

export type RoomRow =
  | { kind: 'busy'; room: string }
  | { kind: 'done'; room: string }
  /** refused = EMMA answered no, so the same room will not work a second time. */
  | { kind: 'error'; room: string; message: string; refused: boolean };

export type AssignAllProgress = { phase: 'checking' | 'assigning'; done: number; total: number };
export type AssignAllResult = { done: number; failed: number; total: number };

export type RoomDeskDeps = {
  emma: {
    readRoom: (reservationId: string) => Promise<EmmaRoom>;
    readArrivals: () => Promise<EmmaRoom[]>;
    assign: (reservationId: string, roomNumber: string) => Promise<void>;
    isRefusal: (err: unknown) => boolean;
  };
  server: {
    plan: () => Promise<RoomPlanItem[]>;
    reportRooms: (rooms: Array<{ reservationId: string; roomNumber: string | null }>) => Promise<RoomPlanItem[]>;
    accept: (items: Array<{ reservationId: string; roomNumber: string }>) => Promise<RoomPlanItem[]>;
    shift: (reservationId: string, direction: 'up' | 'down') => Promise<RoomSuggestion | null>;
    readyNow: (reservationId: string) => Promise<RoomSuggestion | null>;
  };
  /** Something to redraw. */
  onChange: () => void;
  /** These reservations have a room now that EMMA's own table does not show yet. */
  onAssigned: (reservationIds: string[]) => void;
  texts: {
    notTaken: () => string;
    closed: () => string;
    emmaFailed: (err: unknown) => string;
    serverFailed: (err: unknown) => string;
  };
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
};

const PLAN_MS = 20_000;
const PLAN_ERROR_MS = 5_000;
/** How long a room read from EMMA counts before it is read again. */
const LIVE_MS = 8_000;
/** Rows without a room and without a suggestion: ask EMMA again this often. */
const RECHECK_MS = 30_000;
const RECHECK_CLOSED_MS = 10 * 60_000;
/** An assigned room that EMMA's table still does not show is looked up again after this time. */
const DONE_MS = 60_000;
/** Four at a time: fast, and EMMA stays usable for everybody. */
const PARALLEL = 4;
/** EMMA sometimes shows a new room only a moment later. */
const SETTLE_MS = 1_500;

export function reservationKey(id: string): string {
  const raw = id.trim();
  return raw.replace(/^0+/, '') || raw;
}

export type RoomDesk = ReturnType<typeof createRoomDesk>;

export function createRoomDesk(deps: RoomDeskDeps) {
  const now = deps.now ?? (() => Date.now());
  const wait = deps.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let items: Map<string, RoomPlanItem> | null = null;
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

  async function takePlan(request: () => Promise<RoomPlanItem[]>): Promise<void> {
    const turn = ++asked;
    const next = await request();
    if (turn < applied) return;
    applied = turn;
    items = new Map(next.map((item) => [reservationKey(item.reservationId), item]));
    error = null;
    loadedAt = now();
  }

  function load(force = false): Promise<void> {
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

  function fresh(key: string): EmmaRoom | null {
    const room = live.get(key);
    return room && now() - room.at < LIVE_MS ? room : null;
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

  /** Somebody else got this room since the plan was made. */
  function taken(roomNumber: string, key: string): boolean {
    for (const [other, row] of rows) {
      if (other !== key && row.kind !== 'error' && row.room === roomNumber) return true;
    }
    for (const [other, room] of live) if (other !== key && room.room === roomNumber) return true;
    return false;
  }

  /** Writes one room. The caller still has to confirm() it. */
  async function put(id: string, roomNumber: string): Promise<'assigned' | 'has-room' | 'failed'> {
    const key = reservationKey(id);
    if (rows.get(key)?.kind === 'busy') return 'failed';
    setRow(key, { kind: 'busy', room: roomNumber });
    const fail = (message: string, refused: boolean) => {
      setRow(key, { kind: 'error', room: roomNumber, message, refused });
      return 'failed' as const;
    };
    try {
      const before = fresh(key) ?? remember(await deps.emma.readRoom(id));
      if (before.room) {
        setRow(key, { kind: 'done', room: before.room });
        return 'has-room';
      }
      if (before.closed) return fail(deps.texts.closed(), true);
      if (taken(roomNumber, key)) return fail(deps.texts.notTaken(), true);
      await deps.emma.assign(id, roomNumber);
    } catch (err) {
      live.delete(key);
      return fail(deps.texts.emmaFailed(err), deps.emma.isRefusal(err));
    }
    remember({ reservationId: id, room: roomNumber, closed: false });
    setRow(key, { kind: 'done', room: roomNumber });
    return 'assigned';
  }

  /** Looks up what EMMA really has, then tells our server. Returns the ids EMMA did not take over. */
  async function confirm(ids: string[]): Promise<string[]> {
    if (!ids.length) return [];
    deps.onAssigned(ids);
    let open = ids;
    for (const pause of [0, SETTLE_MS]) {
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
  async function tellServer(request: () => Promise<RoomPlanItem[]>): Promise<void> {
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
    const outcome = await put(id, suggestion.roomNumber);
    if (outcome === 'assigned') await confirm([id]);
    if (outcome === 'has-room') {
      deps.onAssigned([id]);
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
      await otherRoom(id, row.room);
      setRow(key, null);
    } catch (err) {
      setRow(key, { ...row, message: deps.texts.serverFailed(err) });
    }
  }

  async function otherRoom(id: string, refused: string): Promise<string | null> {
    const planned = items?.get(reservationKey(id))?.suggestion;
    if (planned && planned.roomNumber !== refused) return planned.roomNumber;
    const next = (await deps.server.shift(id, 'down')) ?? (await deps.server.shift(id, 'up'));
    await load(true);
    return next && next.roomNumber !== refused ? next.roomNumber : null;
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
    if (late.length) deps.onAssigned(late);
    const report = reportable(answers.filter((room) => !room.closed));
    if (report.length) await takePlan(() => deps.server.reportRooms(report)).catch(() => undefined);
    deps.onChange();
  }

  async function assignAll(onProgress: (progress: AssignAllProgress) => void): Promise<AssignAllResult> {
    if (allRunning) return { done: 0, failed: 0, total: 0 };
    allRunning = true;
    try {
      onProgress({ phase: 'checking', done: 0, total: 0 });
      // EMMA first, then a plan made from exactly these rooms.
      const arrivals = (await deps.emma.readArrivals()).map(remember);
      await takePlan(() => deps.server.reportRooms(reportable(arrivals)));

      const todo = [...items!.values()].flatMap((item) => {
        const key = reservationKey(item.reservationId);
        const known = live.get(key);
        if (!item.suggestion || known?.room || known?.closed || rows.get(key)?.kind === 'busy') return [];
        return [{ id: item.reservationId, room: item.suggestion.roomNumber }];
      });
      const total = todo.length;
      let finished = 0;
      onProgress({ phase: 'assigning', done: 0, total });
      const assigned: string[] = [];
      let settled = 0;
      await pool(todo, async ({ id, room }) => {
        const outcome = await put(id, room);
        if (outcome === 'assigned') assigned.push(id);
        if (outcome === 'has-room') settled += 1;
        finished += 1;
        onProgress({ phase: 'assigning', done: finished, total });
      });
      const lost = await confirm(assigned);
      settled += assigned.length - lost.length;

      // Second try, one after the other: another room where EMMA refused, the same one otherwise.
      const again: string[] = [];
      for (const { id } of todo) {
        const key = reservationKey(id);
        const row = rows.get(key);
        if (row?.kind !== 'error' || live.get(key)?.closed) continue;
        const room = row.refused ? await otherRoom(id, row.room).catch(() => null) : row.room;
        if (room && (await put(id, room)) !== 'failed') again.push(id);
      }
      if (again.length) settled += again.length - (await confirm(again)).length;
      return { done: settled, failed: total - settled, total };
    } finally {
      allRunning = false;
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
    counts(): { open: number; ready: number } {
      let open = 0;
      let ready = 0;
      for (const [key, item] of items ?? []) {
        if (rows.get(key)?.kind === 'done') continue;
        open += 1;
        if (item.suggestion?.readyNow) ready += 1;
      }
      return { open, ready };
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
