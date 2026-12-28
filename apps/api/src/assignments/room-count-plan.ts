/**
 * How many departure rooms each person gets in the morning plan. The rules come from
 * the housekeeping supervisors (December 2026); every departure counts the same.
 */

/** A supervisor cleans half as much as a cleaner, the rest of the day goes to inspections. */
export const SUPERVISOR_SHARE = 0.5;
/** The late shift gets about 15 rooms when a cleaner has 18, and never more than 17. */
export const LATE_SHIFT_SHARE = 0.85;
export const LATE_SHIFT_MAX_ROOMS = 17;
/** From here on the public cleaner and then the stayover person help out. */
export const FULL_DAY_ROOMS = 22;
export const PUBLIC_HELP_MAX_ROOMS = 10;
/** Four to five stayovers are as much work as one departure; a thorough one is as much as one. */
export const RESTANT_SHARE = 1 / 4.5;
/** With fewer stayovers than this, someone is not the stayover person of the day. */
export const RESTANT_DUTY_MIN_ROOMS = 10;

export type RoomCountPerson = {
  id: string;
  isLateShift: boolean;
  /** Works as a supervisor today; false for someone who only has the supervisor role in the app. */
  isSupervisor: boolean;
  /** On public cleaning today. On the late shift this changes nothing. */
  isPublic: boolean;
  /** Their stayovers, counted in departures; null when they are not on stayovers. */
  restantWork: number | null;
};

type Share = { id: string; share: number; max: number };

/** Rooms per person so that everyone has the same load, without going over a personal maximum. */
function fillEvenly(people: Share[], total: number): Map<string, number> {
  const out = new Map<string, number>(people.map((p) => [p.id, 0]));
  let open = people.filter((p) => p.share > 0);
  let rest = total;
  while (open.length > 0 && rest > 0) {
    const level = rest / open.reduce((sum, p) => sum + p.share, 0);
    const capped = open.filter((p) => p.share * level >= p.max);
    if (capped.length === 0) {
      for (const p of open) out.set(p.id, p.share * level);
      return out;
    }
    for (const p of capped) {
      out.set(p.id, p.max);
      rest -= p.max;
    }
    open = open.filter((p) => !capped.includes(p));
  }
  return out;
}

/** Whole rooms that add up to `total`; the biggest fractions are rounded up. */
function toWholeRooms(ids: string[], exact: Map<string, number>, total: number): Map<string, number> {
  const out = new Map(ids.map((id) => [id, Math.floor((exact.get(id) ?? 0) + 1e-9)]));
  const missing = total - [...out.values()].reduce((sum, n) => sum + n, 0);
  const byFraction = ids
    .filter((id) => (exact.get(id) ?? 0) > 0)
    .sort((a, b) => {
      const fraction = (id: string) => (exact.get(id) ?? 0) - (out.get(id) ?? 0);
      return fraction(b) - fraction(a) || ids.indexOf(a) - ids.indexOf(b);
    });
  for (let i = 0; i < missing && byFraction.length > 0; i++) {
    const id = byFraction[i % byFraction.length]!;
    out.set(id, (out.get(id) ?? 0) + 1);
  }
  return out;
}

/**
 * Departure rooms per person:
 * 1. cleaners, late shift and supervisors share them by their usual amount,
 * 2. above {@link FULL_DAY_ROOMS} per cleaner the public cleaner takes some,
 * 3. then whoever cleans the stayovers, as far as those leave time,
 * 4. what is still left goes back to the first group.
 */
export function planRoomCounts(people: RoomCountPerson[], total: number): Map<string, number> {
  const ids = people.map((p) => p.id);
  if (total <= 0 || people.length === 0) return new Map(ids.map((id) => [id, 0]));

  const onRestants = people.filter((p) => p.restantWork !== null);
  const onPublic = people.filter((p) => p.restantWork === null && p.isPublic && !p.isLateShift);
  const crew: Share[] = people
    .filter((p) => !onRestants.includes(p) && !onPublic.includes(p))
    .map((p) =>
      p.isLateShift
        ? { id: p.id, share: LATE_SHIFT_SHARE, max: LATE_SHIFT_MAX_ROOMS }
        : { id: p.id, share: p.isSupervisor ? SUPERVISOR_SHARE : 1, max: Infinity },
    );

  const fullDay = Math.floor(
    crew.reduce((sum, p) => sum + Math.min(p.max, p.share * FULL_DAY_ROOMS), 0),
  );
  if (total <= fullDay) return toWholeRooms(ids, fillEvenly(crew, total), total);

  const exact = new Map<string, number>();
  const publicHelp = fillEvenly(
    onPublic.map((p) => ({ id: p.id, share: 1, max: PUBLIC_HELP_MAX_ROOMS })),
    total - fullDay,
  );
  let helped = 0;
  for (const [id, n] of publicHelp) {
    exact.set(id, n);
    helped += n;
  }
  const restantHelp = fillEvenly(
    onRestants.map((p) => ({
      id: p.id,
      share: 1,
      max: Math.max(0, Math.floor(FULL_DAY_ROOMS - (p.restantWork ?? 0))),
    })),
    total - fullDay - helped,
  );
  for (const [id, n] of restantHelp) {
    exact.set(id, n);
    helped += n;
  }

  // Whole rooms for the helpers first, so that their maximum holds.
  const helpers = [...exact.keys()];
  const helperRooms = toWholeRooms(helpers, exact, Math.round(helped));
  const left = total - Math.round(helped);
  const everyone = crew.length > 0 ? crew : people.map((p) => ({ id: p.id, share: 1, max: Infinity }));
  let base = fillEvenly(everyone, left);
  if ([...base.values()].reduce((sum, n) => sum + n, 0) < left - 1e-6) {
    // Only late shift working: their maximum cannot hold, the rooms still need someone.
    base = fillEvenly(everyone.map((p) => ({ ...p, max: Infinity })), left);
  }
  const baseRooms = toWholeRooms(everyone.map((p) => p.id), base, left);
  return new Map(ids.map((id) => [id, (helperRooms.get(id) ?? 0) + (baseRooms.get(id) ?? 0)]));
}

/** Stable per day, different from day to day: nobody always starts on the same floor. */
export function dayOrder(dateIso: string, id: string): number {
  let hash = 2166136261;
  for (const char of `${dateIso}|${id}`) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
