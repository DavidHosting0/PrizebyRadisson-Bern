import { floorFromRoomNumber } from './room-layout';
import { minCostAssignment } from './min-cost-assignment';
import {
  bookedRoomCategory,
  canonicalRoom,
  guestAvoidsBasement,
  guestBedCount,
  guestIsPremium,
  guestIsRepeat,
  guestIsVip,
  isPlaceholderGuestName,
  isThreePersonRoom,
  isWheelchairRoom,
  normalizeGuestName,
  physicalRoomCategory,
  wheelchairEligible,
  type RoomCategory,
  type RoomSuggestGuest,
  type RoomSuggestInput,
  type RoomSuggestion,
  type RoomSuggestReason,
  type RoomSuggestRoom,
  type RoomSuggestRoomStatus,
} from './room-suggestion';

/**
 * Room plan for today's arrivals.
 *
 * Every guest/room pair gets a price, and the plan is the cheapest combination for all guests
 * together, not guest by guest. The prices are far enough apart that the big rules always win:
 *
 *   1. everybody gets a room (VIPs and repeat guests first when rooms run out)
 *   2. the booked category, then a free upgrade, then the basement as the last way out
 *   3. three beds in a large room, wheelchair rooms only when nothing else is left
 *   4. as high up as possible: the top floor fills up first, then the one below. VIPs, repeat and
 *      premium guests and long stays come first, so stays of the same length share a floor
 *   5. floors where nobody stays tonight are not opened for a few guests: less walking for housekeeping
 *   6. finished rooms, rooms next to people of the same booking, and the room suggested before
 */
const PRICE = {
  unplaced: 1_000_000,
  unplacedVip: 40_000,
  unplacedRepeat: 30_000,
  unplacedPremium: 20_000,
  unplacedPerNight: 100,
  /** Corner or view booking in a standard room. */
  downgrade: 20_000,
  basement: 15_000,
  /** Standard booking in a corner or view room, and corner and view for each other. */
  otherCategory: 10_000,
  /** Regulars get the free upgrade when there is one to give. */
  upgradePerWeight: 100,
  tooSmall: 3_000,
  wheelchair: 2_000,
  /** One floor further down. */
  floor: 10,
  /** Using a floor where nobody else stays tonight: worth it from about five guests on. */
  newFloor: 45,
  /** A booking spread over one more floor. */
  groupFloor: 25,
  groupDistance: 0.3,
  /** Two people in one of the few large rooms. */
  largeRoom: 2,
  readiness: 1,
  /** The guest is standing at the desk. */
  waitingReadiness: 50,
  /** Bonus for the room suggested before. */
  keep: 8,
} as const;

/** Added to rooms of a floor the plan tries to leave empty. */
const CLOSED_FLOOR = 5_000;
const TOP_FLOOR = 6;
const VIEW_FLOOR = 7;
/** More guests than this on a floor always justify going there. */
const SMALL_FLOOR_LOAD = PRICE.newFloor / PRICE.floor;
const MAX_GROUP_SIZE = 30;
const EPSILON = 1e-6;

type Candidate = {
  roomNumber: string;
  number: number;
  floor: number;
  status: RoomSuggestRoomStatus;
  occupiedNow: boolean;
  departsToday: boolean;
  readyNow: boolean;
  category: RoomCategory;
  wheelchair: boolean;
  large: boolean;
  readiness: number;
};

type PlanGuest = {
  guest: RoomSuggestGuest;
  booked: RoomCategory;
  /** How much this guest counts for the high floors. */
  weight: number;
  beds: number;
  wheelchairOk: boolean;
  noBasement: boolean;
  /** Only finished rooms: the guest arrives now. */
  readyOnly: boolean;
  readinessPrice: number;
  blocked: Set<string>;
  previousRoom: string | null;
  groupKey: string | null;
};

type Board = {
  guests: PlanGuest[];
  rooms: Candidate[];
  taken: Set<string>;
  /** Floors with somebody staying tonight anyway. */
  usedFloors: Set<number>;
  /** Rooms that people of the same booking already have. */
  groupRooms: Map<string, Candidate[]>;
};

/** Index into board.rooms per guest, or -1. */
type Plan = number[];

export function suggestRoomForReservation(input: RoomSuggestInput): RoomSuggestion | null {
  return planRooms(input).find((row) => row.reservationId === input.reservationId) ?? null;
}

export function suggestAllRooms(input: Omit<RoomSuggestInput, 'reservationId'>): RoomSuggestion[] {
  return planRooms({ ...input, reservationId: '' });
}

/** The next free room one floor up or down that suits the guest as well as the current one. */
export function suggestAdjacentRoom(
  input: RoomSuggestInput,
  direction: 'up' | 'down',
): RoomSuggestion | null {
  const target = input.guests.find((row) => row.reservationId === input.reservationId);
  if (!target) return null;
  const plan = planRooms(input);
  const held = input.heldRooms?.[input.reservationId];
  const planned = plan.find((row) => row.reservationId === input.reservationId)?.roomNumber;
  const currentNumber = canonicalRoom(held || planned || '');
  if (!currentNumber) return null;

  const board = buildBoard({ ...input, guests: [{ ...target, assignedRoom: null }] }, [target.reservationId]);
  const guest = board.guests[0];
  const current = board.rooms.find((room) => room.roomNumber === currentNumber);
  if (!guest || !current) return null;

  const taken = new Set(plan.filter((row) => row.reservationId !== target.reservationId).map((row) => row.roomNumber));
  for (const other of input.guests) {
    if (other.reservationId !== target.reservationId && other.assignedRoom) {
      taken.add(canonicalRoom(other.assignedRoom));
    }
  }
  for (const [id, room] of Object.entries(input.heldRooms ?? {})) {
    if (id !== target.reservationId) taken.add(canonicalRoom(room));
  }

  const possible = board.rooms.filter(
    (room) =>
      (direction === 'up' ? room.floor > current.floor : room.floor < current.floor) &&
      !taken.has(room.roomNumber) &&
      Number.isFinite(pairPrice(guest, room)),
  );
  if (!possible.length) return null;
  const currentFit = fitPrice(guest, current);
  const equallyGood = possible.filter((room) => fitPrice(guest, room) <= currentFit);
  const pool = equallyGood.length ? equallyGood : possible;
  const floors = pool.map((room) => room.floor);
  const nextFloor = direction === 'up' ? Math.min(...floors) : Math.max(...floors);
  const room = pool
    .filter((item) => item.floor === nextFloor)
    .sort((a, b) => pairPrice(guest, a) - pairPrice(guest, b))[0];
  return room ? toSuggestion(guest, room, board, []) : null;
}

/** What the whole plan gains when a guest leaves the room they have for the one planned for them. */
export type RoomMove = { reservationId: string; from: string; to: string; gain: number };

/**
 * The plan for guests who may still move. `current` is the room each of them has now. A move that
 * empties a floor is worth something as well, so its gain can be positive for a lower room.
 */
export function planRoomMoves(
  input: Omit<RoomSuggestInput, 'reservationId'>,
  current: Record<string, string>,
): { suggestions: RoomSuggestion[]; moves: RoomMove[] } {
  const solved = solveRooms({
    ...input,
    reservationId: '',
    previousPlan: { ...input.previousPlan, ...current },
  });
  if (!solved) return { suggestions: [], moves: [] };
  const { board, plan } = solved;

  // The bonus for the room suggested before keeps the plan calm, but it is no reason to stay.
  const plain: Board = { ...board, guests: board.guests.map((guest) => ({ ...guest, previousRoom: null })) };
  const total = totalPrice(plain, plan);
  const moves = board.guests.flatMap((guest, index): RoomMove[] => {
    const reservationId = guest.guest.reservationId;
    const from = current[reservationId] ? canonicalRoom(current[reservationId]!) : null;
    const to = board.rooms[plan[index]!]?.roomNumber;
    if (!from || !to || from === to) return [];
    const stay = [...plan];
    stay[index] = board.rooms.findIndex((room) => room.roomNumber === from);
    const gain = stay[index]! < 0 ? Infinity : totalPrice(plain, stay) - total;
    return [{ reservationId, from, to, gain }];
  });
  return { suggestions: toSuggestions(board, plan), moves };
}

function planRooms(input: RoomSuggestInput): RoomSuggestion[] {
  const solved = solveRooms(input);
  return solved ? toSuggestions(solved.board, solved.plan) : [];
}

function solveRooms(input: RoomSuggestInput): { board: Board; plan: Plan } | null {
  const waitingForPlan = input.guests.filter((guest) => {
    if (effectiveRoom(guest, input)) return false;
    // "WEB GUEST" is a web booking that was never confirmed. It must not take a room from anybody.
    return guest.reservationId === input.reservationId || !isPlaceholderGuestName(guest.guestName);
  });
  const board = buildBoard(
    input,
    waitingForPlan.map((guest) => guest.reservationId),
  );
  if (!board.guests.length) return null;
  return { board, plan: keepGroupsTogether(board, leaveFloorsEmpty(board, solve(board, new Set()))) };
}

function toSuggestions(board: Board, plan: Plan): RoomSuggestion[] {
  return plan.flatMap((roomIndex, index) => {
    const room = board.rooms[roomIndex];
    return room ? [toSuggestion(board.guests[index]!, room, board, plan)] : [];
  });
}

function effectiveRoom(guest: RoomSuggestGuest, input: RoomSuggestInput): string | null {
  const room = guest.assignedRoom || input.heldRooms?.[guest.reservationId];
  return room ? canonicalRoom(room) : null;
}

function buildBoard(input: RoomSuggestInput, openIds: string[]): Board {
  const rooms = input.rooms
    .map(toCandidate)
    .filter((room): room is Candidate => room != null)
    .sort((a, b) => b.number - a.number);
  const byNumber = new Map(rooms.map((room) => [room.roomNumber, room]));
  const open = new Set(openIds);

  const taken = new Set<string>();
  const usedFloors = new Set<number>();
  const groupRooms = new Map<string, Candidate[]>();
  for (const room of rooms) {
    if (room.occupiedNow && !room.departsToday) usedFloors.add(room.floor);
  }
  for (const [id, room] of Object.entries(input.heldRooms ?? {})) {
    if (!open.has(id)) taken.add(canonicalRoom(room));
  }
  for (const guest of input.guests) {
    const number = effectiveRoom(guest, input);
    if (!number || open.has(guest.reservationId)) continue;
    taken.add(number);
    const room = byNumber.get(number);
    const key = groupKeyOf(guest);
    if (room && key) groupRooms.set(key, [...(groupRooms.get(key) ?? []), room]);
  }
  for (const number of taken) {
    const floor = floorFromRoomNumber(number);
    if (floor != null) usedFloors.add(floor);
  }

  const guests = input.guests
    .filter((guest) => open.has(guest.reservationId))
    .sort(byPriority)
    .map((guest) => toPlanGuest(guest, input));
  return { guests, rooms, taken, usedFloors, groupRooms };
}

function toCandidate(room: RoomSuggestRoom): Candidate | null {
  const roomNumber = canonicalRoom(room.roomNumber);
  const floor = floorFromRoomNumber(roomNumber);
  if (floor == null) return null;
  const occupiedNow = room.occupiedNow === true;
  const clean = room.status === 'CLEAN' || room.status === 'INSPECTED';
  return {
    roomNumber,
    number: parseInt(roomNumber, 10),
    floor,
    status: room.status,
    occupiedNow,
    departsToday: room.departsToday === true,
    readyNow: clean && !occupiedNow,
    category: physicalRoomCategory(roomNumber),
    wheelchair: isWheelchairRoom(roomNumber),
    large: isThreePersonRoom(roomNumber),
    readiness: occupiedNow ? 4 : { INSPECTED: 0, CLEAN: 1, IN_PROGRESS: 2, DIRTY: 3, OUT_OF_ORDER: 4 }[room.status],
  };
}

function toPlanGuest(guest: RoomSuggestGuest, input: RoomSuggestInput): PlanGuest {
  const previous = input.previousPlan?.[guest.reservationId];
  return {
    guest,
    booked: bookedRoomCategory(guest.roomType),
    weight: floorWeight(guest),
    beds: guestBedCount(guest),
    wheelchairOk: wheelchairEligible(guest),
    noBasement: guestAvoidsBasement(guest),
    readyOnly: input.mode === 'now' && guest.reservationId === input.reservationId,
    readinessPrice: guest.waiting ? PRICE.waitingReadiness : PRICE.readiness * (input.readinessWeight ?? 1),
    blocked: new Set((input.blockedRoomsByGuest?.[guest.reservationId] ?? []).map(canonicalRoom)),
    previousRoom: previous ? canonicalRoom(previous) : null,
    groupKey: groupKeyOf(guest),
  };
}

function groupKeyOf(guest: RoomSuggestGuest): string | null {
  return guest.groupKey?.trim() || null;
}

function claimTier(guest: RoomSuggestGuest): number {
  if (guestIsVip(guest)) return 0;
  if (guestIsRepeat(guest)) return 1;
  if (guestIsPremium(guest)) return 2;
  return 3;
}

function byPriority(a: RoomSuggestGuest, b: RoomSuggestGuest): number {
  return (
    claimTier(a) - claimTier(b) ||
    (b.nights ?? 1) - (a.nights ?? 1) ||
    normalizeGuestName(a.guestName ?? '').localeCompare(normalizeGuestName(b.guestName ?? '')) ||
    a.reservationId.localeCompare(b.reservationId)
  );
}

function floorWeight(guest: RoomSuggestGuest): number {
  const nights = guest.nights ?? 1;
  const byStay = nights >= 5 ? 1.6 : nights >= 3 ? 1.4 : nights === 2 ? 1.2 : 1;
  const byGuest = [3, 2.2, 2, 0][claimTier(guest)]!;
  return Math.max(byStay, byGuest) + Math.min(nights, 14) * 0.005;
}

/** The part of the price that says how well the room suits the guest, without floor and cleaning. */
function fitPrice(guest: PlanGuest, room: Candidate): number {
  let price = 0;
  if (room.category !== guest.booked) {
    if (room.category === 'standard') price += PRICE.downgrade;
    else price += PRICE.otherCategory - guest.weight * PRICE.upgradePerWeight;
  }
  if (room.floor < 0) price += PRICE.basement;
  if (room.wheelchair) price += PRICE.wheelchair;
  if (guest.beds >= 3 && !room.large) price += PRICE.tooSmall;
  return price;
}

/** Price of a guest in a room; Infinity when the room is out of the question. */
function pairPrice(guest: PlanGuest, room: Candidate): number {
  if (room.status === 'OUT_OF_ORDER') return Infinity;
  if (room.occupiedNow && !room.departsToday) return Infinity;
  if (guest.blocked.has(room.roomNumber)) return Infinity;
  if (guest.readyOnly && !room.readyNow) return Infinity;
  if (room.wheelchair && !guest.wheelchairOk) return Infinity;
  if (room.floor < 0 && guest.noBasement) return Infinity;

  let price = fitPrice(guest, room);
  price += Math.max(0, TOP_FLOOR - room.floor) * PRICE.floor * guest.weight;
  if (room.large && guest.beds < 3) price += PRICE.largeRoom;
  price += room.readiness * guest.readinessPrice;
  price += numberPrice(guest, room);
  if (guest.previousRoom === room.roomNumber) price -= PRICE.keep;
  return price;
}

/** Tie-break inside a floor: high numbers first, regulars in the middle of the view floor. */
function numberPrice(guest: PlanGuest, room: Candidate): number {
  const suffix = room.number % 100;
  if (room.floor === VIEW_FLOOR && (guestIsRepeat(guest.guest) || guestIsPremium(guest.guest)) && !guestIsVip(guest.guest)) {
    return (suffix >= 8 && suffix <= 12 ? 0 : 1) + Math.abs(suffix - 10) * 0.02;
  }
  return (24 - suffix) * 0.01;
}

function unplacedPrice(guest: PlanGuest): number {
  const extra = [PRICE.unplacedVip, PRICE.unplacedRepeat, PRICE.unplacedPremium, 0][claimTier(guest.guest)]!;
  return PRICE.unplaced + extra + Math.min(guest.guest.nights ?? 1, 30) * PRICE.unplacedPerNight;
}

function solve(board: Board, closedFloors: Set<number>): Plan {
  const free = board.rooms
    .map((room, index) => ({ room, index }))
    .filter(({ room }) => !board.taken.has(room.roomNumber));
  const cost = board.guests.map((guest, row) => {
    const line = free.map(
      ({ room }) => pairPrice(guest, room) + (closedFloors.has(room.floor) ? CLOSED_FLOOR : 0),
    );
    // One "no room" column per guest, so a full hotel still has a solution.
    for (let i = 0; i < board.guests.length; i++) line.push(i === row ? unplacedPrice(guest) : Infinity);
    return line;
  });
  return minCostAssignment(cost).map((column) => free[column]?.index ?? -1);
}

function openedFloors(board: Board, plan: Plan): Map<number, number> {
  const count = new Map<number, number>();
  for (const index of plan) {
    const floor = board.rooms[index]?.floor;
    if (floor == null || board.usedFloors.has(floor)) continue;
    count.set(floor, (count.get(floor) ?? 0) + 1);
  }
  return count;
}

function planPrice(board: Board, plan: Plan): number {
  let price = openedFloors(board, plan).size * PRICE.newFloor;
  plan.forEach((roomIndex, index) => {
    const guest = board.guests[index]!;
    const room = board.rooms[roomIndex];
    price += room ? pairPrice(guest, room) : unplacedPrice(guest);
  });
  return price;
}

function totalPrice(board: Board, plan: Plan): number {
  const groups = new Map([...board.groupRooms].map(([key, rooms]) => [key, [...rooms]]));
  plan.forEach((roomIndex, index) => {
    const key = board.guests[index]!.groupKey;
    const room = board.rooms[roomIndex];
    if (key && room) groups.set(key, [...(groups.get(key) ?? []), room]);
  });
  let price = planPrice(board, plan);
  for (const rooms of groups.values()) if (rooms.length <= MAX_GROUP_SIZE) price += groupPrice(rooms);
  return price;
}

/** Drops floors that would be opened for only a few guests, as long as they fit well elsewhere. */
function leaveFloorsEmpty(board: Board, start: Plan): Plan {
  let best = start;
  let bestPrice = planPrice(board, best);
  const floors = [...new Set(board.rooms.map((room) => room.floor))];
  for (;;) {
    const opened = openedFloors(board, best);
    const small = [...opened]
      .filter(([, guests]) => guests <= SMALL_FLOOR_LOAD)
      .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    let improved = false;
    for (const [floor] of small) {
      // The few guests move to floors that are in use anyway, not to yet another empty one.
      const closed = floors.filter((item) => item === floor || !(board.usedFloors.has(item) || opened.has(item)));
      const attempt = solve(board, new Set(closed));
      const price = planPrice(board, attempt);
      if (price >= bestPrice - EPSILON) continue;
      best = attempt;
      bestPrice = price;
      improved = true;
      break;
    }
    if (!improved) return best;
  }
}

function groupPrice(rooms: Candidate[]): number {
  if (rooms.length < 2) return 0;
  const byFloor = new Map<number, number[]>();
  for (const room of rooms) byFloor.set(room.floor, [...(byFloor.get(room.floor) ?? []), room.number]);
  let price = (byFloor.size - 1) * PRICE.groupFloor;
  for (const numbers of byFloor.values()) {
    price += Math.min(Math.max(...numbers) - Math.min(...numbers), 24) * PRICE.groupDistance;
  }
  return price;
}

/** Moves and swaps single rooms so that reservations of one booking get close to each other. */
function keepGroupsTogether(board: Board, start: Plan): Plan {
  const members = new Map<string, number[]>();
  board.guests.forEach((guest, index) => {
    if (guest.groupKey) members.set(guest.groupKey, [...(members.get(guest.groupKey) ?? []), index]);
  });
  for (const [key, list] of members) {
    const size = list.length + (board.groupRooms.get(key)?.length ?? 0);
    if (size < 2 || size > MAX_GROUP_SIZE) members.delete(key);
  }
  if (!members.size) return start;

  const plan = [...start];
  const ownerOf = new Map<number, number>();
  plan.forEach((room, guest) => {
    if (room >= 0) ownerOf.set(room, guest);
  });
  const priceOfGroup = (key: string | null): number => {
    const list = key ? members.get(key) : undefined;
    if (!key || !list) return 0;
    const rooms = list.map((index) => board.rooms[plan[index]!]).filter((room): room is Candidate => room != null);
    return groupPrice([...rooms, ...(board.groupRooms.get(key) ?? [])]);
  };
  const place = (guest: number, room: number) => {
    plan[guest] = room;
    ownerOf.set(room, guest);
  };

  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (const index of [...members.values()].flat()) {
      const from = plan[index]!;
      if (from < 0) continue;
      const guest = board.guests[index]!;
      let bestGain = EPSILON;
      let bestRoom = -1;
      for (let to = 0; to < board.rooms.length; to++) {
        if (to === from || board.taken.has(board.rooms[to]!.roomNumber)) continue;
        const own = pairPrice(guest, board.rooms[to]!);
        if (!Number.isFinite(own)) continue;
        const other = ownerOf.get(to);
        const otherGuest = other == null ? null : board.guests[other]!;
        const swapped = otherGuest ? pairPrice(otherGuest, board.rooms[from]!) : 0;
        if (!Number.isFinite(swapped)) continue;

        const keys = new Set([guest.groupKey, otherGuest?.groupKey ?? null]);
        const groupsNow = [...keys].reduce((sum, key) => sum + priceOfGroup(key), 0);
        const floorsNow = openedFloors(board, plan).size;
        plan[index] = to;
        if (other != null) plan[other] = from;
        const groupsThen = [...keys].reduce((sum, key) => sum + priceOfGroup(key), 0);
        const floorsThen = openedFloors(board, plan).size;
        plan[index] = from;
        if (other != null) plan[other] = to;

        const pairsNow =
          pairPrice(guest, board.rooms[from]!) + (otherGuest ? pairPrice(otherGuest, board.rooms[to]!) : 0);
        const gain =
          pairsNow - own - swapped + groupsNow - groupsThen + (floorsNow - floorsThen) * PRICE.newFloor;
        if (gain > bestGain) {
          bestGain = gain;
          bestRoom = to;
        }
      }
      if (bestRoom < 0) continue;
      const other = ownerOf.get(bestRoom);
      ownerOf.delete(from);
      place(index, bestRoom);
      if (other != null) place(other, from);
      changed = true;
    }
    if (!changed) break;
  }
  return plan;
}

function toSuggestion(guest: PlanGuest, room: Candidate, board: Board, plan: Plan): RoomSuggestion {
  return {
    reservationId: guest.guest.reservationId,
    roomNumber: room.roomNumber,
    floor: room.floor,
    category: room.category,
    bookedCategory: guest.booked,
    readyNow: room.readyNow,
    roomStatus: room.status,
    stillOccupied: room.occupiedNow,
    reasons: reasonsFor(guest, room, board, plan),
  };
}

/** From here on a stay is called long. */
const LONG_STAY_NIGHTS = 5;

function reasonsFor(guest: PlanGuest, room: Candidate, board: Board, plan: Plan): RoomSuggestReason[] {
  const reasons: RoomSuggestReason[] = [];
  const person = guest.guest;
  if (guestIsVip(person)) reasons.push('vip');
  else if (guestIsPremium(person)) reasons.push('premium');
  if (guestIsRepeat(person)) reasons.push('repeat');
  if (!reasons.length) {
    const nights = person.nights ?? 1;
    if (nights <= 1) reasons.push('one_night');
    else if (nights >= LONG_STAY_NIGHTS) reasons.push('long_stay');
  }
  if (guest.noBasement) reasons.push('no_basement');
  if (person.waiting) reasons.push('waiting');

  if (room.category !== guest.booked) {
    const bookedRooms = board.rooms.filter(
      (item) =>
        item.category === guest.booked &&
        item.floor >= 0 &&
        !board.taken.has(item.roomNumber) &&
        Number.isFinite(pairPrice({ ...guest, readyOnly: false }, item)),
    );
    if (guest.readyOnly && bookedRooms.length && !bookedRooms.some((item) => item.readyNow)) {
      reasons.push('category_not_ready');
    } else if (guest.booked === 'view') reasons.push('overbook_view');
    else if (guest.booked === 'corner') reasons.push('overbook_corner');
    else reasons.push('overbook_standard');
  }
  if (guest.beds >= 3 && room.large) reasons.push('three_pax');
  if (!room.readyNow) reasons.push('not_ready');
  if (room.wheelchair) reasons.push('wheelchair');
  if (room.floor < 0) reasons.push('basement_last');

  const others = plan.flatMap((roomIndex, index) => {
    const item = board.rooms[roomIndex];
    return item && item.roomNumber !== room.roomNumber ? [{ room: item, group: board.guests[index]!.groupKey }] : [];
  });
  if (guest.groupKey) {
    const mates = [
      ...(board.groupRooms.get(guest.groupKey) ?? []),
      ...others.filter((item) => item.group === guest.groupKey).map((item) => item.room),
    ];
    if (mates.some((item) => item.floor === room.floor)) reasons.push('group');
  }
  if (room.floor === 5 || room.floor === TOP_FLOOR) reasons.push('high_floor');
  else if (room.floor >= 0 && room.floor < 5) {
    const neighbours = others.filter((item) => item.room.floor === room.floor);
    if (board.usedFloors.has(room.floor) || neighbours.length >= 2) reasons.push('fills_floor');
  }
  return reasons;
}
