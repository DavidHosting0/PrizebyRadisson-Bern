import type { FrontOfficeBackupReservationRow } from '@housekeeping/shared';

/** The guest, or the reservation number while EMMA has no name for it. */
export function backupGuestName(row: FrontOfficeBackupReservationRow): string {
  return row.mainGuestName ?? `#${row.reservationId}`;
}

/** "Folio 1: 8.60 · Folio 2: 118.18" */
export function backupFolioSplit(row: FrontOfficeBackupReservationRow): string {
  return row.balanceFolios.map((f) => `Folio ${Number(f.folio) || f.folio}: ${f.amount}`).join(' · ');
}
