import { isActionBusy, readyToConfirm, senderInDoubt, staysOf, type PuzzelAction, type PuzzelAttachmentMeta, type PuzzelDraft, type PuzzelMessage, type PuzzelTicketDetail } from './puzzel';

/**
 * The rules of the three steps list → read → check and send: what is prepared
 * by itself on the check page, what stops a reply from going out, and when the
 * Enter key counts. No React and no network, so they are tested on their own.
 */

export const ACTIVE_STATUSES: readonly string[] = ['OPEN', 'PENDING', 'ON_HOLD'];
/** Tickets Puzzel still lets us answer. */
export const REPLY_STATUSES: readonly string[] = [...ACTIVE_STATUSES, 'RESOLVED'];
const PDF = 'application/pdf';

export const pdfsOf = (files: PuzzelAttachmentMeta[]): PuzzelAttachmentMeta[] => files.filter((f) => f.mimeType === PDF);

// ---------------------------------------------------------------------------
// Preparing
// ---------------------------------------------------------------------------

export type AutoStep =
  | { kind: 'search'; key: string }
  | { kind: 'confirm'; key: string; reservations: { requestIndex: number; reservationId: string }[] }
  | { kind: 'invoice'; key: string };

type StepTicket = Pick<PuzzelTicketDetail, 'status' | 'analysis' | 'draft' | 'reservationSearch'> & { analysisDue?: boolean };

/**
 * What the check page does next by itself, or null when it is a person's turn.
 * Each step has a key and is tried once per visit: a failure, or a decision a
 * person takes back, is not repeated over their head.
 *
 * Only a reservation the search is sure of, with a sender who fits, is taken
 * without asking. Nothing here sends anything.
 */
export function nextAutoStep(ticket: StepTicket): AutoStep | null {
  const { analysis, draft, reservationSearch: rights } = ticket;
  const details = analysis?.details;
  if (!analysis || !details || !rights?.available || !ACTIVE_STATUSES.includes(ticket.status) || ticket.analysisDue) return null;
  if (draft && !draft.editable) return null;
  if (!details.requests?.length) return null;
  if (!details.reservationSearch) return { kind: 'search', key: `search:${analysis.updatedAt}` };
  if (!rights.canDecide) return null;

  const ready = readyToConfirm(details);
  if (ready.length) {
    const reservations = ready.map((r) => ({ requestIndex: r.requestIndex, reservationId: r.match!.reservationId }));
    return { kind: 'confirm', key: `confirm:${reservations.map((r) => `${r.requestIndex}=${r.reservationId}`).join()}`, reservations };
  }
  const results = details.reservationSearch.results.filter((r) => r.status !== 'skipped');
  const decided = results.length > 0 && results.every((r) => r.confirmed);
  // With a note, the step already ran and asks the person something.
  if (draft?.invoiceStep === 'TODO' && !draft.invoiceNote && rights.fetchesInvoices && decided && !pdfsOf(draft.attachments).length) {
    // A stay added or taken back is a new state: its invoices are fetched again.
    const stays = results.map((r) => staysOf(r).map((s) => s.reservationId).join('+'));
    return { kind: 'invoice', key: `invoice:${draft.id}:${stays.join()}` };
  }
  return null;
}

/** The last thing done with the ticket; taking it over does not count. */
export const lastStep = (ticket: Pick<PuzzelTicketDetail, 'actions'>): PuzzelAction | undefined => ticket.actions.find((a) => a.type !== 'ASSIGN');

/**
 * What became of a status somebody changed by hand, as long as nothing else
 * came after it. running: Puzzel has it. settled: resolved without a reply,
 * so the next step is the next ticket and not "send". failed: not changed.
 */
export function statusByHand(ticket: Pick<PuzzelTicketDetail, 'actions' | 'status'>): 'running' | 'settled' | 'failed' | null {
  const last = lastStep(ticket);
  if (last?.type !== 'STATUS') return null;
  if (isActionBusy(last)) return 'running';
  const reached = ticket.status === last.payload?.status;
  if (last.status === 'SUCCEEDED') return reached && ticket.status === 'RESOLVED' ? 'settled' : null;
  return reached ? null : 'failed';
}

/** Requests that are answered with an invoice. */
export const INVOICE_ACTIONS: readonly string[] = ['resend_only', 'correct_and_reissue', 'new_or_additional_invoice'];

/** So soon after the guest's mail, only the mailbox itself answers (API: AUTOMATIC_REPLY_MS). */
const AUTOMATIC_REPLY_MS = 60_000;

/** Why a ticket has no prepared reply. answered: the hotel wrote last, and not only the mailbox by itself. */
export function noDraftReason(messages: Pick<PuzzelMessage, 'puzzelEmailId' | 'direction' | 'sentAt'>[]): 'answered' | 'none' {
  let guest: (typeof messages)[number] | null = null;
  let answered = false;
  for (const m of [...messages].sort((a, b) => a.puzzelEmailId - b.puzzelEmailId)) {
    if (m.direction !== 'OUTBOUND') {
      guest = m;
      answered = false;
      continue;
    }
    const after: number = m.sentAt && guest?.sentAt ? Date.parse(m.sentAt) - Date.parse(guest.sentAt) : -1;
    if (after < 0 || after > AUTOMATIC_REPLY_MS) answered = true;
  }
  return answered ? 'answered' : 'none';
}

// ---------------------------------------------------------------------------
// Before sending
// ---------------------------------------------------------------------------

/** The reply cannot go out like this. */
export type Stop = 'switched_off' | 'not_allowed' | 'closed' | 'preparing' | 'busy' | 'no_recipient' | 'newer_emails' | 'no_text';
/** The reply can go out once a person has ticked that it is right. */
export type Tick = 'sender' | 'no_invoice' | 'outdated' | 'forwarded';

export type SendCheck = { stops: Stop[]; ticks: Tick[] };

export function sendCheck(input: {
  ticket: Pick<PuzzelTicketDetail, 'status' | 'messagesStale' | 'permissions' | 'analysis'>;
  draft: Pick<PuzzelDraft, 'state' | 'invoiceStep'> | null;
  text: string;
  attachments: PuzzelAttachmentMeta[];
  recipients: string[];
  preparing: boolean;
  /** An action for this ticket is already on its way to Puzzel. */
  busy: boolean;
  /** The guest has written again since the person began to type. */
  newerMail?: boolean;
  /** The ticket has already gone to the hotel's general mailbox. */
  forwarded?: boolean;
}): SendCheck {
  const { ticket, draft, attachments } = input;
  const stops: Stop[] = [];
  if (!ticket.permissions.enabled) stops.push('switched_off');
  else if (!ticket.permissions.canAct) stops.push('not_allowed');
  if (!REPLY_STATUSES.includes(ticket.status)) stops.push('closed');
  if (input.preparing) stops.push('preparing');
  if (input.busy) stops.push('busy');
  if (!input.recipients.length) stops.push('no_recipient');
  if (ticket.messagesStale) stops.push('newer_emails');
  if (!input.text.trim() && !input.preparing) stops.push('no_text');

  const ticks: Tick[] = [];
  // Files (above all invoices) must not go to someone who only knows a guest's name.
  if (attachments.length && input.recipients.length && senderInDoubt(ticket.analysis?.details)) ticks.push('sender');
  if (draft && !input.preparing && draft.invoiceStep !== 'NOT_NEEDED' && !pdfsOf(attachments).length) ticks.push('no_invoice');
  if (draft?.state === 'outdated' || input.newerMail) ticks.push('outdated');
  if (input.forwarded) ticks.push('forwarded');
  return { stops, ticks };
}

/**
 * What a tick was given for. When the files or the recipients change, the
 * person has to look again.
 */
export function tickKey(tick: Tick, input: { attachments: PuzzelAttachmentMeta[]; recipients: string[]; draftId?: string | null }): string {
  if (tick === 'sender') return `sender:${input.recipients.join()}:${input.attachments.map((a) => a.id).join()}`;
  return `${tick}:${input.draftId ?? ''}`;
}

// ---------------------------------------------------------------------------
// Enter
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Forwarding
// ---------------------------------------------------------------------------

/**
 * offer: the button forwards the mail; wait: it will, but not yet; off: it
 * would, but not for this person or not at all; sending, sent, unclear: how the
 * forward stands; none: a ticket to answer (a person can still forward it).
 */
export type ForwardState = 'none' | 'offer' | 'wait' | 'off' | 'sending' | 'sent' | 'unclear';

/**
 * The forward of the newest mail from outside, when that was the last thing
 * done with the ticket: also after leaving the page, or started by somebody else.
 */
export function lastForward(ticket: Pick<PuzzelTicketDetail, 'status' | 'actions' | 'messages'>): PuzzelAction | null {
  const last = ticket.actions[0];
  const active = ACTIVE_STATUSES.includes(ticket.status);
  const newest = Math.max(0, ...ticket.messages.filter((m) => m.direction === 'INBOUND').map((m) => m.puzzelEmailId));
  if (last?.payload?.forward !== true) return null;
  // A new mail from the guest is what stops a forward most often: the reason must stay readable after it.
  if (last.payload.emailId !== newest) return last.status === 'FAILED' && active ? last : null;
  // Opened again since.
  return last.status === 'SUCCEEDED' && active ? null : last;
}

/** action: the forward this is about, if there was one. waiting: emails or analysis still load. busy: something runs in Puzzel. */
export function forwardState(
  ticket: Pick<PuzzelTicketDetail, 'status' | 'permissions' | 'messagesStale' | 'forward'>,
  action: Pick<PuzzelAction, 'status'> | null,
  { waiting, busy }: { waiting: boolean; busy: boolean },
): ForwardState {
  if (action?.status === 'QUEUED' || action?.status === 'RUNNING') return 'sending';
  if (action?.status === 'SUCCEEDED') return 'sent';
  if (action?.status === 'UNKNOWN') return 'unclear';
  if (!ticket.forward?.suggested || !ACTIVE_STATUSES.includes(ticket.status)) return 'none';
  if (!ticket.permissions.enabled || !ticket.permissions.canAct) return 'off';
  return waiting || busy || ticket.messagesStale ? 'wait' : 'offer';
}

/**
 * After everything is prepared, "send" waits this long. The button stands
 * where "answer" stood on the page before, so a double click or a second Enter
 * must not send a reply nobody has looked at.
 */
export const LOOK_FIRST_MS = 1500;

/** An invoice that takes longer than this has got stuck; the server lets it be fetched again then. */
const INVOICE_STUCK_MS = 5 * 60_000;
export const invoiceRunning = (draft: Pick<PuzzelDraft, 'invoiceStep' | 'updatedAt'> | null | undefined, now = Date.now()): boolean =>
  draft?.invoiceStep === 'RUNNING' && now - Date.parse(draft.updatedAt) < INVOICE_STUCK_MS;

/** Boxes with this attribute choose something on the page (which reservation); Enter there must not send the reply. */
export const OWN_ENTER = 'data-own-enter';

/** Text fields keep Enter for themselves; so does everything Enter already operates. */
const KEEPS_ENTER = ['TEXTAREA', 'SELECT', 'BUTTON', 'A', 'SUMMARY', 'IFRAME', 'OPTION'];

type KeyLike = {
  key: string;
  repeat?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  target?: unknown;
};

/**
 * Does this key press mean "next step"? Enter anywhere on the page, but not in
 * a text field, on a button or a link, and not while the key is held down.
 * Ctrl+Enter (Cmd+Enter) also counts inside a text field.
 */
export function meansNextStep(e: KeyLike): boolean {
  if (e.key !== 'Enter' || e.repeat || e.isComposing || e.defaultPrevented || e.shiftKey || e.altKey) return false;
  if (e.ctrlKey || e.metaKey) return true;
  const el = e.target as { tagName?: string; type?: string; isContentEditable?: boolean; closest?: (selector: string) => unknown } | null | undefined;
  if (!el?.tagName) return true;
  if (el.closest?.(`[${OWN_ENTER}]`)) return false;
  if (el.isContentEditable) return false;
  // A tick box does nothing on Enter, so Enter right after ticking goes on.
  if (el.tagName === 'INPUT') return el.type === 'checkbox' || el.type === 'radio';
  return !KEEPS_ENTER.includes(el.tagName);
}

// ---------------------------------------------------------------------------
// From ticket to ticket
// ---------------------------------------------------------------------------

/** sessionStorage key: the tickets of the list as last seen, in its order. */
export const PUZZEL_LIST_IDS_KEY = 'puzzel:listIds';

function idsIn(raw: string | null): string[] {
  try {
    const ids: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * The ticket below this one in the list; null at the end, or when the ticket
 * was not in the list.
 */
export function nextTicketId(raw: string | null, current: string): string | null {
  const ids = idsIn(raw);
  const at = ids.indexOf(current);
  return at < 0 ? null : (ids[at + 1] ?? null);
}

/** sessionStorage key: the tickets whose prepared replies are sent one after the other. */
export const PUZZEL_SEND_ROW_KEY = 'puzzel:sendRow';

/** The check page of a ticket as part of that row. */
export const rowHref = (ticketId: string): string => `/r/puzzle/${encodeURIComponent(ticketId)}/antwort?reihe=1`;

export type RowPosition = { at: number; total: number; nextId: string | null };

/** Where a ticket stands in that row; null when it is not part of one. */
export function rowPosition(raw: string | null, current: string): RowPosition | null {
  const ids = idsIn(raw);
  const at = ids.indexOf(current);
  return at < 0 ? null : { at: at + 1, total: ids.length, nextId: ids[at + 1] ?? null };
}
