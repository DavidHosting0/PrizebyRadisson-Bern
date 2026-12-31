import { requestsNeedingInvoice, type AnalysisDetails, type TicketTopic } from './puzzel-guest-request';
import { leftWishes } from './puzzel-invoice-changes';
import { latestMail } from './puzzel-sync-logic';

/**
 * Rules for the prepared reply ("draft") of a Puzzel ticket: when one is made,
 * when a newer analysis replaces it, and how it shows on the page. The draft
 * is only ever sent by a person; nothing here sends anything. Pure functions.
 */

export type DraftStatus = 'OPEN' | 'DISCARDED' | 'SUPERSEDED';
export type InvoiceStep = 'NOT_NEEDED' | 'TODO' | 'RUNNING' | 'DONE' | 'FAILED';

/** Where the reply that sent the draft stands (from its PuzzelAction). */
export type SendState = 'none' | 'pending' | 'sent' | 'failed' | 'unclear';

export function sendStateOf(actionStatus: string | null | undefined): SendState {
  switch (actionStatus) {
    case 'QUEUED':
    case 'RUNNING':
      return 'pending';
    case 'SUCCEEDED':
      return 'sent';
    case 'FAILED':
      return 'failed';
    case 'UNKNOWN':
      return 'unclear';
    default:
      return 'none';
  }
}

export type DraftSnapshot = {
  status: DraftStatus;
  messagesHash: string;
  /** Someone changed the AI text. */
  edited: boolean;
  sendState: SendState;
};

export type DraftPlanInput = {
  existing: DraftSnapshot | null;
  analysisHash: string;
  /** The AI's reply text; null when it wrote none. */
  replyText: string | null;
  ticketActive: boolean;
  /** The newest email a person wrote is from the guest (nothing answered yet, see latestMail). */
  latestInbound: boolean;
  /** A person asked for a new draft. */
  force?: boolean;
  /** The reply was written again for the same emails: a later search found the reservation. */
  renewed?: boolean;
};

/**
 * - create / replace: write the draft from the analysis (replace resets it)
 * - supersede: the open draft is no longer needed (answered in Puzzel, ticket closed)
 * - keep: leave it as it is (an edited draft stays and shows as outdated)
 */
export type DraftPlan = 'create' | 'replace' | 'supersede' | 'keep';

export function planDraft(input: DraftPlanInput): DraftPlan {
  const { existing } = input;
  const hasText = Boolean(input.replyText?.trim());
  const wanted = hasText && input.ticketActive && input.latestInbound;
  // Asked for by a person: also when the hotel wrote last, or the ticket is closed.
  if (!existing) return wanted || (input.force && hasText) ? 'create' : 'keep';

  const sentOrSending = existing.sendState === 'pending' || existing.sendState === 'sent' || existing.sendState === 'unclear';
  // While the reply is on its way, nothing touches the draft.
  if (existing.sendState === 'pending') return 'keep';
  if (sentOrSending || existing.status !== 'OPEN') {
    if (input.force && hasText) return 'replace';
    if (existing.messagesHash === input.analysisHash) return 'keep';
    return wanted ? 'replace' : 'keep';
  }
  // Open and not sent.
  if (input.force) return hasText ? 'replace' : 'keep';
  // It is there, so its text follows the search, whoever wrote last.
  if (existing.messagesHash === input.analysisHash) return input.renewed && hasText && !existing.edited ? 'replace' : 'keep';
  if (!input.ticketActive || !input.latestInbound) return 'supersede';
  if (existing.edited) return 'keep';
  return hasText ? 'replace' : 'keep';
}

/**
 * The guest has written again after the reply that was sent. sent: its action;
 * result.emailId is the number Puzzel gave the mail, counted like the others.
 * What the mailbox sends by itself is passed over (latestMail).
 */
export function guestWroteAgain(messages: { puzzelEmailId: number; direction: string; sentAt: Date | null }[], sent: { result: unknown; finishedAt: Date | null }): boolean {
  const last = latestMail(messages);
  if (last?.direction !== 'INBOUND') return false;
  const emailId = Number((sent.result as { emailId?: unknown } | null)?.emailId);
  if (emailId > 0) return last.puzzelEmailId > emailId;
  return !!last.sentAt && !!sent.finishedAt && last.sentAt > sent.finishedAt;
}

/** One word for the page and the ticket list. */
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

export function draftState(d: {
  status: DraftStatus;
  invoiceStep: InvoiceStep;
  /** A PDF is attached to the draft. */
  hasInvoiceFile: boolean;
  /** The ticket's analysis is newer than the draft. */
  outdated: boolean;
  sendState: SendState;
  /** It was sent, and the guest has written again since (guestWroteAgain). */
  guestWroteAgain?: boolean;
}): DraftState {
  if (d.sendState === 'pending') return 'sending';
  // An open question must not look like an answered one.
  if (d.sendState === 'sent') return d.guestWroteAgain ? 'superseded' : 'sent';
  if (d.sendState === 'unclear') return 'send_unclear';
  if (d.status === 'DISCARDED') return 'discarded';
  if (d.status === 'SUPERSEDED') return 'superseded';
  if (d.outdated) return 'outdated';
  if (d.invoiceStep !== 'NOT_NEEDED' && !d.hasInvoiceFile) {
    if (d.invoiceStep === 'RUNNING') return 'invoice_running';
    if (d.invoiceStep === 'FAILED') return 'invoice_failed';
    return 'needs_invoice';
  }
  if (d.sendState === 'failed') return 'send_failed';
  return 'ready';
}

/** States in which a person can still change and send the draft. */
export const EDITABLE_STATES: DraftState[] = ['ready', 'needs_invoice', 'invoice_running', 'invoice_failed', 'outdated', 'send_failed'];

/** What the page proposes as the ticket's status after sending; the person can choose another. */
export type SuggestedStatus = 'PENDING' | 'RESOLVED';

const INVOICE_TOPICS: readonly TicketTopic[] = ['invoice', 'tax'];

/** The hotel has more to do than to send the invoices, or nobody can tell. */
function leavesWork(d: AnalysisDetails): boolean {
  return (
    !d.requests.length ||
    // A refund, a complaint, a question: the reply mostly says that the hotel looks into it.
    requestsNeedingInvoice(d.requests).length < d.requests.length ||
    d.topics.some((t) => !INVOICE_TOPICS.includes(t)) ||
    d.requests.some((r) => leftWishes(r).length > 0) ||
    d.requestsLeftOut > 0 ||
    // A question about what was paid through a platform: the reply says that the hotel checks it.
    (d.platformInvoices.length > 0 && d.requests.some((r) => r.question)) ||
    // No invoice yet: the reply says that it follows.
    d.invoiceGaps.some((g) => g.none)
  );
}

/**
 * Resolved only when the reply finishes the matter. invoiceMissing: a stay was
 * added after the invoices were fetched. details: of the analysis the draft was
 * written from, else null.
 */
export function suggestedStatus(d: { kind: string; invoiceStep: InvoiceStep; hasInvoiceFile: boolean; invoiceMissing?: boolean; details: AnalysisDetails | null }): SuggestedStatus {
  if (d.kind === 'decline') return 'RESOLVED';
  if (!d.details || d.invoiceMissing || leavesWork(d.details)) return 'PENDING';
  const done = d.kind === 'answer_only' || (d.kind === 'invoice_attached' && d.invoiceStep === 'DONE' && d.hasInvoiceFile);
  return done ? 'RESOLVED' : 'PENDING';
}

export const MAX_DRAFT_CHARS = 20_000;

/** Normalise text typed on the page; null when it is empty or too long. */
export function cleanDraftText(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const text = v.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').trim();
  return text && text.length <= MAX_DRAFT_CHARS ? text : null;
}
