/** Shared types and helpers for the Puzzel pages (API: apps/api/src/puzzle). */

export type PuzzelTicketStatus = 'OPEN' | 'PENDING' | 'ON_HOLD' | 'RESOLVED' | 'CLOSED' | 'ERROR' | 'UNKNOWN';

export type PuzzelCategory =
  | 'RECHNUNG_ANGEFRAGT'
  | 'RECHNUNGSKORREKTUR'
  | 'MEHRERE_RECHNUNGSANFRAGEN'
  | 'SONSTIGES'
  | 'SPAM';

export const PUZZEL_CATEGORIES: PuzzelCategory[] = [
  'RECHNUNG_ANGEFRAGT',
  'RECHNUNGSKORREKTUR',
  'MEHRERE_RECHNUNGSANFRAGEN',
  'SONSTIGES',
  'SPAM',
];

export type PuzzelBucket = 'active' | 'closed' | 'other';

/** The view a ticket belongs to (API: ACTIVE_TICKET_STATUSES, CLOSED_TICKET_STATUSES). */
export function bucketOf(status: PuzzelTicketStatus): PuzzelBucket {
  if (status === 'OPEN' || status === 'PENDING' || status === 'ON_HOLD') return 'active';
  return status === 'RESOLVED' || status === 'CLOSED' ? 'closed' : 'other';
}

/** sessionStorage key: the ticket list URL with its filters, for the "back" link. */
export const PUZZEL_LIST_URL_KEY = 'puzzel:listUrl';

export type PuzzelSyncRun = {
  id: string;
  status: 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  trigger: string;
  startedAt: string;
  finishedAt: string | null;
  ticketsSeen: number;
  ticketsUpdated: number;
  messagesLoaded: number;
  error: string | null;
};

export type PuzzelSessionState = {
  hasSession: boolean;
  savedAt: string | null;
  lastLoginAt: string | null;
  failedLogins: number;
  lastLoginError: string | null;
  loginPausedUntil: string | null;
};

export type PuzzelLoginMeta = {
  email: string | null;
  hasPassword: boolean;
  hasTotpSecret: boolean;
};

export type PuzzelTeam = { id: string; puzzelId: number; name: string; syncEnabled: boolean };

/** One hotel in the Puzzel list = one switched-on Puzzel team (e.g. Bern, Hamburg-City). */
export type PuzzelHotel = {
  teamId: string;
  puzzelId: number;
  /** Short name, e.g. "Hamburg-City". */
  label: string;
  /** The hotel everyone with Puzzel access sees (Bern). */
  home: boolean;
  counts: Record<PuzzelBucket, number>;
};

/** localStorage key: the hotel last chosen in the Puzzel list (team id). */
export const PUZZEL_HOTEL_KEY = 'puzzel:hotel';

export type PuzzelOverview = {
  teams: PuzzelTeam[];
  /** All hotels this user sees together. */
  counts: Record<PuzzelBucket, number>;
  /** Hotels this user may switch between, home first (missing from an older API). */
  hotels?: PuzzelHotel[];
  canSwitchHotel?: boolean;
  lastRun: PuzzelSyncRun | null;
  lastSuccessAt: string | null;
  syncRunning: boolean;
  login: PuzzelLoginMeta;
  session: PuzzelSessionState;
  aiConfigured: boolean;
  /** The list is not kept current: the automatic sync is off, or none has worked for a while. */
  stale?: 'off' | 'late' | null;
  /** The AI refuses every request (key, credit, limit). */
  aiStopped?: boolean;
  /** May this person send, and is sending switched on (missing from an older API)? */
  permissions?: PuzzelPermissions;
  settings: { autoSync: boolean; syncMinutes: number; timeZone: string; closedDays: number };
};

/** signatureName: the name Puzzel replies from this user are signed with. */
export type PuzzelPermissions = { enabled: boolean; canAct: boolean; signatureName: string };

/** Replies on their way, sent today, and not sent (API: puzzel-outbox.ts). */
export type PuzzelOutbox = {
  sending: number;
  sentToday: number;
  problems: { ticketId: string; reference: string; subject: string; unclear: boolean; forward: boolean; error: string | null }[];
};

export type ReservationField =
  | 'guestName'
  | 'otherGuestNames'
  | 'guestEmail'
  | 'reservationNumber'
  | 'bookingReference'
  | 'bookingPlatform'
  | 'arrivalDate'
  | 'departureDate'
  | 'periodFrom'
  | 'periodTo'
  | 'datesText'
  | 'nights'
  | 'roomNumber'
  | 'invoiceNumber'
  | 'amount'
  | 'companyName';
/** Fields missing from older analyses are undefined. */
export type ReservationKeys = Record<ReservationField, string | null | undefined>;

export type LookupKind =
  | 'reservationNumber'
  | 'invoiceNumber'
  | 'bookingReference'
  | 'guestArrival'
  | 'guestDeparture'
  | 'roomArrival'
  | 'companyArrival'
  | 'guestName';
/** exact: one reservation; strong: almost always one; weak: a person has to pick. */
export type LookupKey = { kind: LookupKind; strength: 'exact' | 'strong' | 'weak'; values: Partial<ReservationKeys> };

export type InvoiceChange = { field: string; value: string | null; note: string | null };

/** One invoice or booking the guest asks about, as the AI read it. */
export type GuestRequest = {
  action: string;
  label: string;
  reservation: ReservationKeys;
  changes: InvoiceChange[];
  sendTo: string | null;
  /** The mail means all stays of the guest, or all rooms of a booking, not one of them. */
  allStays?: boolean;
  /** How to find the reservation, best first (from the API). */
  lookup?: { keys: LookupKey[]; enough: boolean };
};

export type ReplyKind = 'invoice_attached' | 'ask_for_details' | 'answer_only' | 'decline';

/** What a ticket is about, most important first (analyses from before topics have none). */
export const TICKET_TOPICS = [
  'invoice',
  'payment',
  'refund',
  'complaint',
  'cancellation',
  'booking',
  'reconfirmation',
  'lost_and_found',
  'tax',
  'information',
  'advertising',
  'other',
] as const;
export type TicketTopic = (typeof TICKET_TOPICS)[number];

const INVOICE_CATEGORIES: PuzzelCategory[] = ['RECHNUNG_ANGEFRAGT', 'RECHNUNGSKORREKTUR', 'MEHRERE_RECHNUNGSANFRAGEN'];

/** The topics the category does not already say ("invoice" on an invoice ticket, "advertising" on spam, "other"). */
export function extraTopics(category: PuzzelCategory, topics: TicketTopic[] | undefined): TicketTopic[] {
  return (topics ?? []).filter(
    (topic) =>
      !(topic === 'invoice' && INVOICE_CATEGORIES.includes(category)) && !(topic === 'advertising' && category === 'SPAM') && topic !== 'other',
  );
}

/** The steps of a reservation search plan (API: puzzel-search-plan.ts). */
export type SearchStepKind =
  | 'reservationNumber'
  | 'invoiceNumber'
  | 'bookingReference'
  | 'bookingReferenceStay'
  | 'guestArrival'
  | 'guestDeparture'
  | 'otherGuestStay'
  | 'roomArrival'
  | 'addressStay'
  | 'companyArrival'
  | 'guestPeriod'
  | 'guestMailWindow'
  | 'guestAfterMail'
  | 'addressPeriod'
  | 'addressName'
  | 'otherGuestMailWindow'
  | 'companyMailWindow'
  | 'similarStay'
  | 'guestEarlier'
  | 'similarPeriod';

export type SearchStepOutcome = 'found' | 'several' | 'conflict' | 'none' | 'unsupported' | 'error' | 'skipped';

export type SearchStepRun = {
  kind: SearchStepKind;
  strength: 'exact' | 'strong' | 'weak';
  query:
    | { by: 'number'; numberKind: 'reservationNumber' | 'invoiceNumber' | 'bookingReference'; value: string }
    | { by: 'stay'; from: string; to: string; lastName: string | null; roomNumber: string | null }
    | { by: 'address'; address: string; from: string; to: string };
  match: {
    names: string[];
    /** The names may be spelled differently ("Meyer" and "MEIER"). */
    similar?: boolean;
    companyName: string | null;
    roomNumber: string | null;
    reference: string | null;
    arrivalDate: string | null;
    departureDate: string | null;
  };
  /** German, for the script and the log. */
  text: string;
  outcome: SearchStepOutcome;
  hits: number;
};

/** Why the sender of the mail fits the reservation that was found, or why not (API: puzzel-sender-check.ts). */
export type SenderReason = 'hotel' | 'email' | 'colleague' | 'company' | 'name' | 'code' | 'name_only' | 'other_email' | 'last_name' | 'stranger';

/** reason: null when the person may not see reservations. "stranger" fits: nothing in common with the guest, and nothing is said about it. */
export type SenderCheck = { fits: boolean; reason: SenderReason | null };

export type ReservationHit = {
  reservationId: string;
  label: string;
  /** Only where several stays belong to one request: another guest can have the same name. */
  sender?: SenderCheck | null;
  /** Null (or missing in older searches) when PrizeBern has no data for it. */
  stay?: {
    guestName: string | null;
    arrivalDate: string | null;
    departureDate: string | null;
    roomNumber: string | null;
    companies: string[];
    references: string[];
  } | null;
};

export type ReservationSearchResult = {
  requestIndex: number;
  status: 'found' | 'choose' | 'not_found' | 'skipped';
  via: SearchStepKind | null;
  /** Null when the person may not see reservations. */
  match: ReservationHit | null;
  /** Further stays a person confirmed for the same request, by arrival (missing in older searches). */
  more?: ReservationHit[];
  /** A person said that this is the one. */
  confirmed?: boolean;
  candidates: ReservationHit[];
  /** Missing when it was not compared (older searches). With several stays: one that does not fit, if there is one. */
  sender?: SenderCheck | null;
  note: string | null;
  steps: SearchStepRun[];
};

/** Which reservation a person confirmed or marked as wrong, and who. */
export type ReservationDecisionInfo = { reservationId: string; requestIndex: number; byName: string | null; at: string };

export type ReservationSearch = {
  searchedAt: string;
  source: string;
  mailDay: string | null;
  results: ReservationSearchResult[];
};

export type PuzzelAnalysisDetails = {
  schemaVersion?: 2 | 3;
  topics?: TicketTopic[];
  invoiceAction?: string;
  urgency?: 'critical' | 'high' | 'normal' | 'low';
  issueLabel?: string;
  requests?: GuestRequest[];
  /** So many more reservations the mail names than fit into requests. */
  requestsLeftOut?: number;
  missingInfo?: string[];
  otherDetails?: string[];
  guestLanguage?: string;
  /** Null as long as no reply is written, and for analyses made before prepared replies. */
  replyKind?: ReplyKind | null;
  /** Set (or null, not written yet) when the reply is written after the reservation search; missing in older analyses. */
  replyBasis?: string | null;
  rationale?: string;
  confidence?: 'high' | 'medium' | 'low';
  /** The search in the stored EMMA reservations; null until it ran. */
  reservationSearch?: ReservationSearch | null;
};

/** Why the person who gets the reply may not belong to the reservations that were found, each reason once (texts: search.sender). all: to none of them. */
export function senderDoubts(details: PuzzelAnalysisDetails | null | undefined): { reasons: string[]; all: boolean } {
  const found = (details?.reservationSearch?.results ?? []).filter((r) => r.status === 'found');
  const doubted = found.filter((r) => r.sender?.fits === false);
  return { reasons: [...new Set(doubted.map((r) => r.sender?.reason ?? 'hidden'))], all: doubted.length === found.length };
}

/** A reservation was found, but the person who gets the reply may not belong to it. */
export const senderInDoubt = (details: PuzzelAnalysisDetails | null | undefined): boolean => senderDoubts(details).reasons.length > 0;

/** Reservations of one request that are offered, and that can be confirmed in one go (API: MAX_STAYS). */
export const MAX_STAYS = 15;

/** The stays of one request: the one that was found, and further ones confirmed with it. */
export const staysOf = (r: Pick<ReservationSearchResult, 'match' | 'more'>): ReservationHit[] => (r.match ? [r.match, ...(r.more ?? [])] : []);

/** More than one of the offered reservations can be right: all stays are meant, or they are the rooms of one booking. */
export function severalCanFit(request: Pick<GuestRequest, 'allStays'> | undefined, candidates: ReservationHit[]): boolean {
  if (!candidates.length) return false;
  if (request?.allStays) return true;
  const [first, ...rest] = candidates;
  return rest.length > 0 && (first.stay?.references ?? []).some((ref) => rest.every((c) => c.stay?.references.includes(ref)));
}

/** Found by itself, not confirmed yet, and nothing speaks against it: can be confirmed with one click. */
export function readyToConfirm(details: PuzzelAnalysisDetails | null | undefined): ReservationSearchResult[] {
  return (details?.reservationSearch?.results ?? []).filter((r) => r.status === 'found' && r.match && !r.confirmed && r.sender?.fits !== false);
}

/** Where a prepared reply stands; also shown in the ticket list. */
export type DraftState =
  | 'ready'
  | 'needs_invoice'
  | 'invoice_running'
  | 'invoice_failed'
  | 'outdated'
  | 'sending'
  | 'sent'
  | 'send_failed'
  | 'send_unclear'
  | 'discarded'
  | 'superseded';

export type InvoiceStep = 'NOT_NEEDED' | 'TODO' | 'RUNNING' | 'DONE' | 'FAILED';

/** The reply prepared from the analysis. A person checks it and sends it. */
export type PuzzelDraft = {
  id: string;
  state: DraftState;
  editable: boolean;
  kind: ReplyKind;
  text: string;
  aiText: string;
  edited: boolean;
  editedByName: string | null;
  editedAt: string | null;
  invoiceStep: InvoiceStep;
  invoiceNote: string | null;
  reservations: { requestIndex: number; reservationId: string; label: string; note?: string }[] | null;
  attachments: PuzzelAttachmentMeta[];
  closedByName: string | null;
  closedAt: string | null;
  sent: { actionId: string; status: PuzzelActionStatus; byName: string | null; finishedAt: string | null; error: string | null } | null;
  /** The status that fits after sending; a person can choose another one. */
  suggestedStatus?: PuzzelSettableStatus;
  createdAt: string;
  updatedAt: string;
};

export type ListReservationStatus = 'found' | 'choose' | 'not_found';

export type PuzzelTicketRow = {
  id: string;
  reference: string;
  subject: string;
  status: PuzzelTicketStatus;
  priority: string | null;
  channel: string | null;
  fromText: string | null;
  assignedName: string | null;
  tags: string[];
  unread: boolean;
  slaOverdue: boolean;
  respondBy: string | null;
  resolveBy: string | null;
  openedAt: string | null;
  lastActivityAt: string | null;
  lastInboundAt: string | null;
  messagesLoadedAt: string | null;
  team: { id: string; name: string } | null;
  analysis: {
    category: PuzzelCategory;
    /** Null for people who may not open tickets. */
    summary: string | null;
    /** Only what the list shows; the rest comes with the ticket itself. */
    details: Pick<PuzzelAnalysisDetails, 'topics' | 'urgency'> | null;
    /** What is left to do about the reservations; null when none was searched (missing from an older API). */
    reservationStatus?: ListReservationStatus | null;
    /** Not for billing: to be forwarded, not answered (missing from an older API). */
    forward?: boolean;
    updatedAt: string;
  } | null;
  _count: { messages: number };
  /** State of the prepared reply, if there is one. */
  draftState?: DraftState | null;
};

/** Why another ticket belongs to this one, strongest first (API: puzzel-ticket-search.ts). */
export type RelatedReason = 'reservation' | 'number' | 'sender' | 'guest';

export type RelatedTicket = {
  id: string;
  reference: string;
  subject: string;
  status: PuzzelTicketStatus;
  openedAt: string | null;
  lastActivityAt: string | null;
  /** Set only when it is another hotel's ticket. */
  hotel: string | null;
  reasons: RelatedReason[];
};

/** An email split into simple parts by the API (no HTML reaches the page). */
export type EmailBlock =
  | { kind: 'text'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'table'; rows: string[][] };

export type EmailBody = { blocks: EmailBlock[]; quoted: EmailBlock[]; notices: string[] };

export type PuzzelMessage = {
  id: string;
  puzzelEmailId: number;
  direction: 'INBOUND' | 'OUTBOUND';
  sentAt: string | null;
  sentAtText: string | null;
  subject: string | null;
  fromName: string | null;
  fromAddress: string | null;
  toText: string | null;
  ccText: string | null;
  bodyText: string;
  /** Formatted body; missing only from an API older than the page. */
  body?: EmailBody;
  attachmentCount: number;
};

/** The formatted body, or paragraphs of the plain text as a fallback. */
export function bodyOf(m: PuzzelMessage): EmailBody {
  if (m.body) return m.body;
  const blocks = m.bodyText
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((text): EmailBlock => ({ kind: 'text', text }));
  return { blocks, quoted: [], notices: [] };
}

/** Rough length of the visible text, to decide when to fold a long email. */
export function blocksLength(blocks: EmailBlock[]): number {
  return blocks.reduce((n, b) => {
    if (b.kind === 'list') return n + b.items.join(' ').length;
    if (b.kind === 'table') return n + b.rows.flat().join(' ').length;
    return n + b.text.length;
  }, 0);
}

/** One line of the email for a folded card. */
export function blocksSnippet(blocks: EmailBlock[], max = 140): string {
  const text = blocks
    .map((b) => (b.kind === 'list' ? b.items.join(', ') : b.kind === 'table' ? b.rows.map((r) => r.join(' ')).join(' · ') : b.text))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()} …` : text;
}

export type PuzzelActionType = 'ASSIGN' | 'REPLY' | 'STATUS';
export type PuzzelActionStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'UNKNOWN';

/** An assign, status change or reply that PrizeBern carries out in Puzzel. */
export type PuzzelAction = {
  id: string;
  type: PuzzelActionType;
  status: PuzzelActionStatus;
  requestedByUserId: string;
  requestedByName: string | null;
  payload: Record<string, unknown> | null;
  result: Record<string, unknown> | null;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
};

/** Statuses PrizeBern can set in Puzzel. */
export const SETTABLE_STATUSES = ['OPEN', 'PENDING', 'ON_HOLD', 'RESOLVED'] as const;
export type PuzzelSettableStatus = (typeof SETTABLE_STATUSES)[number];

export const isActionBusy = (a: PuzzelAction) => a.status === 'QUEUED' || a.status === 'RUNNING';

/** One key per click, so a double click or a retried request queues the action only once. */
export function newDedupeKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A file uploaded for a reply (content stays on the server until the reply is sent). */
export type PuzzelAttachmentMeta = {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  /** INVOICE: made by PrizeBern (later from EMMA). */
  source?: 'UPLOAD' | 'INVOICE';
  /**
   * Who a fetched invoice is made out to; missing when that is not known.
   * name and recipient: null and empty when that cannot be read for sure.
   * before: as EMMA wrote it, null when nothing was changed, empty when it was
   * but this person may not see what stood there. hint: what to look at.
   */
  invoice?: { name: string | null; recipient: string[]; before: string[] | null; hint: string | null };
};

export const ATTACHMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS = 15;

export function formatBytes(n: number, locale: string): string {
  if (n < 1024) return `${n} B`;
  const kb = n / 1024;
  if (kb < 1024) return `${Math.round(kb).toLocaleString(locale)} KB`;
  return `${(kb / 1024).toLocaleString(locale, { maximumFractionDigits: 1 })} MB`;
}

/** The reply text speaks of an attachment (de, en, fr, it, es, pt). Only for a hint. */
export function mentionsAttachment(text: string): boolean {
  return /\b(anhang|angehängt|beigefügt|beiliegend|attach\w*|enclosed|pièce jointe|ci-joint|allegat\w*|adjunt\w*|anexo|em anexo)\b/i.test(text);
}

/** How often the reservation search was right, judged by what people confirmed (API: puzzel-reservation-decision.ts). */
export type PuzzelSearchQuality = { right: number; suggested: number; wrong: number; notFound: number; days: number };

/** The EMMA sign-in of a hotel other than Bern, for its Puzzel tickets only. Never a password. */
export type PuzzelHotelEmma = {
  teamId: string;
  hotel: string;
  hotelId: string | null;
  sapUser: string | null;
  hasSapPassword: boolean;
  operatorCode: string | null;
  hasOperatorPassword: boolean;
  stored: boolean;
  /** Why it cannot be used; null when it is complete. */
  problem: string | null;
  signedInAt: string | null;
  lastError: string | null;
  /** The server waits for a person after several refusals. */
  stopped: boolean;
  pausedUntil: string | null;
  /** The last test; result null while it runs. Missing only from an API older than the page. */
  test?: { step: string | null; result: PuzzelHotelEmmaTest | null } | null;
};

export type PuzzelHotelEmmaTest =
  /** was: the id that had been entered; EMMA knows the hotel as hotelId, which is stored now. bernSignedIn null: Bern was not signed in before either. */
  | { ok: true; hotelId: string; was: string | null; arrivals: number; attempts: number; bernSignedIn: boolean | null }
  | { ok: false; error: string };

export type PuzzelActionSettings = { actionsEnabled: boolean };

export type PuzzelTicketDetail = Omit<PuzzelTicketRow, 'analysis' | '_count' | 'draftState'> & {
  actions: PuzzelAction[];
  /** Missing only from an API older than the page. */
  draft?: PuzzelDraft | null;
  permissions: PuzzelPermissions;
  assignedPuzzelUserId: number | null;
  messagesComplete: boolean;
  messagesStale: boolean;
  /** No analysis yet, or not for these emails: opening the ticket asks for one. */
  analysisDue?: boolean;
  /** The AI is reading the ticket right now, maybe for somebody else. */
  analysisRunning?: boolean;
  /** EMMA has not answered yet, so "not found" does not count and there is no prepared reply. */
  waitsForEmma?: boolean;
  /** available: the reservation search runs for this ticket's hotel; detailsHidden: no right to see reservations. */
  reservationSearch?: {
    available: boolean;
    detailsHidden: boolean;
    /** May say which reservation is the right one. */
    canDecide?: boolean;
    /** Confirming also fetches the invoices from the hotel system. */
    fetchesInvoices?: boolean;
    /** The hotel's EMMA sign-in was stopped; an admin has to test it. */
    waitsForAdmin?: boolean;
    confirmed?: ReservationDecisionInfo[];
    rejected?: ReservationDecisionInfo[];
  };
  /** Where the newest mail can be forwarded; suggested: it is not for billing. Null when it cannot be forwarded (again). */
  forward?: { to: string; suggested: boolean } | null;
  ticketUrl: string;
  messages: PuzzelMessage[];
  analysis: {
    category: PuzzelCategory;
    summary: string;
    suggestedReply: string | null;
    details: PuzzelAnalysisDetails | null;
    model: string;
    updatedAt: string;
  } | null;
};

/** Dot colour per status; text stays neutral. */
export const STATUS_DOT: Record<PuzzelTicketStatus, string> = {
  OPEN: 'bg-action',
  PENDING: 'bg-warning',
  ON_HOLD: 'bg-sidebar-muted',
  RESOLVED: 'bg-success',
  CLOSED: 'bg-success/60',
  ERROR: 'bg-danger',
  UNKNOWN: 'bg-sidebar-muted/60',
};

/** Nest error bodies are JSON with a `message`; show only that. */
export function apiErrorText(e: unknown, fallback: string): string {
  const raw = e instanceof Error ? e.message : String(e ?? '');
  try {
    const parsed = JSON.parse(raw) as { message?: unknown };
    if (typeof parsed.message === 'string' && parsed.message.trim()) return parsed.message;
    if (Array.isArray(parsed.message) && parsed.message.length) return String(parsed.message[0]);
  } catch {
    /* not JSON */
  }
  return raw && raw.length < 200 && !raw.trimStart().startsWith('<') ? raw : fallback;
}

/** Ticket list: time today, weekday this week, date otherwise. */
export function formatActivity(iso: string | null, locale: string): string {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const days = (now.getTime() - d.getTime()) / 86_400_000;
  if (days < 6 && days > 0) return d.toLocaleDateString(locale, { weekday: 'short', day: '2-digit', month: '2-digit' });
  return d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: d.getFullYear() === now.getFullYear() ? undefined : '2-digit' });
}

export function formatDateTimeShort(iso: string | null, locale: string): string {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  return d.toLocaleString(locale, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** "22.12., 12:00"; the year only when it is not this year. */
export function formatDateTimeCompact(iso: string | null, locale: string): string {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  const year = d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric';
  return d.toLocaleString(locale, { day: '2-digit', month: '2-digit', year, hour: '2-digit', minute: '2-digit' });
}

/** "in 11 days", "2 hours ago": in the page's language. */
export function relativeTime(iso: string | null, locale: string, now = Date.now()): string | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  const diff = t - now;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), 'minute');
  if (abs < 86_400_000) return rtf.format(Math.round(diff / 3_600_000), 'hour');
  return rtf.format(Math.round(diff / 86_400_000), 'day');
}

/** A date the AI read from an email: "2026-12-10" or "10.12.2026". */
export function parseLooseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  const dmy = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(value.trim());
  const d = iso ? new Date(+iso[1], +iso[2] - 1, +iso[3]) : dmy ? new Date(+dmy[3], +dmy[2] - 1, +dmy[1]) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

export function languageName(code: string | undefined, locale: string): string | null {
  if (!code) return null;
  try {
    return new Intl.DisplayNames([locale], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Email HTML for a sandboxed iframe: no scripts (sandbox without
 * allow-scripts), and a CSP that blocks every network load, so remote
 * images and tracking pixels stay off.
 */
export function emailSrcDoc(raw: string): string {
  // The email's own <meta> (e.g. refresh to an external page) and <base> tags must not apply.
  const html = raw.replace(/<\s*(meta|base)\b[^>]*>/gi, '');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:"><base target="_blank"><style>body{margin:12px;font-family:system-ui,sans-serif;font-size:14px;color:#1e293b;background:#fff;word-break:break-word}img{max-width:100%;height:auto}</style></head><body>${html}</body></html>`;
}
