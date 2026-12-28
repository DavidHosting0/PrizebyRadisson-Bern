import { allHotelRoomNumbers, compareRoomNumbers, floorFromRoomNumber } from './room-layout';

/** Rooms or whole floors that must stay empty for a while: nobody is given a room there. */
export type RoomHoldPeriod = {
  /** First day the rooms must be empty, YYYY-MM-DD. */
  fromDate: string;
  /** Last day the rooms must be empty, YYYY-MM-DD. */
  toDate: string;
  /** Guests may still check out on the first day. */
  allowDepartureOnFirstDay: boolean;
};

export type RoomHoldRooms = {
  floors: number[];
  roomNumbers: string[];
};

export type RoomHoldDto = RoomHoldPeriod &
  RoomHoldRooms & {
    id: string;
    note: string | null;
    createdBy: { id: string; name: string } | null;
    createdAt: string;
  };

export type RoomHoldInput = RoomHoldPeriod & RoomHoldRooms & { note?: string | null };

/** A guest who already has one of the rooms and would still be there during the hold. */
export type RoomHoldConflictDto = {
  reservationId: string;
  roomNumber: string;
  guestName: string | null;
  arrivalDate: string;
  departureDate: string;
  inHouse: boolean;
};

export const ROOM_HOLD_FLOORS: readonly number[] = [7, 6, 5, 4, 3, 2, 1, 0, -1];

const ROOMS_BY_FLOOR = new Map<number, string[]>();
for (const roomNumber of allHotelRoomNumbers()) {
  const floor = floorFromRoomNumber(roomNumber);
  if (floor == null) continue;
  ROOMS_BY_FLOOR.set(floor, [...(ROOMS_BY_FLOOR.get(floor) ?? []), roomNumber]);
}

export function roomNumbersOnFloor(floor: number): string[] {
  return ROOMS_BY_FLOOR.get(floor) ?? [];
}

/** Every room the hold covers, floors opened up, each once and in order. */
export function roomsOfHold(hold: RoomHoldRooms): string[] {
  const rooms = new Set<string>();
  for (const floor of hold.floors) for (const room of roomNumbersOnFloor(floor)) rooms.add(room);
  for (const room of hold.roomNumbers) {
    const number = parseInt(room, 10);
    if (Number.isFinite(number)) rooms.add(String(number));
  }
  return [...rooms].sort(compareRoomNumbers);
}

/**
 * True when a guest with these dates would be in the room during the hold. Someone who only leaves
 * during the hold counts as well: the room has to be empty from the first day on.
 */
export function stayTouchesHold(
  stay: { arrivalDate: string; departureDate: string },
  hold: RoomHoldPeriod,
): boolean {
  if (stay.arrivalDate > hold.toDate) return false;
  return hold.allowDepartureOnFirstDay
    ? stay.departureDate > hold.fromDate
    : stay.departureDate >= hold.fromDate;
}

/** Rooms a guest with these dates must not get. */
export function roomsHeldForStay(
  stay: { arrivalDate: string; departureDate: string },
  holds: ReadonlyArray<RoomHoldPeriod & RoomHoldRooms>,
): string[] {
  const rooms = new Set<string>();
  for (const hold of holds) {
    if (!stayTouchesHold(stay, hold)) continue;
    for (const room of roomsOfHold(hold)) rooms.add(room);
  }
  return [...rooms].sort(compareRoomNumbers);
}

function addDaysIso(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Latest departure of a guest who may still get one of the rooms before the hold. */
export function lastDepartureBeforeHold(hold: RoomHoldPeriod): string {
  return hold.allowDepartureOnFirstDay ? hold.fromDate : addDaysIso(hold.fromDate, -1);
}

/** First day the rooms are given out again. */
export function roomsFreeAgainOn(hold: Pick<RoomHoldPeriod, 'toDate'>): string {
  return addDaysIso(hold.toDate, 1);
}
