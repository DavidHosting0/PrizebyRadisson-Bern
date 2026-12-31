/**
 * The replies on their way: how many are still being sent, how many went out
 * today, and which ones did not. People go on to the next ticket while a reply
 * is sent, so this is where they learn that one failed.
 */
import type { PuzzelActionStatus, PuzzelTicketStatus } from '@prisma/client';
import { ACTIVE_TICKET_STATUSES } from './puzzel-sync-logic';

/** The newest reply (or forward) of a ticket. */
export type NewestReply = {
  status: PuzzelActionStatus;
  payload: unknown;
  error: string | null;
  createdAt: Date;
  finishedAt: Date | null;
  ticket: { id: string; reference: string; subject: string; status: PuzzelTicketStatus; messages: { sentAt: Date | null }[] };
};

export type OutboxProblem = {
  ticketId: string;
  reference: string;
  subject: string;
  /** False: surely not sent. True: nobody knows, look in Puzzel first. */
  unclear: boolean;
  forward: boolean;
  error: string | null;
};

export type Outbox = { sending: number; sentToday: number; problems: OutboxProblem[] };

/** Puzzel shows whole minutes, so a mail can look a little older than the click that sent it. */
const SLACK_MS = 60_000;

/** Somebody has dealt with the ticket since: answered it, or resolved it. */
function settled(r: NewestReply, seenStatus: unknown): boolean {
  if (!ACTIVE_TICKET_STATUSES.includes(r.ticket.status) && r.ticket.status !== seenStatus) return true;
  return r.ticket.messages.some((m) => m.sentAt && m.sentAt.getTime() >= r.createdAt.getTime() - SLACK_MS);
}

export function outboxOf(newest: NewestReply[], startOfDay: Date): Outbox {
  const problems: OutboxProblem[] = [];
  let sending = 0;
  let sentToday = 0;
  for (const r of newest) {
    const payload = (r.payload ?? {}) as { forward?: unknown; seenStatus?: unknown };
    if (r.status === 'QUEUED' || r.status === 'RUNNING') sending++;
    else if (r.status === 'SUCCEEDED') sentToday += r.finishedAt && r.finishedAt >= startOfDay ? 1 : 0;
    else if (!settled(r, payload.seenStatus)) {
      const { id, reference, subject } = r.ticket;
      problems.push({ ticketId: id, reference, subject, unclear: r.status === 'UNKNOWN', forward: payload.forward === true, error: r.error });
    }
  }
  return { sending, sentToday, problems };
}
