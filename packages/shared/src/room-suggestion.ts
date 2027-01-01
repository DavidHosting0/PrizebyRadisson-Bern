import { floorFromRoomNumber } from './room-layout';
import { isEastAsianName } from './east-asian-name';

export { isEastAsianName };

export const CORNER_ROOM_NUMBERS = [
  '29',
  '30',
  '109',
  '110',
  '209',
  '210',
  '309',
  '310',
  '409',
  '410',
  '509',
  '510',
  '609',
  '610',
] as const;

export const WHEELCHAIR_ROOM_NUMBERS = ['21', '101', '201', '301', '401', '501', '601', '701'] as const;

export type RoomCategory = 'standard' | 'corner' | 'view';

export type RoomSuggestMode = 'plan' | 'now';

/**
 * How strictly the booked category counts.
 *
 * `prefer`: any other room is only the last way out. For suggestions, where a person decides.
 * `atLeast`: who booked a corner room or the 7th floor gets nothing else. Others may be upgraded.
 * `exact`: nobody gets another category.
 */
export type RoomCategoryRule = 'prefer' | 'atLeast' | 'exact';

export type RoomSuggestReason =
  | 'vip'
  | 'premium'
  | 'repeat'
  | 'one_night'
  | 'long_stay'
  | 'three_pax'
  | 'no_basement'
  | 'not_ready'
  | 'category_not_ready'
  | 'overbook_view'
  | 'overbook_corner'
  | 'overbook_standard'
  | 'wheelchair'
  | 'high_floor'
  | 'fills_floor'
  | 'group'
  | 'waiting'
  | 'basement_last';

export type RoomSuggestGuest = {
  reservationId: string;
  guestName: string | null;
  roomType: string | null;
  nights: number | null;
  /** Adults only, as EMMA counts them. */
  numPax: number | null;
  /** Children from 6 to 12: they need a bed of their own. */
  children?: number | null;
  /** Children up to 5: no bed, but no wheelchair room either. */
  babies?: number | null;
  vipDesc: string | null;
  tier: string | null;
  country: string | null;
  previousStays: number;
  assignedRoom: string | null;
  /** Same value for reservations that belong together, so their rooms end up close to each other. */
  groupKey?: string | null;
  /** The guest is already at the hotel and waits for the room (EMMA check-in queue). */
  waiting?: boolean;
};

export type RoomSuggestRoomStatus = 'OUT_OF_ORDER' | 'DIRTY' | 'IN_PROGRESS' | 'CLEAN' | 'INSPECTED';

export type RoomSuggestRoom = {
  roomNumber: string;
  status: RoomSuggestRoomStatus;
  occupiedNow?: boolean;
  departsToday?: boolean;
};

export type RoomSuggestInput = {
  mode: RoomSuggestMode;
  reservationId: string;
  guests: RoomSuggestGuest[];
  rooms: RoomSuggestRoom[];
  /** Room numbers that overlap this guest's stay (same-day turnover is not a block). */
  blockedRoomsByGuest?: Record<string, string[]>;
  /** Accepted in the extension before EMMA sync: reservationId → room number. */
  heldRooms?: Record<string, string>;
  /** Room suggested last time: kept unless another room is clearly better, so the plan does not jump. */
  previousPlan?: Record<string, string>;
  /** How much a finished room counts against a higher floor (1 = only a tie-break). */
  readinessWeight?: number;
  /** Default: `prefer`. */
  categoryRule?: RoomCategoryRule;
};

export type RoomSuggestion = {
  reservationId: string;
  roomNumber: string;
  floor: number | null;
  category: RoomCategory;
  bookedCategory: RoomCategory;
  readyNow: boolean;
  /** Housekeeping state of the suggested room. Anreise jetzt is for everything except inspected. */
  roomStatus?: RoomSuggestRoomStatus;
  /** The guest of last night has not checked out yet. */
  stillOccupied?: boolean;
  reasons: RoomSuggestReason[];
};

const CORNER = new Set<string>(CORNER_ROOM_NUMBERS);
const WHEELCHAIR = new Set<string>(WHEELCHAIR_ROOM_NUMBERS);

const VIEW_FLOOR_ROOMS: string[] = [];
for (let n = 702; n <= 718; n++) VIEW_FLOOR_ROOMS.push(String(n));
const VIEW = new Set<string>(VIEW_FLOOR_ROOMS);

export function normalizeGuestName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** EMMA placeholder until the booking has a real guest name. */
const PLACEHOLDER_GUEST_NAMES = new Set(['web guest']);

export function isPlaceholderGuestName(name: string | null | undefined): boolean {
  if (!name) return false;
  return PLACEHOLDER_GUEST_NAMES.has(normalizeGuestName(name));
}

/** Name key for repeat-guest matching. Placeholders match nobody. */
export function repeatGuestNameKey(name: string | null | undefined): string {
  if (!name || isPlaceholderGuestName(name)) return '';
  return normalizeGuestName(name);
}

export function bookedRoomCategory(roomType: string | null | undefined): RoomCategory {
  const compact = (roomType ?? '').replace(/-/g, '').toUpperCase();
  if (compact.includes('PCMFCR')) return 'corner';
  if (compact.includes('PCMFVP')) return 'view';
  return 'standard';
}

export function physicalRoomCategory(roomNumber: string): RoomCategory {
  const n = canonicalRoom(roomNumber);
  if (CORNER.has(n)) return 'corner';
  if (VIEW.has(n)) return 'view';
  return 'standard';
}

/** False when the rule keeps a guest who booked `booked` out of a room of the category `room`. */
export function categoryAllowed(rule: RoomCategoryRule, booked: RoomCategory, room: RoomCategory): boolean {
  if (booked === room || rule === 'prefer') return true;
  return rule === 'atLeast' && booked === 'standard';
}

export function isWheelchairRoom(roomNumber: string): boolean {
  return WHEELCHAIR.has(canonicalRoom(roomNumber));
}

/** Larger rooms for 3 guests: suffix 08/12 on floors 0–7. Basement 8 and 12 are not larger. */
export function isThreePersonRoom(roomNumber: string): boolean {
  const n = canonicalRoom(roomNumber);
  const floor = floorFromRoomNumber(n);
  if (floor == null || floor < 0 || floor > 7) return false;
  const num = parseInt(n, 10);
  if (!Number.isFinite(num)) return false;
  const suffix = num % 100;
  return suffix === 8 || suffix === 12;
}

export function isChinaJapanOrKorea(value: string | null | undefined): boolean {
  if (!value) return false;
  const n = value.trim().toUpperCase().replace(/\s+/g, ' ');
  if (
    [
      'CN', 'CHN', 'PRC', 'JP', 'JPN', 'KR', 'KOR', 'TW', 'TWN', 'HK', 'HKG', 'MO', 'MAC',
      'CHINA', 'JAPAN', 'KOREA', 'SOUTH KOREA', 'NORTH KOREA', 'SÜDKOREA', 'TAIWAN',
      'HONG KONG', 'HONGKONG', 'MACAU', 'MACAO', 'CHINESE', 'JAPANESE', 'KOREAN',
    ].includes(n)
  ) {
    return true;
  }
  return (
    n.includes('KOREA') ||
    n.includes('SÜDKOREA') ||
    n.includes('HONG KONG') ||
    n.includes('HONGKONG') ||
    n.includes('TAIWAN') ||
    n.includes('CHINA') ||
    n.includes('JAPAN')
  );
}

export function guestAvoidsBasement(guest: Pick<RoomSuggestGuest, 'country' | 'guestName'>): boolean {
  return isChinaJapanOrKorea(guest.country) || isEastAsianName(guest.guestName);
}

export function guestIsVip(guest: Pick<RoomSuggestGuest, 'vipDesc' | 'tier'>): boolean {
  return /vip/i.test(guest.vipDesc ?? '') || /vip/i.test(guest.tier ?? '');
}

export function guestIsPremium(guest: Pick<RoomSuggestGuest, 'vipDesc' | 'tier' | 'roomType'>): boolean {
  return (
    /premium/i.test(guest.vipDesc ?? '') ||
    /premium/i.test(guest.tier ?? '') ||
    /premium/i.test(guest.roomType ?? '')
  );
}

export function guestIsRepeat(guest: Pick<RoomSuggestGuest, 'previousStays'>): boolean {
  return guest.previousStays >= 2;
}

/** Beds needed: adults and children from 6. Babies sleep with their parents. */
export function guestBedCount(guest: Pick<RoomSuggestGuest, 'numPax' | 'children'>): number {
  return (guest.numPax ?? 0) + (guest.children ?? 0);
}

/** Wheelchair rooms go only to one person alone for at most three nights. */
export function wheelchairEligible(
  guest: Pick<RoomSuggestGuest, 'numPax' | 'children' | 'babies' | 'nights'>,
): boolean {
  return guestBedCount(guest) + (guest.babies ?? 0) === 1 && (guest.nights ?? 1) <= 3;
}

export function canonicalRoom(roomNumber: string): string {
  const n = parseInt(roomNumber, 10);
  if (!Number.isFinite(n)) return roomNumber.trim();
  return String(n);
}
