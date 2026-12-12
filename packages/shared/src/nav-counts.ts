/** Rooms per board status for the supervisor "Haus heute" card. */
export type NavRoomStatusCounts = {
  /** Board status DIRTY. */
  dirty: number;
  /** Board status IN_PROGRESS. */
  inProgress: number;
  /** Board status CLEAN: cleaned, waiting for inspection. */
  toInspect: number;
  /** Board status CLEAN or INSPECTED. */
  done: number;
  /** All rooms that are not out of order. */
  total: number;
};

/**
 * Small numbers shown next to pages in the reception and supervisor sidebars.
 * A field is `null` when the signed-in user may not read that page.
 */
export type NavCountsDto = {
  /** Service requests that are not resolved or cancelled. */
  serviceRequestsOpen: number | null;
  /** Open service requests with priority URGENT. */
  serviceRequestsUrgent: number | null;
  /** Damage reports that are reported or acknowledged (not resolved). */
  damageReportsOpen: number | null;
  /** Guest complaints with status OPEN. */
  complaintsOpen: number | null;
  /** Breakfast special wishes for today (hotel time) that are still open. */
  breakfastWishesOpenToday: number | null;
  /** Loan items handed out and not returned yet. */
  loansActive: number | null;
  /** Puzzel tickets with status OPEN in teams that are synced. */
  puzzelOpen: number | null;
  /** Rooms per board status (needs ROOMS_READ). */
  rooms: NavRoomStatusCounts | null;
  /**
   * Dirty or in-progress rooms with no cleaner assigned and not deferred to a later day:
   * the same rooms as the "Unassigned" column of the assignment board (needs ASSIGNMENT_READ).
   */
  roomsUnassigned: number | null;
};
