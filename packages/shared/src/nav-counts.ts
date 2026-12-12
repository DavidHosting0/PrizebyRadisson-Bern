/**
 * Small numbers shown next to pages in the reception sidebar.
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
};
