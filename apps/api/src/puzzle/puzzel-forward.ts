/**
 * Mails that are not for billing go on to the hotel's general mailbox: travel
 * agencies and booking portals that want a reservation (re)confirmed. Which
 * tickets that is, and the mail that goes out. Pure functions, no database, no
 * network; PuzzelActionsService sends it when a person clicks.
 */
import { ActionInputError, isTicketStatus, type SettableStatus } from './puzzel-actions-logic';
import type { PuzzelTicketStatus } from '@prisma/client';
import { requestsNeedingInvoice, type AnalysisDetails, type TicketTopic } from './puzzel-guest-request';
import { parseHtml, textContent } from './puzzel-html';
import { latestMail } from './puzzel-sync-logic';
import { BODY_FIELD, buildReplySend, escapeHtml, replyTextToHtml, type FormPair, type PuzzelDraft } from './puzzel-write-parse';

/** The only address a ticket is ever forwarded to (the user's decision, 2026-12-26). */
export const FORWARD_TO = 'hello@prizebyradisson.com';
/** The ticket is done for billing once the mail is on its way. */
export const FORWARD_STATUS = 'RESOLVED' satisfies SettableStatus;

/** With one of these the mail also wants something billing has to do. */
const BILLING_TOPICS: TicketTopic[] = ['invoice', 'refund', 'complaint', 'cancellation', 'lost_and_found'];

/** Is the ticket only about confirming a reservation to an agency? Then it is forwarded, not answered. */
export function isForForwarding(category: string, d: Pick<AnalysisDetails, 'topics' | 'requests'>): boolean {
  if (d.topics[0] !== 'reconfirmation' || d.topics.some((t) => BILLING_TOPICS.includes(t))) return false;
  return !category.startsWith('RECHNUNG') && category !== 'MEHRERE_RECHNUNGSANFRAGEN' && !requestsNeedingInvoice(d.requests).length;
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

export type ForwardedMail = { fromName: string | null; fromAddress: string | null; sentAtText: string | null; subject: string | null; bodyText: string };

const senderOf = (m: ForwardedMail) => [m.fromName, m.fromAddress ? `<${m.fromAddress}>` : null].filter(Boolean).join(' ') || 'unknown';

/** Above the forwarded mail. An answer to it would come back to billing, so the sender's address stands there. */
export const forwardIntro = (m: ForwardedMail): string =>
  `Hello team,\n\nthis request to confirm a reservation reached our billing mailbox. Please answer the sender directly: ${m.fromAddress ?? senderOf(m)}\n\nThank you`;

const lettersOf = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Does the draft already hold the mail? Most of its first lines are enough: Puzzel may cut or fold the rest. */
export function holdsMail(draftBody: string, bodyText: string): boolean {
  const have = lettersOf(textContent(parseHtml(draftBody)));
  const lines = bodyText.split('\n').map(lettersOf).filter((l) => l.length >= 15);
  const probes = lines.length ? lines.slice(0, 6) : [lettersOf(bodyText)].filter(Boolean);
  return probes.length > 0 && probes.filter((p) => have.includes(p)).length * 2 > probes.length;
}

const quotedMail = (m: ForwardedMail): string => {
  const head = [`From: ${senderOf(m)}`, m.sentAtText && `Sent: ${m.sentAtText}`, m.subject && `Subject: ${m.subject}`].filter(Boolean) as string[];
  return `<hr><p>${head.map(escapeHtml).join('<br>')}</p>${replyTextToHtml(m.bodyText)}`;
};

/**
 * The send form of a forward draft: only our address gets it, our text stands
 * on top, and the mail below it. Puzzel puts the mail there itself; if it is
 * missing, it is added, so that nobody gets a forward without its mail.
 */
export function buildForwardSend(draft: PuzzelDraft, mail: ForwardedMail, payload: Pick<ForwardPayload, 'to'>, newStatus: Parameters<typeof buildReplySend>[2], signer: string): string {
  const pairs: FormPair[] = draft.pairs.filter(([k]) => !['to[]', 'cc[]', 'bcc[]'].includes(k));
  pairs.push(...payload.to.map((address): FormPair => ['to[]', address]));
  const body = pairs.find(([k]) => k === BODY_FIELD)?.[1] ?? '';
  const own = replyTextToHtml(forwardIntro(mail)) + (holdsMail(body, mail.bodyText) ? '' : quotedMail(mail));
  return buildReplySend({ ...draft, pairs }, own, newStatus, signer);
}
