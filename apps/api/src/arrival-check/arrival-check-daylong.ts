/**
 * Day-long mode of the arrival check: after a run starts, new bookings that show
 * up on EMMA's arrivals list are added to the run until the business date moves
 * on (night audit). Pure rules here; the service does the database work.
 */
import type { ArrivalCheckWatchEndReason } from '@housekeeping/shared';

/** Safety stop: a run never watches longer than a day and a half. */
export const ARRIVAL_CHECK_WATCH_MAX_AGE_MS = 36 * 60 * 60 * 1000;

/** True unless ARRIVAL_CHECK_DAYLONG=false switches the day-long mode off. */
export function isArrivalCheckDaylongEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.ARRIVAL_CHECK_DAYLONG?.trim().toLowerCase() !== 'false';
}

/** YYYY-MM-DD of a @db.Date value (stored at UTC midnight). */
export function businessDateIso(value: Date | null | undefined): string | null {
  if (!value) return null;
  const iso = value.toISOString().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : null;
}

/** Business date of a reservation sync run's overview JSON, if it has one. */
export function businessDateFromSyncOverview(overview: unknown): string | null {
  if (!overview || typeof overview !== 'object' || Array.isArray(overview)) return null;
  const raw = (overview as Record<string, unknown>).checkInBusinessDateIso;
  if (typeof raw !== 'string') return null;
  const iso = raw.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : null;
}

/**
 * Whether a watching run must stop now. The night audit is seen as the EMMA
 * business date of the latest sync being later than the run's date.
 */
export function watchEndReasonFor(input: {
  runBusinessDate: string | null;
  latestBusinessDate: string | null;
  startedAt: Date;
  now: Date;
}): Extract<ArrivalCheckWatchEndReason, 'NIGHT_AUDIT' | 'TIMEOUT'> | null {
  if (!input.runBusinessDate) return 'TIMEOUT';
  if (input.latestBusinessDate && input.latestBusinessDate > input.runBusinessDate) {
    return 'NIGHT_AUDIT';
  }
  if (input.now.getTime() - input.startedAt.getTime() > ARRIVAL_CHECK_WATCH_MAX_AGE_MS) {
    return 'TIMEOUT';
  }
  return null;
}

export type WatchArrival = {
  reservationId: string;
  /** YYYY-MM-DD the arrivals-list flag belongs to. */
  checkInBusinessDate: string | null;
  arrivalCheckCompletedAt: Date | null;
};

/**
 * New bookings to add: on today's arrivals list, for the run's business date,
 * not known to the run yet, not handled by any run today and not marked done.
 */
export function pickNewBookings(input: {
  arrivals: WatchArrival[];
  businessDate: string;
  knownIds: Iterable<string>;
  handledToday?: Iterable<string>;
}): string[] {
  const known = new Set(input.knownIds);
  const handled = new Set(input.handledToday ?? []);
  const picked = new Set<string>();
  for (const a of input.arrivals) {
    const id = a.reservationId.trim();
    if (!id) continue;
    if (a.checkInBusinessDate !== input.businessDate) continue;
    if (known.has(id) || handled.has(id)) continue;
    if (a.arrivalCheckCompletedAt) continue;
    picked.add(id);
  }
  return [...picked].sort();
}

/**
 * Reservations a new run counts as already known, so the day-long mode never
 * adds them later. Without an earlier watch: everything on the arrivals list
 * now (selected or not). When it takes over today's watch from an earlier run:
 * what that run knew plus its items, so bookings that came in since and are not
 * handled yet are still picked up.
 */
export function initialKnownIds(input: {
  currentArrivals: string[];
  selected: string[];
  takeOver?: { knownIds: string[]; itemIds: string[] } | null;
}): string[] {
  const ids = new Set<string>();
  const add = (list: string[]) => {
    for (const id of list) {
      const v = id.trim();
      if (v) ids.add(v);
    }
  };
  if (input.takeOver) {
    add(input.takeOver.knownIds);
    add(input.takeOver.itemIds);
  } else {
    add(input.currentArrivals);
  }
  add(input.selected);
  return [...ids].sort();
}
