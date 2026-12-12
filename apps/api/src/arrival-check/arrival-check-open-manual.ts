/**
 * Open manual cases on the Arrival Check start page. A reservation the arrival
 * check could not finish stays listed until someone handles it by hand in EMMA
 * and clicks it away ("Erledigt"), also after the run page was closed.
 * Pure rules here; the service does the database work.
 */
import { formatHotelDateOnly, hotelTodayIso } from '@housekeeping/shared';

/**
 * Outcomes listed as open cases: the same ones the run page lists under
 * «Manuelle Bearbeitung nötig» (needsManual() in the web app). FAILED is a
 * technical error that nobody retries automatically, so it needs a person too.
 */
export const OPEN_MANUAL_CASE_STATUSES = ['NEEDS_MANUAL', 'FAILED'] as const;
export type OpenManualCaseStatus = (typeof OPEN_MANUAL_CASE_STATUSES)[number];

/**
 * Cases stay listed for arrivals of the current EMMA business date and this many
 * days before it. One day lets the early shift still see cases that came in late
 * the day before (until the night audit); older ones drop off on their own.
 */
export const OPEN_MANUAL_CASE_GRACE_DAYS = 1;

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isOpenManualCaseStatus(status: string): status is OpenManualCaseStatus {
  return (OPEN_MANUAL_CASE_STATUSES as readonly string[]).includes(status);
}

/** Shift a YYYY-MM-DD date by whole days. */
export function addDaysToIsoDate(dateIso: string, days: number): string {
  const start = new Date(`${dateIso}T00:00:00.000Z`).getTime();
  return new Date(start + days * ONE_DAY_MS).toISOString().slice(0, 10);
}

/**
 * Business date the list is based on: the EMMA check-in business date of the
 * latest reservation sync (the date the arrivals tab shows), else today in the
 * hotel's time zone.
 */
export function openManualCaseBusinessDate(
  latestSyncOverview: unknown,
  fallbackToday: string = hotelTodayIso(),
): string {
  if (
    latestSyncOverview &&
    typeof latestSyncOverview === 'object' &&
    !Array.isArray(latestSyncOverview)
  ) {
    const raw = (latestSyncOverview as Record<string, unknown>).checkInBusinessDateIso;
    if (typeof raw === 'string') {
      const iso = raw.trim().slice(0, 10);
      if (ISO_DATE.test(iso)) return iso;
    }
  }
  return fallbackToday;
}

/** Earliest arrival date that is still listed. */
export function openManualCaseMinArrivalDate(
  businessDate: string,
  graceDays: number = OPEN_MANUAL_CASE_GRACE_DAYS,
): string {
  return addDaysToIsoDate(businessDate, -graceDays);
}

/** When the check ended on an item (falls back to start times for rows without an end). */
export function itemCheckedAt(item: {
  finishedAt: Date | null;
  startedAt: Date | null;
  run: { startedAt: Date };
}): Date {
  return item.finishedAt ?? item.startedAt ?? item.run.startedAt;
}

/**
 * True when the case was clicked away for the outcome it shows now. If the item
 * is checked again later and ends manual again, the old click no longer counts.
 */
export function isManualCaseResolved(item: {
  manualResolvedAt: Date | null;
  checkedAt: Date;
}): boolean {
  return item.manualResolvedAt != null && item.manualResolvedAt.getTime() >= item.checkedAt.getTime();
}

export type OpenManualCaseItem = {
  id: string;
  reservationId: string;
  /** Any item status: completed checks are needed to hide older cases. */
  status: string;
  checkedAt: Date;
  alreadyCompletedAt: Date | null;
  manualResolvedAt: Date | null;
};

export type OpenManualCaseReservation = {
  /** YYYY-MM-DD, null when unknown. */
  arrivalDate: string | null;
  /** Last successful arrival check on record for the reservation. */
  arrivalCheckCompletedAt: Date | null;
};

function isNewer(a: OpenManualCaseItem, b: OpenManualCaseItem): boolean {
  const diff = a.checkedAt.getTime() - b.checkedAt.getTime();
  return diff !== 0 ? diff > 0 : a.id > b.id;
}

/**
 * The open cases, newest first. Per reservation:
 * - only its newest NEEDS_MANUAL / FAILED item counts (one entry per reservation),
 * - hidden when that item was clicked away,
 * - hidden when a later check completed the reservation,
 * - hidden when the arrival is before minArrivalDate (no snapshot: the date of the check).
 */
export function pickOpenManualCases<T extends OpenManualCaseItem>(input: {
  items: T[];
  reservations: ReadonlyMap<string, OpenManualCaseReservation>;
  minArrivalDate: string;
}): T[] {
  const byReservation = new Map<string, T[]>();
  for (const item of input.items) {
    const list = byReservation.get(item.reservationId);
    if (list) list.push(item);
    else byReservation.set(item.reservationId, [item]);
  }

  const open: T[] = [];
  for (const [reservationId, items] of byReservation) {
    let latest: T | null = null;
    for (const item of items) {
      if (!isOpenManualCaseStatus(item.status)) continue;
      if (!latest || isNewer(item, latest)) latest = item;
    }
    if (!latest || isManualCaseResolved(latest)) continue;

    const since = latest.checkedAt.getTime();
    const after = (when: Date | null | undefined) => when != null && when.getTime() > since;
    const reservation = input.reservations.get(reservationId);
    const completedLater =
      after(reservation?.arrivalCheckCompletedAt) ||
      items.some(
        (i) => (i.status === 'COMPLETED' && after(i.checkedAt)) || after(i.alreadyCompletedAt),
      );
    if (completedLater) continue;

    const arrivalDate = reservation?.arrivalDate || formatHotelDateOnly(latest.checkedAt);
    if (arrivalDate < input.minArrivalDate) continue;

    open.push(latest);
  }

  return open.sort((a, b) => (isNewer(a, b) ? -1 : isNewer(b, a) ? 1 : 0));
}
