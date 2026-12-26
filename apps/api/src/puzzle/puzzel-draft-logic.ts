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
  if (!existing) return wanted ? 'create' : 'keep';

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
  if (existing.messagesHash === input.analysisHash) return input.renewed && wanted && !existing.edited ? 'replace' : 'keep';
  if (!input.ticketActive || !input.latestInbound) return 'supersede';
  if (existing.edited) return 'keep';
  return hasText ? 'replace' : 'keep';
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
}): DraftState {
  if (d.sendState === 'pending') return 'sending';
  if (d.sendState === 'sent') return 'sent';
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

export const MAX_DRAFT_CHARS = 20_000;

/** Normalise text typed on the page; null when it is empty or too long. */
export function cleanDraftText(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const text = v.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').trim();
  return text && text.length <= MAX_DRAFT_CHARS ? text : null;
}
