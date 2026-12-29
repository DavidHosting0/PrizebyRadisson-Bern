import { hotelLocalHour } from './night-audit-grace';
import { planRoomMoves, suggestAllRooms } from './room-suggestion-plan';
import { canonicalRoom, isPlaceholderGuestName, type RoomSuggestInput, type RoomSuggestRoom } from './room-suggestion';

/**
 * Rooms the server gives to arriving guests by itself.
 *
 * During the day a fixed share of the inspected rooms is always given out already, so early guests
 * find a room. When a better room gets ready, the guest is moved. As soon as everything is cleaned
 * and inspected, all arrivals get a room. A room given by a person is never changed, and neither is
 * the room of a guest who waits in the queue or is checked in: see {@link roomWriteBlock}.
 */
export const ROOM_AUTO_ASSIGN = {
  /** Hotel time: from the full hour until just before the full hour. */
  fromHour: 10,
  untilHour: 23,
  /** Share of the inspected rooms that is given out, in percent and rounded up. */
  sharePercent: 20,
  /** From here on everybody gets a room, even if a few rooms are still not finished. */
  everybodyFromHour: 18,
  /** A move has to be worth about one floor. */
  minGain: 9,
  /** Nobody is moved over and over again. A room that cannot be used any more does not count. */
  maxMoves: 5,
} as const;

/* ---------- What the website and the extension get to see ---------- */

export type RoomAutoRoomDto = {
  reservationId: string;
  guestName: string | null;
  roomType: string | null;
  nights: number | null;
  numPax: number | null;
  children: number;
  roomNumber: string;
  previousRoom: string | null;
  /** Since when the guest has this room. */
  assignedAt: string;
  roomStatus: string | null;
  stillOccupied: boolean;
  /** A person wants to keep this room, so it does not change any more. */
  kept: boolean;
  /** The guest waits at the desk, so the room does not change any more. */
  waiting: boolean;
  /** Not in EMMA: this is what the server would do. */
  preview: boolean;
};

export type RoomAutoProblem = {
  /** backup = EMMA backup mode, sync = reservations are out of date, emma = EMMA did not take rooms over. */
  code: 'backup' | 'sync' | 'emma';
  at: string;
};

export type RoomAutoDto = {
  enabled: boolean;
  /** Only shows what it would do and writes nothing to EMMA. */
  preview: boolean;
  figures: RoomAutoFigures & { withoutRoom: number };
  rooms: RoomAutoRoomDto[];
  problem: RoomAutoProblem | null;
};

/** One step of the live test with a single reservation. */
export type RoomAutoTestStep = {
  room: string;
  ok: boolean;
  /** What EMMA said when it did not take the room. */
  message: string | null;
};

/** Sent by every extension that knows about rooms given by the server. Older ones get no suggestions. */
export const PRIZE_PANEL_VERSION_HEADER = 'x-prize-panel-version';

/* ---------- May this reservation be written at all? ---------- */

/** One reservation as EMMA shows it this moment. */
export type EmmaRoomState = {
  reservationId: string;
  /** As people say it ("412"); null = no room. */
  room: string | null;
  /** Cancelled, declined, no-show or checked out. */
  closed: boolean;
  checkedIn: boolean;
  /** In EMMA's check-in queue: the guest stands at the desk. */
  waiting: boolean;
  /** Somebody marked the room in EMMA as "do not move". */
  noMove: boolean;
};

/** Lost / declined, no-show, cancelled. EMMA still lists them as arrivals. */
const CLOSED_STATUS = new Set(['04', '05', '06']);

function flag(value: unknown): boolean | null {
  if (value === true || value === false) return value;
  if (typeof value !== 'string') return null;
  const text = value.trim().toLowerCase();
  if (text === 'x' || text === 'true' || text === '1') return true;
  return text === '' || text === 'false' || text === '0' ? false : null;
}

/** Null when EMMA's answer does not clearly say whether the guest is checked in or waiting. */
export function emmaRoomState(row: Record<string, unknown>): EmmaRoomState | null {
  const reservationId = String(row.ReservationId ?? '').trim();
  const checkedIn = flag(row.CheckIn);
  const waiting = flag(row.CheckInQueue);
  if (!reservationId || !('RoomId' in row) || checkedIn === null || waiting === null) return null;
  const room = String(row.RoomId ?? '').trim();
  return {
    reservationId,
    room: /^0*$/.test(room) ? null : canonicalRoom(room),
    closed: CLOSED_STATUS.has(String(row.Status ?? '').trim()) || flag(row.CheckOut) === true,
    checkedIn,
    waiting,
    noMove: flag(row.NoMove) === true,
  };
}

export type RoomWriteBlock = 'unclear' | 'checked_in' | 'waiting' | 'closed' | 'has_room' | 'changed' | 'no_move';

/**
 * Why a room must not be written now, or null when it may. Asked with a fresh answer from EMMA right
 * before every single write, by the server and by the extension.
 *
 * `by: 'person'` is one click for one guest: it may give a waiting guest their first room.
 * `by: 'list'` is "assign all", `by: 'server'` the automatic assignment. Only the server may ever
 * replace a room, and only the one it gave itself (`own`).
 */
export function roomWriteBlock(
  state: EmmaRoomState | null,
  by: 'person' | 'list' | 'server',
  own: string | null = null,
): RoomWriteBlock | null {
  if (!state) return 'unclear';
  if (state.checkedIn) return 'checked_in';
  if (state.waiting && (state.room || by !== 'person')) return 'waiting';
  if (state.closed) return 'closed';
  if (by !== 'server') return state.room ? 'has_room' : null;
  if (state.room !== (own ? canonicalRoom(own) : null)) return 'changed';
  return state.room && state.noMove ? 'no_move' : null;
}

/* ---------- What to do now ---------- */

export type RoomAutoInput = Omit<RoomSuggestInput, 'reservationId' | 'mode'> & {
  /** Rooms the server gave and may still change. These guests have no `assignedRoom`. */
  movable: Record<string, { room: string; moves: number }>;
  /** Rooms the server gave that stay as they are (kept, card printed). They count for the share. */
  settled: number;
  /** Guests the server gives no room: waiting, or a person has taken over. */
  leaveAlone: ReadonlySet<string>;
  figures: RoomAutoFigures;
  /** Hotel hour, see {@link ROOM_AUTO_ASSIGN}. */
  hour: number;
};

export type RoomAutoStep = {
  reservationId: string;
  /** Room the guest leaves; null = the first one. */
  from: string | null;
  to: string;
  why: 'first' | 'better' | 'unusable';
};

export type RoomAutoFigures = {
  /** Inspected and nobody in it. */
  inspected: number;
  /** Rooms housekeeping still has to finish today. */
  unfinished: number;
};

/** `heldBack` = rooms kept empty today, `postponed` = rooms housekeeping cleans another day. */
export function roomAutoFigures(
  rooms: RoomSuggestRoom[],
  heldBack: ReadonlySet<string>,
  postponed: ReadonlySet<string>,
): RoomAutoFigures {
  let inspected = 0;
  let unfinished = 0;
  for (const room of rooms) {
    const number = canonicalRoom(room.roomNumber);
    if (room.status === 'OUT_OF_ORDER' || heldBack.has(number)) continue;
    if (room.occupiedNow && !room.departsToday) continue;
    if (room.status === 'INSPECTED' && !room.occupiedNow) inspected += 1;
    else if (!postponed.has(number)) unfinished += 1;
  }
  return { inspected, unfinished };
}

export function roomAutoHours(at = new Date()): { open: boolean; hour: number } {
  const hour = hotelLocalHour(at);
  return { open: hour >= ROOM_AUTO_ASSIGN.fromHour && hour < ROOM_AUTO_ASSIGN.untilHour, hour };
}

/** How many reservations have a room from the server at this moment. */
export function roomAutoTarget(figures: RoomAutoFigures, hour: number): number {
  if (figures.unfinished === 0 || hour >= ROOM_AUTO_ASSIGN.everybodyFromHour) return Infinity;
  return Math.ceil((figures.inspected * ROOM_AUTO_ASSIGN.sharePercent) / 100);
}

/**
 * The rooms to write to EMMA now, in this order: a step may use the room an earlier one left. Only
 * inspected, empty rooms are given out.
 */
export function roomAutoSteps(input: RoomAutoInput): RoomAutoStep[] {
  const { movable, leaveAlone, heldRooms = {} } = input;
  const byNumber = new Map(input.rooms.map((room) => [canonicalRoom(room.roomNumber), room]));
  const blocked = new Map(
    Object.entries(input.blockedRoomsByGuest ?? {}).map(([id, rooms]) => [id, new Set(rooms.map(canonicalRoom))]),
  );
  const known = new Set(input.guests.map((guest) => guest.reservationId));
  const now = new Map<string, string>();
  for (const [id, { room }] of Object.entries(movable)) if (known.has(id)) now.set(id, canonicalRoom(room));

  /** Rooms of everybody else. The server never moves these. */
  const others = new Map<string, string>();
  for (const guest of input.guests) {
    if (guest.assignedRoom) others.set(canonicalRoom(guest.assignedRoom), guest.reservationId);
  }
  for (const [id, room] of Object.entries(heldRooms)) others.set(canonicalRoom(room), id);

  /** Still good for the guest who has it. "Clean" is fine too: the inspection reaches EMMA a little later. */
  const usable = (id: string, number: string): boolean => {
    const room = byNumber.get(number);
    if (!room || (room.status !== 'INSPECTED' && room.status !== 'CLEAN')) return false;
    return !room.occupiedNow && !blocked.get(id)?.has(number) && (others.get(number) ?? id) === id;
  };
  const free = (id: string, number: string): boolean =>
    byNumber.get(number)?.status === 'INSPECTED' &&
    usable(id, number) &&
    ![...now].some(([other, room]) => other !== id && room === number);

  const steps: RoomAutoStep[] = [];
  const go = (id: string, to: string, why: RoomAutoStep['why']) => {
    steps.push({ reservationId: id, from: now.get(id) ?? null, to, why });
    now.set(id, to);
  };

  const target = roomAutoTarget(input.figures, input.hour);
  const held = new Map([...now].map(([id, number]) => [number, id]));
  const readyRooms = input.rooms.map((room) => {
    const number = canonicalRoom(room.roomNumber);
    const holder = held.get(number);
    const ready = holder ? usable(holder, number) : room.status === 'INSPECTED' && !room.occupiedNow;
    return ready ? room : { ...room, status: 'OUT_OF_ORDER' as const };
  });
  // By day a guest waits for the best room to be finished. In the evening only finished rooms count.
  const { suggestions, moves } = planRoomMoves(
    { ...input, rooms: target === Infinity ? readyRooms : input.rooms, mode: 'plan' },
    Object.fromEntries(now),
  );
  const planned = new Map(suggestions.map((row) => [row.reservationId, row.roomNumber]));

  /** The plan with nothing but finished rooms, for guests who cannot wait for the best one. */
  const planFromReady = (ids: ReadonlySet<string>) =>
    suggestAllRooms({
      ...input,
      mode: 'plan',
      rooms: readyRooms,
      guests: input.guests.map((guest) => {
        const room = now.get(guest.reservationId);
        return room && !ids.has(guest.reservationId) ? { ...guest, assignedRoom: room } : guest;
      }),
    });

  // Rooms that went wrong: dirty again, out of order, kept empty, or given to somebody else.
  const broken = new Set([...now].filter(([id, room]) => !usable(id, room)).map(([id]) => id));
  if (broken.size) {
    for (const id of broken) {
      const to = planned.get(id);
      if (to && free(id, to)) go(id, to, 'unusable');
    }
    const open = new Set([...broken].filter((id) => !steps.some((step) => step.reservationId === id)));
    if (open.size) {
      for (const row of planFromReady(open)) {
        if (open.has(row.reservationId) && free(row.reservationId, row.roomNumber)) {
          go(row.reservationId, row.roomNumber, 'unusable');
        }
      }
    }
  }

  // Better rooms. One guest leaves a room that the next one takes, so go round until nothing moves.
  const wanted = moves
    .filter(
      (move) =>
        !broken.has(move.reservationId) &&
        move.gain >= ROOM_AUTO_ASSIGN.minGain &&
        movable[move.reservationId]!.moves < ROOM_AUTO_ASSIGN.maxMoves,
    )
    .sort((a, b) => b.gain - a.gain);
  for (let moved = true; moved; ) {
    moved = false;
    for (const move of wanted) {
      if (now.get(move.reservationId) === move.to || !free(move.reservationId, move.to)) continue;
      go(move.reservationId, move.to, 'better');
      moved = true;
    }
  }

  // New ones, up to the share. First the guests whose planned room is ready: they need not move later.
  let given = now.size + input.settled;
  const open = input.guests.filter(
    (guest) =>
      !guest.assignedRoom &&
      !now.has(guest.reservationId) &&
      !leaveAlone.has(guest.reservationId) &&
      !guest.waiting &&
      (heldRooms[guest.reservationId] || !isPlaceholderGuestName(guest.guestName)),
  );
  const openIds = new Set(open.map((guest) => guest.reservationId));
  const give = (rows: Iterable<{ reservationId: string; roomNumber: string }>) => {
    for (const { reservationId, roomNumber } of rows) {
      if (given >= target) return;
      if (!openIds.has(reservationId) || !free(reservationId, canonicalRoom(roomNumber))) continue;
      go(reservationId, canonicalRoom(roomNumber), 'first');
      openIds.delete(reservationId);
      given += 1;
    }
  };
  give(Object.entries(heldRooms).map(([reservationId, roomNumber]) => ({ reservationId, roomNumber })));
  give(suggestions);
  if (given < target && openIds.size) give(planFromReady(new Set()));
  return steps;
}
