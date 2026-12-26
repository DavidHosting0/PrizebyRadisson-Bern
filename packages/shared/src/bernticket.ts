/**
 * BernTicket (guest tickets on Bern's Puma platform): API shapes shared by the
 * API, the web app and the PrizeBern panel extension.
 */

/** Error `code` when Puma asks for a 2FA code; any signed-in user can enter it. */
export const BERN_TICKET_2FA_REQUIRED = 'BERN_TICKET_2FA_REQUIRED';

/**
 * One format for EMMA reservation numbers on Puma: without leading zeros.
 * EMMA stores "0175792544" and shows "175792544"; Puma takes those for two
 * different bookings, so a guest would get two tickets.
 */
export function normalizeBernTicketBookingNumber(raw: string | null | undefined): string {
  return (raw ?? '').trim().replace(/^0+(?=\d)/, '');
}

export type BernTicketStatus = 'CREATED' | 'PRINTED' | 'IMPORTED' | 'INVALIDATED';
export type BernTicketSource = 'CREATED' | 'IMPORTED';
export type BernTicketType = 'SINGLE' | 'GROUP';

/** Puma's own booking state (from the status sync). */
export type BernTicketPlatformState = 'CREATED' | 'REDEEMED' | 'CANCELLED' | 'EXPIRED' | string;

export type BernTicketDto = {
  id: string;
  /** Puma booking id. */
  externalId: string | null;
  guestName: string;
  bookingNumber: string | null;
  otaNumber: string | null;
  /** YYYY-MM-DD */
  validFrom: string | null;
  /** YYYY-MM-DD */
  validTo: string | null;
  ticketsAmount: number;
  activationCode: string | null;
  status: BernTicketStatus;
  source: BernTicketSource;
  platformState: BernTicketPlatformState | null;
  platformStateUpdatedAt: string | null;
  redeemedAt: string | null;
  createdBy: { id: string | null; name: string | null; email: string | null } | null;
  createdAt: string;
  updatedAt: string;
};

export type BernTicketListResponse = { items: BernTicketDto[]; total: number };

export type BernTicketStats = {
  total: number;
  byStatus: Record<BernTicketStatus, number>;
  recent: BernTicketDto[];
};

export type BernTicketCreateBody = {
  guestName: string;
  bookingNumber?: string;
  otaNumber?: string;
  /** YYYY-MM-DD */
  validFrom: string;
  /** YYYY-MM-DD */
  validTo: string;
  ticketsAmount?: number;
};

export type BernTicketUpdateBody = {
  guestName: string;
  bookingNumber?: string;
  validFrom: string;
  validTo: string;
  ticketsAmount: number;
  ticketType?: BernTicketType;
};

/** One guest per missing ticket when a PDF is requested. */
export type BernTicketPdfGuest = {
  guestFirstName: string;
  guestName: string;
  /** YYYY-MM-DD */
  guestBirthDate: string;
};

export type BernTicketPdfBody = Partial<BernTicketPdfGuest> & {
  /** Download this Puma ticket instead of the first one. */
  ticketIdOverride?: string;
  desiredTicketCount?: number;
  /** Incomplete entries are ignored. */
  guestEntries?: Partial<BernTicketPdfGuest>[];
};

/** Response header with the other Puma ticket ids of the booking (comma separated). */
export const BERN_TICKET_REMAINING_IDS_HEADER = 'X-BernTicket-Remaining-Ids';

/** One row of an arrival list after the Excel column mapping. */
export type BernImportRow = {
  guestName: string;
  bookingNumber: string;
  otaNumber: string;
  guestEmail: string;
  /** YYYY-MM-DD */
  validFrom: string;
  validTo: string;
  ticketsAmount: number;
  numberOfAdults: number;
  numberOfTeens: number;
  numberOfChildren: number;
  numberOfBabys: number;
  typeOfTicket: BernTicketType | '';
};

export type BernTicketImportSummary = {
  id: string;
  createdAt: string;
  originalFileName: string | null;
  ticketType: string | null;
  rowCount: number;
  ticketCount: number;
  importedAt: string | null;
  createdByName: string | null;
  createdByEmail: string | null;
};

export type BernTicketImportDetail = BernTicketImportSummary & {
  ticketIds: string[];
  rows: BernImportRow[];
};

export type BernTicketImportResult = {
  imported: number;
  ticketIds: string[];
  importId?: string;
  /** Reservations that already had a ticket: nothing was created for them. */
  existing?: number;
  errors?: Array<{ bookingNumber: string; error: string }>;
};

/** Admin → BernTicket: connection state of the Puma session. */
export type BernTicketConnectionStatus = {
  configured: boolean;
  baseUrl: string;
  username: string | null;
  apiTokenSet: boolean;
  mode: 'API_TOKEN' | 'LOGIN';
  hostId: string | null;
  tokenValid: boolean;
  tokenExpiresInSeconds: number;
  pending2FA: boolean;
  pending2FAType: 'email' | 'totp' | null;
  cycleTls: boolean;
  lastSync: {
    at: string;
    checked: number;
    updated: number;
    errors: number;
    skipped?: string;
    /** Tickets that were on Puma but missing in our list, added since the API started. */
    recovered?: number;
    /** Why missing tickets could not be looked up on Puma. */
    recoverProblem?: string;
  } | null;
};

/** Admin → BernTicket: Puma access as stored (secrets only as flags). */
export type BernTicketPumaMeta = {
  baseUrl: string | null;
  username: string | null;
  hasPassword: boolean;
  hasApiToken: boolean;
  hostId: string | null;
  env: {
    baseUrl: string | null;
    username: string | null;
    hasPassword: boolean;
    hasApiToken: boolean;
    hostId: string | null;
    useCycleTls: boolean;
  };
  defaultBaseUrl: string;
};
