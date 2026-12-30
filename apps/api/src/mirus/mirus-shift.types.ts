export type MirusShift = {
  /** Stable external id (Person UUID or normalized name). Stored in FavurUserMap.favurUserId. */
  externalUserId: string;
  displayName: string;
  startsAt: Date;
  endsAt: Date;
  /** Shift code ("F1", "HSP", …). */
  label?: string | null;
  /** Note of the shift: a changed time, a task, … */
  note?: string | null;
  sourceId: string;
};
