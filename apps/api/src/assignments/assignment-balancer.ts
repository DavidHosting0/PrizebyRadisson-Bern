import { dateTimeFormat, compareRoomNumbers, floorFromRoomNumber, HOTEL_TIME_ZONE } from '@housekeeping/shared';
import type { DailyCleaningSummary } from '@housekeeping/shared';
import {
  RESTANT_DUTY_MIN_ROOMS,
  RESTANT_SHARE,
  dayOrder,
  planRoomCounts,
  type RoomCountPerson,
} from './room-count-plan';

export type WorkItemKind = 'ROOM' | 'PUBLIC_AREA';
export type WorkItemType = 'DIRTY' | 'RESTANT' | 'PUBLIC';

export type BalanceWorkItem = {
  key: string;
  kind: WorkItemKind;
  workType: WorkItemType;
  roomId?: string;
  roomNumber?: string;
  floor: number | null;
  publicAreaId?: string;
  /** RESTANT only: thorough clean, as much work as a departure. */
  isExtensive?: boolean;
  /** DIRTY only: today's departure, but the guest has not checked out yet. */
  guestInRoom?: boolean;
  pinned: boolean;
  assigneeUserId: string | null;
};

export type EligibleCleaner = {
  housekeeperId: string;
  isLateShift: boolean;
  /** Works as a supervisor; false for a cleaner who only has the supervisor role in the app. */
  isSupervisor?: boolean;
  /** Today only: this many departures more (or fewer, below zero) than the rules give. */
  roomDelta?: number;
  /** Today only: gets rooms on these floors, then on the floors next to them. */
  floors?: number[];
};

export type BalancedAssignment = {
  key: string;
  housekeeperId: string;
};

function roomFloor(item: BalanceWorkItem): number {
  if (item.floor != null) return item.floor;
  if (item.roomNumber) return floorFromRoomNumber(item.roomNumber) ?? 9999;
  return 9999;
}

function compareDirtyRooms(a: BalanceWorkItem, b: BalanceWorkItem): number {
  const fa = roomFloor(a);
  const fb = roomFloor(b);
  if (fa !== fb) return fa - fb;
  return compareRoomNumbers(a.roomNumber ?? '', b.roomNumber ?? '');
}

/**
 * Pin supervisor-set counts; split the other dirty rooms among everyone else by the
 * same rules as auto-assign.
 */
export function resolveDirtyRoomTargets(
  people: RoomCountPerson[],
  total: number,
  locked?: Map<string, number>,
): Map<string, number> {
  const lockedPeople = people.filter((p) => locked?.has(p.id));
  if (!locked || lockedPeople.length === 0) return planRoomCounts(people, total);

  const lockedIds = lockedPeople.map((p) => p.id);
  const pinned = new Map(
    lockedIds.map((id) => [id, Math.max(0, Math.floor(locked.get(id) ?? 0))] as const),
  );
  const lockedSum = [...pinned.values()].reduce((sum, n) => sum + n, 0);
  const free = people.filter((p) => !locked.has(p.id));

  if (lockedSum > total) {
    const out = allocateTargets(
      lockedIds,
      new Map(lockedIds.map((id) => [id, Math.max(1, pinned.get(id) ?? 0)])),
      total,
    );
    for (const p of free) out.set(p.id, 0);
    return out;
  }
  if (free.length > 0) {
    return new Map([...pinned, ...planRoomCounts(free, total - lockedSum)]);
  }
  const extra = planRoomCounts(people, total - lockedSum);
  return new Map(lockedIds.map((id) => [id, (pinned.get(id) ?? 0) + (extra.get(id) ?? 0)]));
}

/** Allocate integer targets that sum to `total` proportional to weights. */
function allocateTargets(
  ids: string[],
  weights: Map<string, number>,
  total: number,
): Map<string, number> {
  const targets = new Map<string, number>();
  if (total <= 0 || ids.length === 0) {
    for (const id of ids) targets.set(id, 0);
    return targets;
  }
  const weightSum = ids.reduce((s, id) => s + (weights.get(id) ?? 0), 0) || ids.length;
  let allocated = 0;
  for (const id of ids) {
    const w = weights.get(id) ?? 0;
    const t = Math.floor((total * w) / weightSum);
    targets.set(id, t);
    allocated += t;
  }
  let rem = total - allocated;
  const ordered = [...ids].sort((a, b) => {
    const dw = (weights.get(b) ?? 0) - (weights.get(a) ?? 0);
    if (dw !== 0) return dw;
    return a.localeCompare(b);
  });
  for (const id of ordered) {
    if (rem <= 0) break;
    targets.set(id, (targets.get(id) ?? 0) + 1);
    rem -= 1;
  }
  return targets;
}

/** Hands out neighbouring rooms, person by person, as many as each one still needs. */
function carveBlocks(
  rooms: BalanceWorkItem[],
  ids: string[],
  need: Map<string, number>,
): Map<string, string> {
  const out = new Map<string, string>();
  let cursor = 0;
  for (const id of ids) {
    const end = cursor + (need.get(id) ?? 0);
    for (const room of rooms.slice(cursor, end)) out.set(room.key, id);
    cursor = end;
  }
  return out;
}

/** How many floors people have to go to, all together. */
function countFloors(rooms: BalanceWorkItem[], owners: Map<string, string>): number {
  return new Set(rooms.map((r) => `${owners.get(r.key)}|${roomFloor(r)}`)).size;
}

/**
 * Who cleans which departure. The late shift starts when the guests are gone, so it gets
 * rooms where the guest is still in; everyone else gets the ones that are free already.
 * Which of the occupied rooms it gets is decided by the floors: as few as possible for all.
 */
function assignDirtyRooms(
  rooms: BalanceWorkItem[],
  crew: EligibleCleaner[],
  need: Map<string, number>,
): Map<string, string> {
  const idsOf = (people: EligibleCleaner[]) => people.map((c) => c.housekeeperId);
  const late = crew.filter((c) => c.isLateShift);
  const early = idsOf(crew.filter((c) => !c.isLateShift));
  const lateRooms = idsOf(late).reduce((sum, id) => sum + (need.get(id) ?? 0), 0);
  const occupied = rooms.filter((r) => r.guestInRoom);
  if (lateRooms === 0 || lateRooms === rooms.length || occupied.length === 0) {
    return carveBlocks(rooms, idsOf(crew), need);
  }

  // Too few occupied rooms: the late shift gets all of them and fills up with free ones.
  const always = occupied.length < lateRooms ? occupied : [];
  const pool = always.length > 0 ? rooms.filter((r) => !r.guestInRoom) : occupied;
  const length = lateRooms - always.length;
  // With the same number of floors, the late shift goes to the top.
  const starts = Array.from({ length: pool.length - length + 1 }, (_, i) => pool.length - length - i);

  let best = new Map<string, string>();
  let fewest = Infinity;
  for (const start of starts) {
    const forLate = new Set([...always, ...pool.slice(start, start + length)]);
    const owners = new Map([
      ...carveBlocks(rooms.filter((r) => forLate.has(r)), idsOf(late), need),
      ...carveBlocks(rooms.filter((r) => !forLate.has(r)), early, need),
    ]);
    const floors = countFloors(rooms, owners);
    if (floors < fewest) {
      fewest = floors;
      best = owners;
    }
  }
  return best;
}

/**
 * Whoever has floors set for today chooses first, the most specific wish before the wider
 * one; people with the same wish share those floors. When the floors have too few rooms,
 * the nearest other floors fill up. Everyone else shares what is left.
 */
function handOutRooms(
  rooms: BalanceWorkItem[],
  crew: EligibleCleaner[],
  need: Map<string, number>,
): Map<string, string> {
  const wishes = new Map<string, EligibleCleaner[]>();
  for (const c of crew) {
    if (!c.floors?.length) continue;
    const key = [...new Set(c.floors)].sort((a, b) => a - b).join(',');
    wishes.set(key, [...(wishes.get(key) ?? []), c]);
  }
  const lateToday = crew.some((c) => c.isLateShift);
  const owners = new Map<string, string>();
  let open = rooms;
  for (const [key, people] of [...wishes].sort(
    ([a], [b]) => a.split(',').length - b.split(',').length,
  )) {
    const floors = key.split(',').map(Number);
    const distance = (r: BalanceWorkItem) =>
      Math.min(...floors.map((f) => Math.abs(f - roomFloor(r))));
    // The late shift takes rooms with the guest still in first, the others the free ones.
    const wantsOccupied = people.every((c) => c.isLateShift);
    const rank = (r: BalanceWorkItem) =>
      lateToday && wantsOccupied !== (r.guestInRoom === true) ? 1 : 0;
    const ids = people.map((c) => c.housekeeperId);
    const count = ids.reduce((sum, id) => sum + (need.get(id) ?? 0), 0);
    const nearest = [...open]
      .sort((a, b) => distance(a) - distance(b) || rank(a) - rank(b) || compareDirtyRooms(a, b))
      .slice(0, count);
    // First everyone's part of the wished floors, then the rest from the floors next to them.
    const wished = nearest.filter((r) => distance(r) === 0);
    const part = allocateTargets(ids, need, wished.length);
    const rest = new Map(ids.map((id) => [id, (need.get(id) ?? 0) - (part.get(id) ?? 0)]));
    const further = nearest.filter((r) => distance(r) > 0);
    for (const [some, each] of [[wished, part], [further, rest]] as const) {
      const sorted = [...some].sort(compareDirtyRooms);
      for (const [room, id] of assignDirtyRooms(sorted, people, each)) owners.set(room, id);
    }
    const taken = new Set(nearest);
    open = open.filter((r) => !taken.has(r));
  }
  const others = crew.filter((c) => !c.floors?.length);
  return new Map([...owners, ...assignDirtyRooms(open, others, need)]);
}

/** Stayovers in equal parts: neighbouring rooms, or the floors someone has for today. */
export function splitRestants(
  restants: BalanceWorkItem[],
  ids: string[],
  cleaners: EligibleCleaner[],
): Map<string, string> {
  const floorsById = new Map(cleaners.map((c) => [c.housekeeperId, c.floors]));
  const order = [...new Set(ids)].sort((a, b) => a.localeCompare(b));
  return handOutRooms(
    [...restants].sort(compareDirtyRooms),
    order.map((id) => ({ housekeeperId: id, isLateShift: false, floors: floorsById.get(id) })),
    allocateTargets(order, new Map(order.map((id) => [id, 1])), restants.length),
  );
}

/** The usual count per person, plus what the supervisor set for today; the others share the rest. */
function targetsForToday(
  people: RoomCountPerson[],
  total: number,
  crew: EligibleCleaner[],
): Map<string, number> {
  const changed = crew.filter((c) => c.roomDelta);
  const usual = planRoomCounts(people, total);
  if (changed.length === 0) return usual;
  return resolveDirtyRoomTargets(
    people,
    total,
    new Map(
      changed.map((c) => [
        c.housekeeperId,
        Math.max(0, (usual.get(c.housekeeperId) ?? 0) + (c.roomDelta ?? 0)),
      ]),
    ),
  );
}

/** Counts what everyone has. `assigned` goes before the person an item already has. */
export function summarize(
  cleaners: EligibleCleaner[],
  assigned: Map<string, string>,
  items: BalanceWorkItem[],
): DailyCleaningSummary[] {
  const byHk = new Map<string, DailyCleaningSummary>();
  for (const c of cleaners) {
    byHk.set(c.housekeeperId, {
      housekeeperId: c.housekeeperId,
      roomCount: 0,
      restantCount: 0,
      publicCount: 0,
      floors: [],
    });
  }
  const floorsByHk = new Map<string, Set<number>>();
  for (const item of items) {
    const hkId = assigned.get(item.key) ?? item.assigneeUserId;
    if (!hkId) continue;
    let row = byHk.get(hkId);
    if (!row) {
      row = {
        housekeeperId: hkId,
        roomCount: 0,
        restantCount: 0,
        publicCount: 0,
        floors: [],
      };
      byHk.set(hkId, row);
    }
    if (item.workType === 'RESTANT') row.restantCount += 1;
    else if (item.workType === 'PUBLIC') row.publicCount += 1;
    else row.roomCount += 1;
    const floor = roomFloor(item);
    if (floor !== 9999) {
      const set = floorsByHk.get(hkId) ?? new Set<number>();
      set.add(floor);
      floorsByHk.set(hkId, set);
    }
  }
  for (const [hkId, floors] of floorsByHk) {
    const row = byHk.get(hkId);
    if (row) row.floors = [...floors].sort((a, b) => a - b);
  }
  return [...byHk.values()];
}

/**
 * Multi-type daily balancer:
 * - pinned / already-assigned stay fixed
 * - RESTANT items go to preferredRestantIds, or to one auto-picked person
 *   (a supervisor who is neither late nor on public cleaning, when there is one)
 * - DIRTY rooms carved as contiguous blocks (floor + room order), how many per person
 *   see planRoomCounts, which ones see assignDirtyRooms
 * - what the supervisor set for one person today (roomDelta, floors) goes first
 * - PUBLIC areas go to publicAssigneeIds when set, else prefer late shift
 */
export function balanceDailyCleaningAssignments(
  items: BalanceWorkItem[],
  cleaners: EligibleCleaner[],
  options?: {
    /** @deprecated Prefer preferredRestantIds */
    preferredRestantId?: string | null;
    preferredRestantIds?: string[];
    publicAssigneeIds?: string[];
    /** Exact dirty-room counts per housekeeper (must cover all dirty work). */
    dirtyRoomTargets?: Map<string, number>;
    /** Hotel day: decides who starts on which floors, so that it changes from day to day. */
    dateIso?: string;
  },
): { assignments: BalancedAssignment[]; summaries: DailyCleaningSummary[] } {
  const assigned = new Map<string, string>();
  const preferredRestantIds = [
    ...new Set(
      [
        ...(options?.preferredRestantIds ?? []),
        options?.preferredRestantId ?? null,
      ].filter((id): id is string => Boolean(id)),
    ),
  ];
  const publicAssigneeIds = options?.publicAssigneeIds?.filter(Boolean) ?? [];
  const publicSet = new Set(publicAssigneeIds);
  const dateIso = options?.dateIso ?? '';
  const byDay = (a: EligibleCleaner, b: EligibleCleaner) =>
    dayOrder(dateIso, a.housekeeperId) - dayOrder(dateIso, b.housekeeperId) ||
    a.housekeeperId.localeCompare(b.housekeeperId);

  for (const item of items) {
    if (item.pinned && item.assigneeUserId) {
      assigned.set(item.key, item.assigneeUserId);
    }
  }

  if (cleaners.length === 0 && preferredRestantIds.length === 0 && publicAssigneeIds.length === 0) {
    return {
      assignments: [...assigned.entries()].map(([key, housekeeperId]) => ({ key, housekeeperId })),
      summaries: summarize(cleaners, assigned, items),
    };
  }

  const publicLoad = new Map<string, number>();
  const dirtyAssignedCount = new Map<string, number>();
  const restantCountByHk = new Map<string, number>();
  for (const c of cleaners) {
    publicLoad.set(c.housekeeperId, 0);
    dirtyAssignedCount.set(c.housekeeperId, 0);
    restantCountByHk.set(c.housekeeperId, 0);
  }
  for (const id of [...preferredRestantIds, ...publicAssigneeIds]) {
    if (id && !publicLoad.has(id)) {
      publicLoad.set(id, 0);
      dirtyAssignedCount.set(id, 0);
      restantCountByHk.set(id, 0);
    }
  }
  for (const item of items) {
    const hk = assigned.get(item.key);
    if (!hk) continue;
    if (item.workType === 'PUBLIC') {
      publicLoad.set(hk, (publicLoad.get(hk) ?? 0) + 1);
    } else {
      if (item.workType === 'DIRTY') {
        dirtyAssignedCount.set(hk, (dirtyAssignedCount.get(hk) ?? 0) + 1);
      } else if (item.workType === 'RESTANT') {
        restantCountByHk.set(hk, (restantCountByHk.get(hk) ?? 0) + 1);
      }
    }
  }

  // --- Restant → split across preferred assignees (or auto-pick one) ---
  const restants = items.filter((i) => i.workType === 'RESTANT' && !assigned.has(i.key));
  const onRestants = new Set(preferredRestantIds);
  if (restants.length > 0) {
    let pool = preferredRestantIds;
    if (pool.length === 0) {
      const rank = (c: EligibleCleaner) =>
        (c.isLateShift ? 4 : 0) +
        (publicSet.has(c.housekeeperId) ? 2 : 0) +
        (c.isSupervisor ? 0 : 1);
      const best = [...cleaners].sort((a, b) => rank(a) - rank(b) || byDay(a, b))[0];
      if (best) pool = [best.housekeeperId];
    }
    for (const id of pool) onRestants.add(id);
    if (pool.length > 0) {
      for (const [key, hk] of splitRestants(restants, pool, cleaners)) {
        assigned.set(key, hk);
        restantCountByHk.set(hk, (restantCountByHk.get(hk) ?? 0) + 1);
      }
    }
  }

  // --- Dirty rooms: contiguous blocks by floor/room order ---
  const dirty = items.filter((i) => i.workType === 'DIRTY' && !assigned.has(i.key));
  if (dirty.length > 0 && cleaners.length > 0) {
    for (const [id, count] of restantCountByHk) {
      if (count >= RESTANT_DUTY_MIN_ROOMS) onRestants.add(id);
    }
    // Order of the floors, from the bottom up: the crew in an order that changes every
    // day, then those who only help out.
    const isHelper = (c: EligibleCleaner) =>
      onRestants.has(c.housekeeperId) ||
      (publicSet.has(c.housekeeperId) && !c.isLateShift);
    const ordered = [...cleaners].sort(
      (a, b) => Number(isHelper(a)) - Number(isHelper(b)) || byDay(a, b),
    );
    const cleanerIds = ordered.map((c) => c.housekeeperId);
    const totalDirtyIncludingPinned =
      dirty.length + cleanerIds.reduce((s, id) => s + (dirtyAssignedCount.get(id) ?? 0), 0);

    const restantWork = new Map<string, number>();
    for (const item of items) {
      const hk = item.workType === 'RESTANT' ? assigned.get(item.key) : undefined;
      if (hk) {
        restantWork.set(hk, (restantWork.get(hk) ?? 0) + (item.isExtensive ? 1 : RESTANT_SHARE));
      }
    }
    const people: RoomCountPerson[] = ordered.map((c) => ({
      id: c.housekeeperId,
      isLateShift: c.isLateShift,
      isSupervisor: c.isSupervisor === true,
      isPublic: publicSet.has(c.housekeeperId),
      restantWork: onRestants.has(c.housekeeperId)
        ? (restantWork.get(c.housekeeperId) ?? 0)
        : null,
    }));
    const targets = options?.dirtyRoomTargets?.size
      ? resolveDirtyRoomTargets(people, totalDirtyIncludingPinned, options.dirtyRoomTargets)
      : targetsForToday(people, totalDirtyIncludingPinned, ordered);

    // Carve only unassigned rooms; reduce each cleaner's remaining by pinned dirty already held
    const remaining = new Map<string, number>();
    for (const id of cleanerIds) {
      remaining.set(id, Math.max(0, (targets.get(id) ?? 0) - (dirtyAssignedCount.get(id) ?? 0)));
    }
    // Someone already holds more than their share: the others get fewer.
    let excess = [...remaining.values()].reduce((s, n) => s + n, 0) - dirty.length;
    while (excess > 0) {
      const id = cleanerIds.reduce((most, next) =>
        (remaining.get(next) ?? 0) > (remaining.get(most) ?? 0) ? next : most,
      );
      remaining.set(id, (remaining.get(id) ?? 0) - 1);
      excess -= 1;
    }

    const sortedDirty = [...dirty].sort(compareDirtyRooms);
    for (const [key, hkId] of handOutRooms(sortedDirty, ordered, remaining)) {
      assigned.set(key, hkId);
    }
  }

  // --- Public areas ---
  const publics = items.filter((i) => i.workType === 'PUBLIC' && !assigned.has(i.key));
  if (publics.length > 0) {
    if (publicAssigneeIds.length > 0) {
      let idx = 0;
      for (const item of publics) {
        const hk = publicAssigneeIds[idx % publicAssigneeIds.length]!;
        idx += 1;
        assigned.set(item.key, hk);
        publicLoad.set(hk, (publicLoad.get(hk) ?? 0) + 1);
      }
    } else if (cleaners.length > 0) {
      const late = cleaners.filter((c) => c.isLateShift);
      const early = cleaners.filter((c) => !c.isLateShift);
      for (const item of publics) {
        let best = (late[0] ?? early[0] ?? cleaners[0])!;
        const pool = late.length > 0 ? late : early.length > 0 ? early : cleaners;
        for (const c of pool) {
          if ((publicLoad.get(c.housekeeperId) ?? 0) < (publicLoad.get(best.housekeeperId) ?? 0)) {
            best = c;
          }
        }
        assigned.set(item.key, best.housekeeperId);
        publicLoad.set(best.housekeeperId, (publicLoad.get(best.housekeeperId) ?? 0) + 1);
      }
    }
  }

  return {
    assignments: [...assigned.entries()].map(([key, housekeeperId]) => ({ key, housekeeperId })),
    summaries: summarize(cleaners, assigned, items),
  };
}

/** Local minutes since midnight in hotel TZ. */
export function hotelLocalMinutes(d: Date, timeZone = HOTEL_TIME_ZONE): number {
  const parts = dateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const h = hour === 24 ? 0 : hour;
  return h * 60 + minute;
}

/** Detect ~11:00–20:00 late shift from raw shift window. */
export function isLateShiftWindow(startsAt: Date, endsAt: Date, timeZone = HOTEL_TIME_ZONE): boolean {
  const start = hotelLocalMinutes(startsAt, timeZone);
  const end = hotelLocalMinutes(endsAt, timeZone);
  const startOk = start >= 10 * 60 + 30 && start <= 11 * 60 + 30;
  const endOk = end >= 19 * 60 + 30 && end <= 20 * 60 + 30;
  return startOk && endOk;
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00.000Z`);
  const b = Date.parse(`${toIso}T00:00:00.000Z`);
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isPublicAreaDue(opts: {
  lastCompletedOn: string | null;
  frequencyDays: number;
  dateIso: string;
}): boolean {
  if (opts.frequencyDays < 1) return true;
  if (!opts.lastCompletedOn) return true;
  return daysBetweenIso(opts.lastCompletedOn, opts.dateIso) >= opts.frequencyDays;
}

export function dayBoundsFromIso(iso: string, timeZone = HOTEL_TIME_ZONE): { from: Date; to: Date } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error(`Invalid date ${iso}`);
  const from = hotelLocalMidnightToUtc(iso, timeZone);
  const to = hotelLocalMidnightToUtc(addDaysIso(iso, 1), timeZone);
  return { from, to };
}

/**
 * UTC instant for `YYYY-MM-DD` 00:00:00 wall time in `timeZone`.
 * Critical for servers running in UTC: hotel midnight in summer is 22:00Z previous day.
 */
export function hotelLocalMidnightToUtc(dateIso: string, timeZone = HOTEL_TIME_ZONE): Date {
  const y = Number(dateIso.slice(0, 4));
  const mo = Number(dateIso.slice(5, 7));
  const d = Number(dateIso.slice(8, 10));
  const desiredAsUtc = Date.UTC(y, mo - 1, d, 0, 0, 0, 0);
  let guess = desiredAsUtc;
  for (let i = 0; i < 4; i++) {
    const parts = dateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      hourCycle: 'h23',
    }).formatToParts(new Date(guess));
    const num = (type: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find((p) => p.type === type)?.value);
    let hour = num('hour');
    if (hour === 24) hour = 0;
    const localAsUtc = Date.UTC(num('year'), num('month') - 1, num('day'), hour, num('minute'), num('second'));
    const diff = localAsUtc - desiredAsUtc;
    if (diff === 0) break;
    guess -= diff;
  }
  return new Date(guess);
}

export function dateOnlyFromIso(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}
