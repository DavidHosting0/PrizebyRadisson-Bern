import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AiError, type AiErrorKind } from '../ai/claude.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { PuzzelAiNotConfiguredError, PuzzelAiService, aiInputOf } from './puzzel-ai.service';
import { planDraft, sendStateOf } from './puzzel-draft-logic';
import { isForForwarding } from './puzzel-forward';
import { PuzzelDraftService } from './puzzel-draft.service';
import { normalizeAnalysisDetails, type AnalysisDetails } from './puzzel-guest-request';
import type { PuzzelInvoiceBridge } from './puzzel-invoice-bridge';
import { awaitsEmma, expectsNoReply, needsReservation, replyBasis, replyDue, type WrittenReply } from './puzzel-reply';
import { ACTIVE_TICKET_STATUSES, fitsMails, latestMail, readPuzzelConfig, safeErrorText } from './puzzel-sync-logic';
import { PuzzelTicketHotelService } from './puzzel-ticket-hotel.service';

/**
 * Has the AI write a ticket's reply after its reservations were searched, and
 * hands it to the draft. While EMMA has not answered there is no reply yet
 * (the user's rule), unless a person asks for one. Also catches up: a reply
 * that failed or waited for EMMA, a draft that asks the guest for details
 * although a later search found the reservation, and one that promises an
 * invoice Expedia sends or nobody can find. Never sends anything.
 */

/** Replies caught up per sync run. */
export const REPLIES_PER_RUN = 5;
/** After a failed reply only a person's click tries again within this time: each try can cost money. */
export const REPLY_PAUSE_MS = 3600_000;
/** Failures that hit every ticket alike and cost nothing: no pause, but the sync stops asking. */
const GENERAL_FAILURES: readonly AiErrorKind[] = ['not_configured', 'auth', 'rate_limited'];

export const isGeneralAiFailure = (e: unknown): boolean =>
  e instanceof PuzzelAiNotConfiguredError || (e instanceof AiError && GENERAL_FAILURES.includes(e.kind));

const DRAFT_SELECT = {
  status: true,
  kind: true,
  messagesHash: true,
  text: true,
  aiText: true,
  sentAction: { select: { status: true } },
} satisfies Prisma.PuzzelReplyDraftSelect;

/** What decides whether a ticket needs a reply. */
const STATE_SELECT = {
  id: true,
  reference: true,
  status: true,
  team: { select: { id: true, name: true } },
  analysis: { select: { messagesHash: true, updatedAt: true, category: true, details: true } },
  draft: { select: DRAFT_SELECT },
  messages: { select: { puzzelEmailId: true, direction: true, sentAt: true } },
} satisfies Prisma.PuzzelTicketSelect;

type TicketState = Prisma.PuzzelTicketGetPayload<{ select: typeof STATE_SELECT }>;

/** Would a reply written now be used? */
function isDraftWanted(t: TicketState, force = false): boolean {
  const { draft, analysis } = t;
  if (!analysis) return false;
  const plan = planDraft({
    existing: draft
      ? { status: draft.status, messagesHash: draft.messagesHash, edited: draft.text !== draft.aiText, sendState: sendStateOf(draft.sentAction?.status) }
      : null,
    analysisHash: analysis.messagesHash,
    // Would a text be used?
    replyText: '…',
    ticketActive: ACTIVE_TICKET_STATUSES.includes(t.status),
    latestInbound: latestMail(t.messages)?.direction === 'INBOUND',
    force,
    renewed: true,
  });
  return plan === 'create' || plan === 'replace';
}

function isReplyDue(t: TicketState, details: AnalysisDetails, force = false): boolean {
  const { draft, analysis } = t;
  if (!analysis) return false;
  return replyDue({
    draftWanted: isDraftWanted(t, force),
    force,
    writtenFor: details.replyBasis,
    basis: replyBasis(details),
    draft: draft && { kind: draft.kind, sameMails: draft.messagesHash === analysis.messagesHash },
  });
}

const NO_REPLY: WrittenReply = { kind: 'decline', text: null };
type AnalysisVersion = { messagesHash: string; updatedAt: Date };

@Injectable()
export class PuzzelReplyService {
  private readonly log = new Logger(PuzzelReplyService.name);
  private readonly config = readPuzzelConfig();
  /** Replies being written, so two triggers cost one AI call. */
  private readonly writing = new Map<string, Promise<boolean>>();
  /** Ticket → until when only a person's click tries again after a failure. */
  private readonly pausedUntil = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: PuzzelAiService,
    private readonly settings: SettingsService,
    private readonly drafts: PuzzelDraftService,
    private readonly hotels: PuzzelTicketHotelService,
  ) {}

  /**
   * Write the ticket's reply if one is due, and bring its draft in line.
   * force: a person asked for a new one. invoices: of the click this belongs
   * to (invoiceReader). True when it was written.
   */
  async update(ticketId: string, opts: { force?: boolean; invoices?: PuzzelInvoiceBridge } = {}): Promise<boolean> {
    const running = this.writing.get(ticketId);
    if (running) {
      if (!opts.force) return running;
      await running.catch(() => undefined);
    }
    const job = this.run(ticketId, opts.force ?? false, opts.invoices ?? this.drafts.invoiceReader(ticketId)).finally(() => {
      if (this.writing.get(ticketId) === job) this.writing.delete(ticketId);
    });
    this.writing.set(ticketId, job);
    return job;
  }

  private async run(ticketId: string, force: boolean, invoices: PuzzelInvoiceBridge): Promise<boolean> {
    const ticket = await this.prisma.puzzelTicket.findUnique({
      where: { id: ticketId },
      select: {
        ...STATE_SELECT,
        subject: true,
        messages: {
          orderBy: { puzzelEmailId: 'asc' },
          select: {
            ...STATE_SELECT.messages.select,
            sentAtText: true,
            fromName: true,
            fromAddress: true,
            subject: true,
            bodyText: true,
            attachmentCount: true,
          },
        },
      },
    });
    if (!ticket?.analysis) return false;
    const { analysis } = ticket;
    // Newer mails came in: their analysis brings its own reply.
    const usable = isDraftWanted(ticket, force) && (force || fitsMails(analysis.messagesHash, ticket.messages));
    const stored = normalizeAnalysisDetails(analysis.details);
    const details = usable ? await this.withInvoiceFacts(ticketId, analysis, stored, invoices) : stored;
    const due = usable && isReplyDue(ticket, details, force) && (force || !(await this.waitsForEmma(ticket)));
    if (due) {
      // What is forwarded needs no reply, unless a person asks for one.
      const silent = expectsNoReply(analysis.category, details) || (!force && isForForwarding(analysis.category, details));
      const reply = silent ? NO_REPLY : await this.ask(ticketId, ticket, details);
      const kept = await this.store(ticketId, analysis, { suggestedReply: reply.text }, { replyKind: reply.kind, replyBasis: replyBasis(details) });
      if (!kept) {
        this.log.log(`[Puzzel] Ticket ${ticket.reference}: Antwort verworfen (Analyse inzwischen neu)`);
        return false;
      }
    }
    await this.drafts.syncFromAnalysis(ticketId, { force, renewed: due }, invoices);
    return due;
  }

  /**
   * Before the reply is written: does Expedia send the invoice of a confirmed
   * stay, is there one at all, and does the guest have to say more for it?
   * Kept before the AI is asked, so a reply that fails now is still due.
   */
  private async withInvoiceFacts(ticketId: string, analysis: AnalysisVersion, details: AnalysisDetails, invoices: PuzzelInvoiceBridge): Promise<AnalysisDetails> {
    const facts = await this.drafts.invoiceFacts(details, invoices);
    const { platformInvoices, invoiceGaps } = details;
    if (!facts || JSON.stringify(facts) === JSON.stringify({ platformInvoices, invoiceGaps })) return details;
    await this.store(ticketId, analysis, {}, facts);
    return { ...details, ...facts };
  }

  private async ask(ticketId: string, ticket: Parameters<typeof aiInputOf>[0], details: AnalysisDetails): Promise<WrittenReply> {
    try {
      const hotel = await this.settings.get();
      const reply = await this.ai.writeReply(aiInputOf(ticket, { homeTeam: this.config.defaultTeamName, homeHotel: hotel.name }), details);
      this.pausedUntil.delete(ticketId);
      return reply;
    } catch (e) {
      if (!isGeneralAiFailure(e)) this.pausedUntil.set(ticketId, Date.now() + REPLY_PAUSE_MS);
      throw e;
    }
  }

  /** Keep something with the analysis it was made for. False when a newer analysis has replaced that one. */
  private async store(ticketId: string, analysis: AnalysisVersion, data: { suggestedReply?: string | null }, details: Prisma.InputJsonObject): Promise<boolean> {
    // Read again: the reservations may have been searched while the AI was writing.
    const now = await this.prisma.puzzelTicketAnalysis.findUnique({ where: { ticketId }, select: { details: true } });
    const raw = now?.details;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    const saved = await this.prisma.puzzelTicketAnalysis.updateMany({
      where: { ticketId, messagesHash: analysis.messagesHash, updatedAt: analysis.updatedAt },
      data: {
        ...data,
        details: { ...(raw as Prisma.JsonObject), ...details },
        // The sync compares this time with the last loaded mails: it stays the time of the analysis.
        updatedAt: analysis.updatedAt,
      },
    });
    return saved.count > 0;
  }

  /** A reply is missing or has become wrong, and nothing speaks against writing it by itself now. */
  private wanted(t: TicketState): boolean {
    if (!t.analysis || (this.pausedUntil.get(t.id) ?? 0) > Date.now()) return false;
    return isReplyDue(t, normalizeAnalysisDetails(t.analysis.details));
  }

  /** For the ticket page: write the ticket's reply when it is opened? */
  async isDue(ticketId: string): Promise<boolean> {
    const ticket = await this.prisma.puzzelTicket.findUnique({ where: { id: ticketId }, select: STATE_SELECT });
    return !!ticket && this.wanted(ticket);
  }

  /**
   * For the sync: write replies that are still missing or have become wrong,
   * a few per run. Never throws; returns warnings for the sync run.
   */
  async writeDue(): Promise<string[]> {
    const warnings: string[] = [];
    try {
      const tickets = await this.prisma.puzzelTicket.findMany({
        where: { status: { in: ACTIVE_TICKET_STATUSES }, team: { syncEnabled: true }, analysis: { isNot: null } },
        select: STATE_SELECT,
        orderBy: { lastActivityAt: { sort: 'desc', nulls: 'last' } },
      });
      const due: TicketState[] = [];
      for (const t of tickets) if (this.wanted(t) && !(await this.waitsForEmma(t))) due.push(t);
      if (!due.length || !(await this.ai.isConfigured())) return warnings;
      for (const t of due.slice(0, REPLIES_PER_RUN)) {
        try {
          await this.update(t.id);
        } catch (e) {
          warnings.push(`Ticket ${t.reference}: Antwort nicht vorbereitet (${safeErrorText(e, 120)}).`);
          // The next tickets would fail the same way.
          if (isGeneralAiFailure(e)) break;
        }
      }
    } catch (e) {
      this.log.warn(`[Puzzel] Fehlende Antworten nicht nachgeholt: ${safeErrorText(e)}`);
    }
    return warnings;
  }

  /**
   * No reply yet: EMMA has not said whether it knows the reservations. Either
   * it did not answer, or nobody has searched (the analysis is just being made,
   * or was cut off). retryOpenTickets asks again. A hotel without an EMMA
   * sign-in is not waited for.
   */
  async waitsForEmma(t: Pick<TicketState, 'team'> & { analysis: { category: string; details: Prisma.JsonValue | null } | null }): Promise<boolean> {
    if (!t.analysis || t.analysis.category === 'SPAM') return false;
    const details = normalizeAnalysisDetails(t.analysis.details);
    if (awaitsEmma(details)) return true;
    if (details.reservationSearch || !details.requests.length) return false;
    const hotel = await this.hotels.ofTeam(t.team);
    return !!hotel && (hotel.home || details.requests.some(needsReservation));
  }
}
