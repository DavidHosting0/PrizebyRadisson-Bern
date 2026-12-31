/**
 * Mails that are not about an invoice or a payment go on to the hotel's general
 * mailbox: a cancellation, a complaint, a lost item, a question, an agency that
 * wants a reservation (re)confirmed. Which tickets that is, and the mail that
 * goes out, with the whole conversation. A person can forward any other ticket
 * the same way. Pure functions, no database, no network; PuzzelActionsService
 * sends it, and only when a person clicks (the user's rule, 2026-12-31).
 */
import { ActionInputError, isTicketStatus, type SettableStatus } from './puzzel-actions-logic';
import type { PuzzelTicketStatus } from '@prisma/client';
import type { AnalysisDetails, InvoiceAction, TicketTopic } from './puzzel-guest-request';
import { parseHtml, textContent } from './puzzel-html';
import { latestMail } from './puzzel-sync-logic';
import { BODY_FIELD, buildReplySend, escapeHtml, replyTextToHtml, type FormPair, type PuzzelDraft } from './puzzel-write-parse';

/** The only address a ticket is ever forwarded to (the user's decision, 2026-12-26). */
export const FORWARD_TO = 'hello@prizebyradisson.com';
/** The ticket is done for billing once the mail is on its way. */
export const FORWARD_STATUS = 'RESOLVED' satisfies SettableStatus;

/** Money stays with billing, also when it is only one of several topics. */
const BILLING_TOPICS: readonly TicketTopic[] = ['invoice', 'payment', 'refund', 'tax'];
/** Requests that are none of billing's. What is unclear is asked back, not sent on. */
const OTHER_ACTIONS: readonly InvoiceAction[] = ['complaint', 'cancellation', 'booking_change', 'lost_item', 'general_question'];

/** Is nothing in the ticket about an invoice or a payment? Then the page warns, and it is forwarded, not answered. */
export function isForForwarding(category: string, d: Pick<AnalysisDetails, 'topics' | 'requests'>): boolean {
  if (category.startsWith('RECHNUNG') || category === 'MEHRERE_RECHNUNGSANFRAGEN') return false;
  if (!d.requests.every((r) => OTHER_ACTIONS.includes(r.action))) return false;
  // Agencies ask for the payment status and local taxes along with the confirmation.
  if (d.topics[0] === 'reconfirmation') return !d.topics.includes('invoice') && !d.topics.includes('refund');
  // Advertising needs no answer from anybody.
  if (category === 'SPAM' || !d.topics.length || d.topics[0] === 'advertising') return false;
  return !d.topics.some((t) => BILLING_TOPICS.includes(t));
}

// ---------------------------------------------------------------------------
// The request and its action
// ---------------------------------------------------------------------------

/** Stored as the payload of a REPLY action: to Puzzel both are a mail that is sent from a draft. */
export type ForwardPayload = {
  forward: true;
  to: string[];
  newStatus: SettableStatus;
  seenStatus: PuzzelTicketStatus;
  /** Highest Puzzel email id the user had on screen. */
  seenEmailId: number;
  /** The mail that is forwarded: the newest one from outside. */
  emailId: number;
};

export const isForwardPayload = (p: unknown): p is ForwardPayload => !!p && typeof p === 'object' && (p as { forward?: unknown }).forward === true;

/** What the page sends: what the person had on screen. The address and the mail are not up to the page. */
export function parseForwardRequest(body: Record<string, unknown>): Pick<ForwardPayload, 'seenStatus' | 'seenEmailId'> {
  if (!isTicketStatus(body.seenStatus)) throw new ActionInputError('seenStatus fehlt');
  const seen = body.seenEmailId;
  if (!(Number.isInteger(seen) && (seen as number) > 0)) throw new ActionInputError('seenEmailId ist ungültig');
  return { seenStatus: body.seenStatus, seenEmailId: seen as number };
}

/** Was this mail forwarded before, or maybe? Then it does not go out a second time. */
export function wasForwarded(actions: { status: string; payload: unknown }[], emailId: number): boolean {
  return actions.some((a) => (a.status === 'SUCCEEDED' || a.status === 'UNKNOWN') && isForwardPayload(a.payload) && a.payload.emailId === emailId);
}

type StoredMail = Parameters<typeof latestMail>[0][number];

/** Can the ticket's newest mail from outside still be forwarded? */
export function isForwardable(messages: StoredMail[], actions: Parameters<typeof wasForwarded>[0]): boolean {
  const inbound = messages.filter((m) => m.direction === 'INBOUND').map((m) => m.puzzelEmailId);
  return inbound.length > 0 && !wasForwarded(actions, Math.max(...inbound));
}

/** Propose it: the mail is for others, can be forwarded, and nobody of the hotel has answered it. */
export const isForwardDue = (category: string, d: Parameters<typeof isForForwarding>[1], messages: StoredMail[], actions: Parameters<typeof wasForwarded>[0]): boolean =>
  isForForwarding(category, d) && isForwardable(messages, actions) && latestMail(messages)?.direction === 'INBOUND';

// ---------------------------------------------------------------------------
// The mail
// ---------------------------------------------------------------------------

export type ForwardedMail = { fromName: string | null; fromAddress: string | null; sentAtText: string | null; subject: string | null; bodyText: string; attachmentCount?: number };

const senderOf = (m: ForwardedMail) => [m.fromName, m.fromAddress ? `<${m.fromAddress}>` : null].filter(Boolean).join(' ') || 'unknown';

/** Above the forwarded mail. An answer to it would come back to billing, so the sender's address stands there. */
export const forwardIntro = (m: ForwardedMail): string =>
  `Hello team,\n\nthis ticket reached our billing mailbox, but it is for the hotel team. Please answer the sender directly: ${m.fromAddress ?? senderOf(m)}\n\nThe conversation is below.\n\nThank you`;

const lettersOf = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const lettersOfHtml = (html: string) => lettersOf(textContent(parseHtml(html)));
/** Fewer letters than this can be in another mail by chance ("Ja" in "Januar"). */
const TELLING = 15;

/**
 * Does the draft already hold the mail? Its beginning in one piece is enough:
 * Puzzel may cut or fold the rest. When in doubt no: a mail shown twice is
 * better than one that is missing. When another mail of the ticket begins the
 * same way (a template, a reminder), the whole text has to be there.
 */
export function holdsMail(draftBody: string, bodyText: string, others: readonly string[] = []): boolean {
  const letters = lettersOf(bodyText);
  const start = letters.slice(0, 80);
  const telling = others.some((o) => lettersOf(o).startsWith(start)) ? letters : start;
  return start.length >= TELLING && lettersOfHtml(draftBody).includes(telling);
}

const quotedMail = (m: ForwardedMail): string => {
  const head = [`From: ${senderOf(m)}`, m.sentAtText && `Sent: ${m.sentAtText}`, m.subject && `Subject: ${m.subject}`, m.attachmentCount && `Attachments: ${m.attachmentCount} (only in Puzzel)`].filter(Boolean) as string[];
  return `<hr><p>${head.map(escapeHtml).join('<br>')}</p>${replyTextToHtml(m.bodyText.trim() || '(no text)')}`;
};

/**
 * The ticket's other mails, for below the forwarded one. shown: the letters of
 * what is there already. People quote what they answer: a mail that stands there
 * in one piece is not repeated, only its files are named.
 */
function conversation(others: ForwardedMail[], shown: string): string {
  const parts: string[] = [];
  for (const m of others) {
    const letters = lettersOf(m.bodyText);
    const quoted = letters.length >= TELLING && shown.includes(letters);
    if (quoted && !m.attachmentCount) continue;
    parts.push(quotedMail(quoted ? { ...m, bodyText: '(text quoted above)' } : m));
    shown += ` ${letters}`;
  }
  return parts.join('');
}

/** What is forwarded: the mail, the others of its ticket (newest first), and whether these are all. */
export type ForwardedTicket = { mail: ForwardedMail; others: ForwardedMail[]; complete: boolean };

/**
 * The send form of a forward draft: only our address gets it, our text stands
 * on top, then the mail, then the rest of the conversation. Puzzel puts the
 * mail there itself; if it is missing, it is added, so that nobody gets a
 * forward without its mail.
 */
export function buildForwardSend(draft: PuzzelDraft, { mail, others, complete }: ForwardedTicket, payload: Pick<ForwardPayload, 'to'>, newStatus: Parameters<typeof buildReplySend>[2], signer: string): string {
  const pairs: FormPair[] = draft.pairs.filter(([k]) => !['to[]', 'cc[]', 'bcc[]'].includes(k));
  pairs.push(...payload.to.map((address): FormPair => ['to[]', address]));
  const body = pairs.find(([k]) => k === BODY_FIELD)?.[1] ?? '';
  const held = holdsMail(body, mail.bodyText, others.map((o) => o.bodyText));
  const own = replyTextToHtml(forwardIntro(mail)) + (held ? '' : quotedMail(mail));
  const rest = conversation(others, `${lettersOfHtml(body)} ${held ? '' : lettersOf(mail.bodyText)}`) + (complete ? '' : '<hr><p>Older messages are only in Puzzel.</p>');
  return buildReplySend({ ...draft, pairs: pairs.map(([k, v]): FormPair => [k, k === BODY_FIELD ? v + rest : v]) }, own, newStatus, signer);
}
