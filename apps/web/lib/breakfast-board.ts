import {
  BREAKFAST_WISH_TAGS,
  type BreakfastDayEntryDto,
  type BreakfastSpecialWishDto,
  type BreakfastTodayDto,
} from '@housekeeping/shared';

/** React Query key of `GET /breakfast/today` (other breakfast keys share the `breakfast` prefix). */
export const BREAKFAST_TODAY_QUERY_KEY = ['breakfast', 'today'] as const;

export const BREAKFAST_ALLERGY_TAG = 'allergie';

export type BreakfastFilter = 'open' | 'arrived' | 'all';

/** Open wishes of one room, merged across all of its wish entries for the day. */
export type BreakfastRoomWishes = {
  tags: string[];
  notes: string[];
  hasAllergy: boolean;
};

export function compareRoomNumbers(a: string, b: string): number {
  return a.localeCompare(b, 'de', { numeric: true });
}

export function sortEntriesByRoom(entries: BreakfastDayEntryDto[]): BreakfastDayEntryDto[] {
  return [...entries].sort((a, b) => compareRoomNumbers(a.room.roomNumber, b.room.roomNumber));
}

export function isServed(entry: BreakfastDayEntryDto): boolean {
  return entry.servedAt != null;
}

export function filterEntries(
  entries: BreakfastDayEntryDto[],
  filter: BreakfastFilter,
): BreakfastDayEntryDto[] {
  if (filter === 'open') return entries.filter((e) => !isServed(e));
  if (filter === 'arrived') return entries.filter(isServed);
  return entries;
}

/** Booked rooms whose number starts with `input` (the exact match excluded). */
export function prefixMatches(
  entries: BreakfastDayEntryDto[],
  input: string,
  limit = 6,
): BreakfastDayEntryDto[] {
  if (!input) return [];
  return entries
    .filter((e) => e.room.roomNumber !== input && e.room.roomNumber.startsWith(input))
    .slice(0, limit);
}

const KNOWN_TAG_ORDER = new Map<string, number>(BREAKFAST_WISH_TAGS.map((tag, i) => [tag, i]));

/** Groups OPEN wishes by room id; tags are de-duplicated, allergy first, then the canonical order. */
export function groupWishesByRoom(
  wishes: BreakfastSpecialWishDto[],
): Map<string, BreakfastRoomWishes> {
  const byRoom = new Map<string, BreakfastRoomWishes>();
  for (const wish of wishes) {
    if (wish.status !== 'OPEN') continue;
    const current = byRoom.get(wish.room.id) ?? { tags: [], notes: [], hasAllergy: false };
    for (const tag of wish.tags) {
      if (!current.tags.includes(tag)) current.tags.push(tag);
    }
    const note = wish.note?.trim();
    if (note && !current.notes.includes(note)) current.notes.push(note);
    byRoom.set(wish.room.id, current);
  }
  for (const info of byRoom.values()) {
    info.hasAllergy = info.tags.includes(BREAKFAST_ALLERGY_TAG);
    info.tags.sort((a, b) => tagRank(a) - tagRank(b));
  }
  return byRoom;
}

function tagRank(tag: string): number {
  if (tag === BREAKFAST_ALLERGY_TAG) return -1;
  return KNOWN_TAG_ORDER.get(tag) ?? BREAKFAST_WISH_TAGS.length;
}

export type BreakfastTotals = {
  totalPersons: number;
  arrivedPersons: number;
  openPersons: number;
  totalRooms: number;
  arrivedRooms: number;
  openRooms: number;
  openAllergyRooms: number;
};

export function computeTotals(
  entries: BreakfastDayEntryDto[],
  wishesByRoom: Map<string, BreakfastRoomWishes>,
): BreakfastTotals {
  let totalPersons = 0;
  let arrivedPersons = 0;
  let arrivedRooms = 0;
  let openAllergyRooms = 0;
  for (const e of entries) {
    totalPersons += e.persons;
    if (isServed(e)) {
      arrivedPersons += e.persons;
      arrivedRooms += 1;
    } else if (wishesByRoom.get(e.room.id)?.hasAllergy) {
      openAllergyRooms += 1;
    }
  }
  return {
    totalPersons,
    arrivedPersons,
    openPersons: totalPersons - arrivedPersons,
    totalRooms: entries.length,
    arrivedRooms,
    openRooms: entries.length - arrivedRooms,
    openAllergyRooms,
  };
}

export type ArrivalBucket = { start: number; persons: number };

/**
 * Persons checked in per time slot, for the last `count` slots up to and including the current one.
 * Slots are aligned to the clock (Zurich is a whole-hour offset from UTC, so UTC alignment matches).
 */
export function arrivalBuckets(
  entries: BreakfastDayEntryDto[],
  now: Date,
  slotMinutes = 15,
  count = 8,
): ArrivalBucket[] {
  const slotMs = slotMinutes * 60_000;
  const currentStart = Math.floor(now.getTime() / slotMs) * slotMs;
  const first = currentStart - (count - 1) * slotMs;
  const buckets: ArrivalBucket[] = Array.from({ length: count }, (_, i) => ({
    start: first + i * slotMs,
    persons: 0,
  }));
  for (const e of entries) {
    if (!e.servedAt) continue;
    const idx = Math.floor((new Date(e.servedAt).getTime() - first) / slotMs);
    if (idx >= 0 && idx < count) buckets[idx].persons += e.persons;
  }
  return buckets;
}

/** `YYYY-MM-DD` plus `days` (calendar arithmetic in UTC, no time zone drift). */
export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** Optimistic patch for the today cache after (un)serving an entry. */
export function patchServed(
  data: BreakfastTodayDto,
  entryId: string,
  servedAt: string | null,
): BreakfastTodayDto {
  return {
    ...data,
    entries: data.entries.map((e) =>
      e.id === entryId ? { ...e, servedAt, servedBy: servedAt ? e.servedBy : null } : e,
    ),
  };
}

/** Nest error bodies arrive as JSON text inside `Error.message` (see `api()`). */
export function apiErrorStatus(err: unknown): number | null {
  if (!(err instanceof Error)) return null;
  try {
    const body = JSON.parse(err.message) as { statusCode?: unknown };
    return typeof body.statusCode === 'number' ? body.statusCode : null;
  } catch {
    return null;
  }
}
