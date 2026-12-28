export type EmmaBackupModeReason = 'push' | 'reservation_sync' | 'manual';

export type EmmaBackupModeState = {
  active: boolean;
  reasons: EmmaBackupModeReason[];
  since: string | null;
  manual: boolean;
  /** Automatic failures exist but are tolerated (night audit 02:00–07:00, <30 min). */
  nightAuditGrace?: boolean;
};

export type EmmaPushAlertState = {
  active: boolean;
  since: string | null;
  pendingCount: number;
  lastError: string | null;
};

export type EmmaIntegrationStatus = {
  backupMode: EmmaBackupModeState;
  pushAlert: EmmaPushAlertState;
  message: string | null;
};

export type FrontOfficeBackupFreshness = {
  generatedAt: string;
  reservationsLastSyncedAt: string | null;
  reservationsLastSyncStatus: 'ok' | 'error' | 'running' | null;
  reservationsLastSyncError: string | null;
  /** Last successful EMMA room-status sync (authoritative board freshness). */
  roomsLastStatusSyncedAt: string | null;
  roomsNewestEmmaSyncedAt: string | null;
  roomsOldestEmmaSyncedAt: string | null;
};

export type FrontOfficeBackupRoomRow = {
  roomId: string;
  roomNumber: string;
  floor: number | null;
  derivedStatus: 'OUT_OF_ORDER' | 'DIRTY' | 'IN_PROGRESS' | 'CLEAN' | 'INSPECTED';
  outOfOrder: boolean;
  emmaStatusCode: string | null;
  emmaStatusLabel: string | null;
  cleaningDeclaredAt: string | null;
  emmaSyncedAt: string | null;
  updatedAt: string;
};

export type FrontOfficeBackupReservationRow = {
  id: string;
  reservationId: string;
  mainGuestName: string | null;
  roomId: string | null;
  roomNumber: string | null;
  arrivalDate: string;
  departureDate: string;
  checkIn: boolean;
  checkOut: boolean;
  checkInQueue: boolean;
  inTodayArrivals: boolean;
  /** Open amount of all folios with currency. Null = not known, which is not the same as nothing to pay. */
  balance: string | null;
  /** True when that amount is not zero. */
  balanceOpen: boolean;
  /** Filled when a folio other than the guest's (01) has an amount open, e.g. what the company or the portal pays. */
  balanceFolios: { folio: string; amount: string }[];
  /** When EMMA was asked for the amount. Null without one. */
  balanceFetchedAt: string | null;
  syncedAt: string;
};

export type FrontOfficeBackupSharedRoom = {
  roomNumber: string;
  reservations: FrontOfficeBackupReservationRow[];
};

export type FrontOfficeBackupOverview = {
  freshness: FrontOfficeBackupFreshness;
  rooms: FrontOfficeBackupRoomRow[];
  checkedIn: FrontOfficeBackupReservationRow[];
  pendingCheckIn: FrontOfficeBackupReservationRow[];
  sharedRooms: FrontOfficeBackupSharedRoom[];
};

export type EmmaUpdateRunStatus = 'running' | 'ok' | 'partial' | 'error';

/** Why a dossier could not be fully refreshed from EMMA. */
export type EmmaUpdateWarning = 'detail' | 'folio' | 'both' | 'missing';

export type EmmaUpdateGuest = {
  main: boolean;
  title: string | null;
  firstName: string | null;
  surname: string | null;
  name: string | null;
  mail: string | null;
  telephone: string | null;
  mobile: string | null;
  street: string | null;
  houseNumber: string | null;
  postalCode: string | null;
  city: string | null;
  country: string | null;
  nationality: string | null;
  birthDate: string | null;
  docType: string | null;
  docNumber: string | null;
  docExpiry: string | null;
  vip: string | null;
};

export type EmmaUpdateCard = {
  holder: string | null;
  mask: string | null;
  brand: string | null;
  expiry: string | null;
  virtual: boolean;
};

export type EmmaUpdatePreAuth = {
  amount: string | null;
  status: string | null;
  date: string | null;
};

export type EmmaUpdateCharge = {
  date: string | null;
  concept: string | null;
  description: string | null;
  amount: string | null;
};

export type EmmaUpdateFolio = {
  folioId: string;
  amountDue: string | null;
  charges: EmmaUpdateCharge[];
};

/** One structured page per open check-in. */
export type EmmaUpdateDossier = {
  reservationId: string;
  roomNumber: string | null;
  guestName: string | null;
  arrivalDate: string;
  departureDate: string;
  nights: number | null;
  roomType: string | null;
  mealPlan: string | null;
  adults: number | null;
  company: string | null;
  travelAgent: string | null;
  rateCode: string | null;
  rateDescription: string | null;
  currency: string | null;
  guests: EmmaUpdateGuest[];
  cards: EmmaUpdateCard[];
  preAuths: EmmaUpdatePreAuth[];
  folios: EmmaUpdateFolio[];
  openBalance: string | null;
  warning: EmmaUpdateWarning | null;
  refreshedAt: string;
};

export type EmmaUpdateReservationSummary = {
  reservationId: string;
  roomNumber: string | null;
  guestName: string | null;
  openBalance: string | null;
  warning: EmmaUpdateWarning | null;
};

export type EmmaUpdateRunSummary = {
  id: string;
  status: EmmaUpdateRunStatus;
  createdAt: string;
  finishedAt: string | null;
  total: number;
  done: number;
  errorCount: number;
  errorSummary: string | null;
};

export type EmmaUpdateRunDetail = EmmaUpdateRunSummary & {
  reservations: EmmaUpdateReservationSummary[];
};
