import { hotelLocalHour } from './night-audit-grace';
import { floorFromRoomNumber } from './room-layout';
import { suggestAllRooms } from './room-suggestion-plan';
import {
  bookedRoomCategory,
  canonicalRoom,
  categoryAllowed,
  guestBedCount,
  isPlaceholderGuestName,
  isThreePersonRoom,
  isWheelchairRoom,
  physicalRoomCategory,
  type RoomCategoryRule,
  type RoomSuggestInput,
  type RoomSuggestion,
  type RoomSuggestRoom,
} from './room-suggestion';

/**
 * Rooms the server gives to arriving guests by itself.
 *
 * A guest who has a room keeps it. So during the day only rooms are given out that are final: the
 * plan is made for all arrivals and all rooms of the day, also the ones still being cleaned, and a
 * guest gets a room as soon as exactly this room is inspected. The highest floors are filled first,
 * and never more than a fixed share of the inspected rooms is given out. As soon as everything is
 * cleaned and inspected, all arrivals get a room.
 *
 * Another room is given only when the guest cannot use theirs, see {@link RoomProblem}. A room given
 * by a person is never changed, and neither is the room of a guest who waits in the queue or is
 * checked in: see {@link roomWriteBlock}.
 *
 * Who booked a corner room or the 7th floor gets exactly that. Until such a room is ready the guest
 * waits, and when none is left a person decides.
 */
export const ROOM_AUTO_ASSIGN = {
  /** Hotel time: from the full hour until just before the full hour. */
  fromHour: 10,
  untilHour: 23,
  /** At most this share of the inspected rooms is given out, in percent and rounded up. */
  sharePercent: 20,
  /** From here on everybody gets a room, even if a few rooms are still not finished. */
  everybodyFromHour: 18,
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
};

export type RoomAutoProblem = {
  /** backup = EMMA backup mode, sync = reservations are out of date, emma = EMMA did not take rooms over. */
  code: 'backup' | 'sync' | 'emma';
  at: string;
};

export type RoomAutoDto = {
  enabled: boolean;
  figures: RoomAutoFigures & { withoutRoom: number };
  rooms: RoomAutoRoomDto[];
  problem: RoomAutoProblem | null;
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

export type RoomAutoInput = Omit<RoomSuggestInput, 'reservationId' | 'mode' | 'categoryRule'> & {
  /** Rooms the server gave and may replace when they cannot be used. These guests have no `assignedRoom`. */
  own: Record<string, string>;
  /** Rooms the server gave that stay in any case (kept, card printed). They count for the share. */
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
  /** Why the guest cannot stay in `from`. */
  problem: RoomProblem | null;
};

/**
 * Why a guest cannot use the room they have: not finished today, somebody in it, out of order, kept
 * free or refused by EMMA, given to somebody else, or not what the guest has booked.
 */
export type RoomProblem = 'unfinished' | 'occupied' | 'out_of_order' | 'blocked' | 'taken' | 'category';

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

/** How many reservations may have a room from the server at this moment. */
export function roomAutoTarget(figures: RoomAutoFigures, hour: number): number {
  if (figures.unfinished === 0 || hour >= ROOM_AUTO_ASSIGN.everybodyFromHour) return Infinity;
  return share(figures.inspected);
}

function share(rooms: number): number {
  return Math.ceil((rooms * ROOM_AUTO_ASSIGN.sharePercent) / 100);
}

/** The rooms to write to EMMA now. Only inspected, empty rooms are given out. */
export function roomAutoSteps(input: RoomAutoInput): RoomAutoStep[] {
  const { heldRooms = {} } = input;
  const target = roomAutoTarget(input.figures, input.hour);
  const byDay = target !== Infinity;

  const roomOf = new Map(input.rooms.map((room) => [canonicalRoom(room.roomNumber), room]));
  const guestOf = new Map(input.guests.map((guest) => [guest.reservationId, guest]));
  const blocked = new Map(
    Object.entries(input.blockedRoomsByGuest ?? {}).map(([id, rooms]) => [id, new Set(rooms.map(canonicalRoom))]),
  );
  /** Rooms of everybody else. The server never moves these. */
  const others = new Map<string, string>();
  for (const guest of input.guests) {
    if (guest.assignedRoom) others.set(canonicalRoom(guest.assignedRoom), guest.reservationId);
  }
  for (const [id, room] of Object.entries(heldRooms)) others.set(canonicalRoom(room), id);
  /** Rooms the server gave, the ones of this run included. */
  const own = new Map<string, string>();
  for (const [id, room] of Object.entries(input.own)) if (guestOf.has(id)) own.set(id, canonicalRoom(room));

  const problemOf = (id: string, number: string): RoomProblem | null => {
    const room = roomOf.get(number);
    if (!room || room.status === 'OUT_OF_ORDER') return 'out_of_order';
    if (room.occupiedNow) return 'occupied';
    if ((others.get(number) ?? id) !== id) return 'taken';
    if (blocked.get(id)?.has(number)) return 'blocked';
    // Dirty again? By day it gets cleaned again. "Clean" is fine, the inspection reaches EMMA a little later.
    const finished = room.status === 'INSPECTED' || room.status === 'CLEAN';
    return finished || byDay ? null : 'unfinished';
  };
  const broken = new Map<string, RoomProblem>();
  for (const [id, room] of own) {
    const booked = bookedRoomCategory(guestOf.get(id)!.roomType);
    const problem = categoryAllowed('atLeast', booked, physicalRoomCategory(room)) ? problemOf(id, room) : 'category';
    if (problem) broken.set(id, problem);
  }

  const open = new Set(
    input.guests
      .filter(
        (guest) =>
          !guest.assignedRoom &&
          !own.has(guest.reservationId) &&
          !input.leaveAlone.has(guest.reservationId) &&
          !guest.waiting &&
          (heldRooms[guest.reservationId] || !isPlaceholderGuestName(guest.guestName)),
      )
      .map((guest) => guest.reservationId),
  );

  const steps: RoomAutoStep[] = [];
  const give = (reservationId: string, roomNumber: string) => {
    const to = canonicalRoom(roomNumber);
    const from = own.get(reservationId) ?? null;
    const problem = broken.get(reservationId) ?? null;
    if (from ? !problem : !open.has(reservationId) || own.size + input.settled >= target) return;
    const room = roomOf.get(to);
    if (room?.status !== 'INSPECTED' || problemOf(reservationId, to) || [...own.values()].includes(to)) return;
    steps.push({ reservationId, from, to, problem });
    own.set(reservationId, to);
    broken.delete(reservationId);
  };
  const plan = (rooms: RoomSuggestRoom[], categoryRule: RoomCategoryRule) =>
    suggestAllRooms({
      ...input,
      mode: 'plan',
      categoryRule,
      rooms,
      guests: input.guests.map((guest) => {
        const room = broken.has(guest.reservationId) ? null : own.get(guest.reservationId);
        return room ? { ...guest, assignedRoom: room } : guest;
      }),
    });
  const ready = input.rooms.map((room) =>
    room.status === 'INSPECTED' && !room.occupiedNow ? room : { ...room, status: 'OUT_OF_ORDER' as const },
  );

  // First the rooms a person has picked.
  for (const [id, room] of Object.entries(heldRooms)) give(id, room);

  if (!byDay) {
    for (const row of plan(ready, 'atLeast')) give(row.reservationId, row.roomNumber);
    return steps;
  }

  if (broken.size) {
    for (const row of plan(ready, 'exact')) if (own.has(row.reservationId)) give(row.reservationId, row.roomNumber);
    broken.clear();
  }
  // Upgrades and rooms that are only the last way out wait until everything is finished.
  const isGoodFit = (row: RoomSuggestion) =>
    row.category === row.bookedCategory &&
    row.floor! >= 0 &&
    !isWheelchairRoom(row.roomNumber) &&
    (isThreePersonRoom(row.roomNumber) || guestBedCount(guestOf.get(row.reservationId)!) < 3);
  const rows = plan(input.rooms, 'atLeast');
  const floors = dayFloors(rows, own, input.figures);
  for (const row of rows.filter(isGoodFit).sort((a, b) => b.floor! - a.floor!)) {
    if (row.category === 'view' || floors.has(row.floor!)) give(row.reservationId, row.roomNumber);
  }
  return steps;
}

/**
 * Floors on which rooms are given out during the day: from the top down, as many as the share needs
 * at the end of the day. So these floors fill up, and the rooms do not lie all over the house. The
 * 7th floor does not count, only who booked it gets there.
 */
function dayFloors(plan: RoomSuggestion[], own: Map<string, string>, figures: RoomAutoFigures): Set<number> {
  const guests = new Map<number, number>();
  for (const room of [...plan.map((row) => row.roomNumber), ...own.values()]) {
    const floor = floorFromRoomNumber(room);
    if (floor != null && physicalRoomCategory(room) !== 'view') guests.set(floor, (guests.get(floor) ?? 0) + 1);
  }
  const floors = new Set<number>();
  let missing = share(figures.inspected + figures.unfinished);
  for (const floor of [...guests.keys()].sort((a, b) => b - a)) {
    if (missing <= 0) break;
    floors.add(floor);
    missing -= guests.get(floor)!;
  }
  return floors;
}
