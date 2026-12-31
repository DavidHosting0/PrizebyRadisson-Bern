import { setTimeout as wait } from 'node:timers/promises';
import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import {
  Prisma,
  PuzzelActionStatus,
  PuzzelActionType,
  PuzzelAttachmentSource,
  PuzzelDraftStatus,
  PuzzelInvoiceStep,
} from '@prisma/client';
import { splitAddress } from '../invoice-pdf/emma-form';
import { PrismaService } from '../prisma/prisma.service';
import {
  EDITABLE_STATES,
  cleanDraftText,
  draftState,
  guestWroteAgain,
  planDraft,
  sendStateOf,
  suggestedStatus,
  type DraftState,
} from './puzzel-draft-logic';
import { normalizeAnalysisDetails, replyNeedsInvoice, requestsNeedingInvoice, type AnalysisDetails } from './puzzel-guest-request';
import { noInvoiceNote } from './puzzel-reply';
import { confirmedStays, sameDecided } from './puzzel-reservation-decision';
import {
  NOT_CONNECTED_NOTE,
  asksAboutWishes,
  invoiceTargets,
  besideByHand,
  leftOutRequestsNote,
  notAttachedNote,
  readInvoicesOf,
  readOnce,
  runInvoiceStep,
  sharedNote,
  staysToInvoice,
  waitedForWishes,
  wishesFor,
  invoicesOn,
  type FoundReservation,
  type PuzzelInvoiceBridge,
} from './puzzel-invoice-bridge';
import { missingForWishes } from './puzzel-invoice-changes';
import { ACTIVE_TICKET_STATUSES, latestMail, safeErrorText } from './puzzel-sync-logic';
import { PuzzelTicketHotelService } from './puzzel-ticket-hotel.service';

const PDF = 'application/pdf';
/** Saving the invoices of a reply: up to 15 files of 10 MB. */
const SAVE_TIMEOUT_MS = 30_000;
const NOT_SAVED_NOTE = 'Die Rechnung konnte nicht gespeichert werden. Bitte erneut versuchen.';
/** An invoice step that takes longer than this has got stuck. */
const STUCK_AFTER_MS = 5 * 60_000;

/** So long a reply somebody still works on stays, although its ticket is closed. */
const KEEP_CLOSED_MS = 24 * 60 * 60_000;

/** To see whether the guest has written again since the reply. */
const MAIL_TIMES = { select: { puzzelEmailId: true, direction: true, sentAt: true } } satisfies Prisma.PuzzelTicket$messagesArgs;

const ANALYSIS_NOW = { select: { analysis: { select: { messagesHash: true, details: true } } } } satisfies Prisma.PuzzelTicketDefaultArgs;

const DRAFT_INCLUDE = {
  sentAction: { select: { id: true, status: true, requestedByUserId: true, finishedAt: true, error: true, result: true } },
  ticket: { select: { messages: MAIL_TIMES, analysis: { select: { messagesHash: true, details: true } } } },
  attachments: {
    orderBy: { createdAt: 'asc' },
    select: { id: true, fileName: true, mimeType: true, size: true, source: true, createdAt: true },
  },
} satisfies Prisma.PuzzelReplyDraftInclude;

/** What the reply has to know about the invoices, kept with the analysis. */
export type InvoiceFacts = Pick<AnalysisDetails, 'platformInvoices' | 'invoiceGaps'>;

type DraftRow = Prisma.PuzzelReplyDraftGetPayload<{ include: typeof DRAFT_INCLUDE }>;

/** What has changed since the invoices of a draft were fetched (draft.reservations). */
function sinceFetched(reservations: Prisma.JsonValue | null, d: Pick<AnalysisDetails, 'requests' | 'reservationSearch'>) {
  const fetched = (Array.isArray(reservations) ? (reservations as Partial<FoundReservation>[]) : []).filter((f) => !f?.open);
  const results = d.reservationSearch?.results ?? [];
  const now = staysToInvoice(results, invoiceTargets(d.requests));
  const confirmed = results.flatMap(confirmedStays).map((s) => s.reservationId);
  const requestsNow = (f: Partial<FoundReservation>) => now.find((s) => s.reservationId === f?.reservationId)?.requests ?? [];
  return {
    /** Confirmed after the invoices of the others were fetched. */
    added: fetched.length ? now.filter((s) => !fetched.some((f) => String(f?.reservationId) === s.reservationId)) : [],
    /** No longer confirmed, or not for each of the requests it was fetched for: other wishes belong on it. Fetched before all of them were kept: the first one is known. */
    gone: fetched.some((f) => !confirmed.includes(String(f?.reservationId)) || (f.requests ?? [f.requestIndex!]).some((i) => !requestsNow(f).includes(i))),
    /** Confirmed for one more request. */
    shared: fetched.filter((f) => f.requests && requestsNow(f).some((i) => !f.requests!.includes(i))).map((f) => String(f.reservationId)),
  };
}

export type DraftView = NonNullable<Awaited<ReturnType<PuzzelDraftService['view']>>>;

/**
 * For people who may not see reservations: neither which ones the invoices came
 * from, nor who was on an invoice before. before: [] says that it was changed.
 */
export const withoutReservations = (draft: DraftView): DraftView => ({
  ...draft,
  reservations: null,
  attachments: draft.attachments.map((a) => ('invoice' in a && a.invoice.before ? { ...a, invoice: { ...a.invoice, before: [] } } : a)),
});

/**
 * The prepared reply of a ticket: written from the AI analysis, changed by
 * staff, sent by a person with the normal reply action (signed with their
 * name). This service never sends anything to Puzzel or to the guest.
 */
@Injectable()
export class PuzzelDraftService implements OnModuleInit {
  private readonly log = new Logger(PuzzelDraftService.name);
  /** Closed ticket → when a person asked for a reply to it. Forgotten at a restart, then the reply is put aside with the next sync. */
  private readonly askedWhileClosed = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly hotels: PuzzelTicketHotelService,
  ) {}

  /** An invoice step cut off by a restart can be started again. */
  async onModuleInit() {
    try {
      await this.prisma.puzzelReplyDraft.updateMany({
        where: { invoiceStep: PuzzelInvoiceStep.RUNNING },
        data: { invoiceStep: PuzzelInvoiceStep.FAILED, invoiceNote: 'Abgebrochen: Die API wurde neu gestartet. Bitte erneut versuchen.' },
      });
    } catch (e) {
      this.log.warn(`[Puzzel] Offene Rechnungsschritte konnten nicht geschlossen werden: ${safeErrorText(e)}`);
    }
  }

  // -------------------------------------------------------------------------
  // From the analysis
  // -------------------------------------------------------------------------

  /**
   * Bring the ticket's draft in line with its analysis (after every analysis).
   * renewed: the reply was written again for the same emails.
   */
  async syncFromAnalysis(ticketId: string, opts: { force?: boolean; renewed?: boolean } = {}, invoices = this.invoiceReader(ticketId)): Promise<void> {
    const ticket = await this.prisma.puzzelTicket.findUnique({
      where: { id: ticketId },
      select: {
        status: true,
        analysis: { select: { messagesHash: true, details: true, suggestedReply: true } },
        messages: { select: { puzzelEmailId: true, direction: true, sentAt: true } },
        draft: { include: { sentAction: { select: { status: true } } } },
      },
    });
    if (!ticket?.analysis) return;
    const existing = ticket.draft;
    const replyText = ticket.analysis.suggestedReply?.trim() || null;
    const ticketActive = ACTIVE_TICKET_STATUSES.includes(ticket.status);
    if (opts.force && !ticketActive) this.askedWhileClosed.set(ticketId, Date.now());
    const plan = planDraft({
      existing: existing
        ? {
            status: existing.status,
            messagesHash: existing.messagesHash,
            edited: existing.text !== existing.aiText,
            sendState: sendStateOf(existing.sentAction?.status),
          }
        : null,
      analysisHash: ticket.analysis.messagesHash,
      replyText,
      ticketActive,
      latestInbound: latestMail(ticket.messages)?.direction === 'INBOUND',
      force: opts.force,
      renewed: opts.renewed,
    });
    if (plan === 'keep') return;
    if (plan === 'supersede') {
      await this.prisma.puzzelReplyDraft.update({
        where: { id: existing!.id },
        data: { status: PuzzelDraftStatus.SUPERSEDED, closedAt: new Date(), closedByUserId: null },
      });
      return;
    }

    const details = normalizeAnalysisDetails(ticket.analysis.details);
    const kind = details.replyKind ?? 'answer_only';
    const fields = {
      messagesHash: ticket.analysis.messagesHash,
      status: PuzzelDraftStatus.OPEN,
      kind,
      aiText: replyText!,
      text: replyText!,
      invoiceStep: replyNeedsInvoice(kind) ? PuzzelInvoiceStep.TODO : PuzzelInvoiceStep.NOT_NEEDED,
      // No invoice because Expedia sends it, or there is none yet: say so, a plain "not needed" would look like a mistake.
      invoiceNote: replyNeedsInvoice(kind) ? null : noInvoiceNote(details),
      editedByUserId: null,
      editedAt: null,
      closedByUserId: null,
      closedAt: null,
      sentActionId: null,
    };
    let draftId: string;
    if (!existing) {
      draftId = (await this.prisma.puzzelReplyDraft.create({ data: { ticketId, ...fields } })).id;
    } else {
      const send = sendStateOf(existing.sentAction?.status);
      const wasOpenUnsent = existing.status === PuzzelDraftStatus.OPEN && (send === 'none' || send === 'failed');
      const notSent: Prisma.PuzzelAttachmentWhereInput = { OR: [{ actionId: null }, { action: { status: PuzzelActionStatus.FAILED } }] };
      await this.prisma.$transaction([
        // Invoices made for the old answer would be wrong now.
        this.prisma.puzzelAttachment.deleteMany({
          where: { draftId: existing.id, source: PuzzelAttachmentSource.INVOICE, ...notSent },
        }),
        // Sent files stay with their reply only; files a person attached to an unsent draft stay on it.
        this.prisma.puzzelAttachment.updateMany({
          where: wasOpenUnsent
            ? { draftId: existing.id, action: { status: { not: PuzzelActionStatus.FAILED } } }
            : { draftId: existing.id },
          data: { draftId: null },
        }),
        this.prisma.puzzelReplyDraft.update({ where: { id: existing.id }, data: { ...fields, reservations: Prisma.DbNull } }),
      ]);
      draftId = existing.id;
    }
    this.log.log(`[Puzzel] Entwurf ${draftId} (${kind}) ${plan === 'create' ? 'erstellt' : 'neu erstellt'}`);
    await this.prepareInvoice(draftId, invoices);
  }

  /** Somebody answered the guest: an open draft is no longer needed. One that is being sent, or was, stays. */
  async closeAnswered(ticketId: string): Promise<void> {
    const draft = await this.prisma.puzzelReplyDraft.findUnique({
      where: { ticketId },
      select: { id: true, status: true, sentActionId: true, sentAction: { select: { status: true } } },
    });
    const send = sendStateOf(draft?.sentAction?.status);
    if (draft?.status !== PuzzelDraftStatus.OPEN || (send !== 'none' && send !== 'failed')) return;
    await this.prisma.puzzelReplyDraft.updateMany({
      where: { id: draft.id, status: PuzzelDraftStatus.OPEN, sentActionId: draft.sentActionId },
      data: { status: PuzzelDraftStatus.SUPERSEDED, closedAt: new Date(), closedByUserId: null },
    });
  }

  /**
   * Open drafts of tickets that are no longer active are not needed any more.
   * They stay for a day where a person closed the ticket here (setting it back
   * must bring the reply back), or asked for a reply to a closed one.
   */
  async supersedeInactive(): Promise<void> {
    try {
      const since = Date.now() - KEEP_CLOSED_MS;
      for (const [id, at] of this.askedWhileClosed) if (at < since) this.askedWhileClosed.delete(id);
      // Open again: when it is closed the next time, that is the end of the reply.
      const asked = [...this.askedWhileClosed.keys()];
      const reopened = asked.length ? await this.prisma.puzzelTicket.findMany({ where: { id: { in: asked }, status: { in: ACTIVE_TICKET_STATUSES } }, select: { id: true } }) : [];
      for (const { id } of reopened) this.askedWhileClosed.delete(id);
      const inactive = {
        status: PuzzelDraftStatus.OPEN,
        ticket: { status: { notIn: ACTIVE_TICKET_STATUSES } },
        OR: [{ sentActionId: null }, { sentAction: { status: PuzzelActionStatus.FAILED } }],
      } satisfies Prisma.PuzzelReplyDraftWhereInput;
      const lastStatus = {
        where: { type: PuzzelActionType.STATUS, status: PuzzelActionStatus.SUCCEEDED },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { payload: true, finishedAt: true },
      } satisfies Prisma.PuzzelTicket$actionsArgs;
      const drafts = await this.prisma.puzzelReplyDraft.findMany({ where: inactive, select: { id: true, ticketId: true, ticket: { select: { actions: lastStatus } } } });
      const closedHere = (last: { payload: unknown; finishedAt: Date | null } | undefined) =>
        (last?.payload as { status?: unknown } | undefined)?.status === 'RESOLVED' && +(last?.finishedAt ?? 0) >= since;
      const over = drafts.filter((d) => !this.askedWhileClosed.has(d.ticketId) && !closedHere(d.ticket.actions[0])).map((d) => d.id);
      if (!over.length) return;
      const done = await this.prisma.puzzelReplyDraft.updateMany({
        where: { ...inactive, id: { in: over } },
        data: { status: PuzzelDraftStatus.SUPERSEDED, closedAt: new Date(), closedByUserId: null },
      });
      if (done.count) this.log.log(`[Puzzel] ${done.count} Entwurf/Entwürfe abgelegt (Ticket geschlossen)`);
    } catch (e) {
      this.log.warn(`[Puzzel] Entwürfe geschlossener Tickets nicht abgelegt: ${safeErrorText(e)}`);
    }
  }

  // -------------------------------------------------------------------------
  // Invoice
  // -------------------------------------------------------------------------

  /**
   * The invoices of a ticket, from the EMMA of its hotel. For one click: every
   * step that gets it shares the invoices it has read, so EMMA is asked once
   * for each stay. Not to be kept: the next click has to see the invoices as
   * they are then.
   */
  invoiceReader(ticketId: string): PuzzelInvoiceBridge {
    let known: Promise<PuzzelInvoiceBridge> | undefined;
    const bridge = () => (known ??= this.hotels.bridgeOf(ticketId));
    return readOnce({
      name: 'EMMA',
      isConnected: async () => (await bridge()).isConnected(),
      invoicesOf: async (stay) => (await bridge()).invoicesOf(stay),
    });
  }

  /** Would the invoices of this ticket come by themselves after the reservation is confirmed? */
  async invoicesComeAlone(ticketId: string): Promise<boolean> {
    return this.invoiceReader(ticketId).isConnected().catch(() => false);
  }

  /**
   * What the reply has to know about the invoices of the confirmed stays:
   * which of them a booking platform sends, for which stay there is none yet,
   * and what the guest still has to say before the new recipient can be
   * written on them. Reads the invoices in the hotel system, because only the
   * address on them tells. Null when it is not known now: not connected, no
   * answer, or a person has to decide.
   */
  async invoiceFacts(details: Pick<AnalysisDetails, 'requests' | 'reservationSearch'>, invoices: PuzzelInvoiceBridge): Promise<InvoiceFacts | null> {
    const targets = requestsNeedingInvoice(details.requests).length ? invoiceTargets(details.requests) : [];
    const results = details.reservationSearch?.results ?? [];
    const stays = staysToInvoice(results, targets);
    const facts: InvoiceFacts = { platformInvoices: [], invoiceGaps: [] };
    if (!stays.length) return facts;
    try {
      if (!(await invoices.isConnected())) return null;
      for (const [n, read] of (await readInvoicesOf(invoices, stays)).entries()) {
        if (read.status === 'rejected') throw read.reason;
        const stay = stays[n];
        const { reservationId } = stay;
        const { invoices: ours, platform } = read.value;
        if (platform) facts.platformInvoices.push({ reservationId, platform, ours: ours.length > 0 });
        const wanted = wishesFor(details.requests, stay);
        const ask = new Set<string>();
        for (const i of ours) for (const what of await missingForWishes(i.pdf, wanted, i)) ask.add(what);
        const none = !ours.length && !platform;
        if (none || ask.size) facts.invoiceGaps.push({ reservationId, none, ask: [...ask] });
      }
      return facts;
    } catch (e) {
      // The invoice step runs into the same and tells the person.
      this.log.log(`[Puzzel] Vor der Antwort nicht geklärt, wer die Rechnung schickt: ${safeErrorText(e)}`);
      return null;
    }
  }

  /**
   * A person confirmed a reservation of the ticket, or took that back: bring
   * the draft's invoices in line. Fetched invoices of a reservation that is no
   * longer confirmed, or no longer for one of its requests, are removed; files
   * a person attached stay. When another reservation was added, or one of them
   * for one more request, all are fetched again, unless a person has changed
   * one of the files: then a note says what is still to do. Throws when
   * they cannot be removed, so nobody sends a wrong invoice unnoticed.
   */
  async reservationsDecided(ticketId: string, invoices = this.invoiceReader(ticketId)): Promise<void> {
    const draft = await this.prisma.puzzelReplyDraft.findUnique({
      where: { ticketId },
      select: { id: true, status: true, invoiceStep: true, invoiceNote: true, reservations: true, sentAction: { select: { status: true } }, ticket: { select: { analysis: { select: { details: true } } } } },
    });
    if (!draft || draft.status !== PuzzelDraftStatus.OPEN) return;
    const send = sendStateOf(draft.sentAction?.status);
    if (send !== 'none' && send !== 'failed') return;
    const details = normalizeAnalysisDetails(draft.ticket.analysis?.details);
    const { added, gone, shared } = sinceFetched(draft.reservations, details);
    const more = added.length > 0 || shared.length > 0;
    const byHand = more
      ? await this.prisma.puzzelAttachment.count({ where: { draftId: draft.id, source: PuzzelAttachmentSource.INVOICE, uploadedByUserId: { not: null } } })
      : 0;
    const again = gone || (more && !byHand);
    if (again) {
      await this.prisma.$transaction([
        this.prisma.puzzelAttachment.deleteMany({ where: { draftId: draft.id, source: PuzzelAttachmentSource.INVOICE } }),
        this.prisma.puzzelReplyDraft.updateMany({
          where: { id: draft.id, invoiceStep: { in: [PuzzelInvoiceStep.DONE, PuzzelInvoiceStep.FAILED] } },
          data: { invoiceStep: PuzzelInvoiceStep.TODO, invoiceNote: null },
        }),
        this.prisma.puzzelReplyDraft.update({ where: { id: draft.id }, data: { reservations: Prisma.DbNull } }),
      ]);
    } else if (more) {
      const notes = [notAttachedNote(added.map((s) => s.reservationId)), sharedNote(shared)];
      await this.prisma.puzzelReplyDraft.update({ where: { id: draft.id }, data: { invoiceNote: notes.filter(Boolean).join(' ') } });
    }
    // "Expedia sends it" was true for another reservation (the text was changed by hand, so it stays).
    if (draft.invoiceStep === PuzzelInvoiceStep.NOT_NEEDED && draft.invoiceNote && !noInvoiceNote(details)) {
      await this.prisma.puzzelReplyDraft.updateMany({
        where: { id: draft.id, invoiceStep: PuzzelInvoiceStep.NOT_NEEDED },
        data: { invoiceStep: PuzzelInvoiceStep.TODO, invoiceNote: null },
      });
    }
    await this.prepareInvoice(draft.id, invoices, { again });
  }

  /**
   * These tickets now belong to another hotel. A reservation number counts only
   * in its own hotel, so what was found and confirmed is dropped, and with it
   * the invoices that were fetched for it. The next sync searches again.
   */
  async forgetReservations(ticketIds: string[]): Promise<void> {
    if (!ticketIds.length) return;
    await this.prisma.$transaction([
      this.prisma.puzzelTicketReservation.deleteMany({ where: { ticketId: { in: ticketIds } } }),
      // In SQL: the time of the analysis stays, the sync compares it with the last loaded mails.
      this.prisma.$executeRaw`
        UPDATE "PuzzelTicketAnalysis" SET "details" = "details" - 'reservationSearch' - 'platformInvoices' - 'invoiceGaps'
        WHERE "ticketId" = ANY (${ticketIds}) AND jsonb_typeof("details") = 'object'`,
    ]);
    for (const id of ticketIds) await this.reservationsDecided(id);
  }

  /**
   * Run the invoice step if the draft needs one and has none yet. Never throws.
   * again: the fetched invoices were just removed; a PDF that a person attached
   * beside them does not stand in for them.
   */
  private async prepareInvoice(draftId: string, invoices: PuzzelInvoiceBridge, opts: { asItIs?: boolean; again?: boolean } = {}): Promise<void> {
    /** The step this call has started, while the draft was not rewritten and nobody else has finished it. */
    let same: Prisma.PuzzelReplyDraftWhereInput | null = null;
    try {
      const draft = await this.prisma.puzzelReplyDraft.findUnique({
        where: { id: draftId },
        include: {
          ticket: ANALYSIS_NOW,
          sentAction: { select: { status: true } },
          attachments: { where: { mimeType: PDF, data: { not: null } }, select: { id: true } },
        },
      });
      if (!draft || draft.status !== PuzzelDraftStatus.OPEN) return;
      const send = sendStateOf(draft.sentAction?.status);
      if (send !== 'none' && send !== 'failed') return;
      if (draft.invoiceStep === PuzzelInvoiceStep.NOT_NEEDED || draft.invoiceStep === PuzzelInvoiceStep.RUNNING) return;
      if (draft.attachments.length && !opts.again) {
        if (draft.invoiceStep !== PuzzelInvoiceStep.DONE) {
          await this.prisma.puzzelReplyDraft.update({ where: { id: draftId }, data: { invoiceStep: PuzzelInvoiceStep.DONE, invoiceNote: null } });
        }
        return;
      }
      const claimed = await this.prisma.puzzelReplyDraft.updateMany({
        where: { id: draftId, messagesHash: draft.messagesHash, invoiceStep: draft.invoiceStep },
        // What stands in reservations when the step ends was attached by a person meanwhile.
        data: { invoiceStep: PuzzelInvoiceStep.RUNNING, invoiceNote: null, reservations: Prisma.DbNull },
      });
      if (!claimed.count) return;
      same = { id: draftId, messagesHash: draft.messagesHash, invoiceStep: PuzzelInvoiceStep.RUNNING };

      const details = normalizeAnalysisDetails(draft.ticket.analysis?.details);
      let outcome: Awaited<ReturnType<typeof runInvoiceStep>>;
      try {
        outcome = await runInvoiceStep(invoices, details.requests, details.reservationSearch?.results ?? [], opts);
      } catch (e) {
        outcome = { step: 'FAILED', note: `Rechnungsschritt fehlgeschlagen: ${safeErrorText(e, 200)}`, reservations: [] };
      }
      // Save only if the draft was not rewritten meanwhile.
      const where = same;
      const files = outcome.step === 'DONE' ? outcome.files : [];
      const save = async (tx: Prisma.TransactionClient) => {
        // Attached from the editor while this step was running: that one counts, not a second one of the same name.
        const byHand = (await tx.puzzelAttachment.findMany({ where: { draftId, source: PuzzelAttachmentSource.INVOICE }, select: { fileName: true } })).map((a) => a.fileName);
        const meanwhile = byHand.length ? (await tx.puzzelReplyDraft.findUnique({ where: { id: draftId }, select: { reservations: true } }))?.reservations : null;
        const reservations = besideByHand(('reservations' in outcome && outcome.reservations) || [], Array.isArray(meanwhile) ? (meanwhile as FoundReservation[]) : [], byHand);
        // The same as when it is attached after the step has given up (PuzzelInvoiceEditorService.attach).
        const { step, note } =
          outcome.step === 'DONE'
            ? { step: outcome.step, note: [outcome.note, leftOutRequestsNote(details.requestsLeftOut)].filter(Boolean).join(' ') || null }
            : byHand.length
              ? { step: PuzzelInvoiceStep.DONE, note: notAttachedNote(reservations.filter((r) => r.open).map((r) => r.reservationId)) }
              : { step: outcome.step, note: 'note' in outcome ? outcome.note : null };
        const saved = await tx.puzzelReplyDraft.updateMany({ where, data: { invoiceStep: step, invoiceNote: note, ...(reservations.length ? { reservations } : {}) } });
        if (!saved.count) return;
        for (const f of files.filter((x) => !byHand.includes(x.fileName))) {
          await tx.puzzelAttachment.create({
            data: { ticketId: draft.ticketId, draftId, source: PuzzelAttachmentSource.INVOICE, uploadedByUserId: null, ...f },
          });
        }
      };
      await this.prisma.$transaction(save, { timeout: SAVE_TIMEOUT_MS });
      if (files.length) this.log.log(`[Puzzel] Entwurf ${draftId}: ${files.length} Rechnung(en) angehängt`);
      // Somebody decided about the reservations meanwhile. That click left the running step alone, so its invoices may be of the wrong stay.
      const now = (await this.prisma.puzzelReplyDraft.findUnique({ where: { id: draftId }, select: { ticket: ANALYSIS_NOW } }))?.ticket.analysis;
      const sameAnalysis = now?.messagesHash === draft.ticket.analysis?.messagesHash;
      const resultsNow = normalizeAnalysisDetails(now?.details).reservationSearch?.results ?? [];
      if (sameAnalysis && !sameDecided(resultsNow, details.reservationSearch?.results ?? [])) await this.reservationsDecided(draft.ticketId, invoices);
    } catch (e) {
      this.log.warn(`[Puzzel] Entwurf ${draftId}: Rechnungsschritt fehlgeschlagen: ${safeErrorText(e)}`);
      if (same) await this.notSaved(same);
    }
  }

  /** A step must not stay RUNNING, nobody could start it again. Tried twice: mostly the database has just failed. */
  private async notSaved(where: Prisma.PuzzelReplyDraftWhereInput): Promise<void> {
    const mark = () => this.prisma.puzzelReplyDraft.updateMany({ where, data: { invoiceStep: PuzzelInvoiceStep.FAILED, invoiceNote: NOT_SAVED_NOTE } });
    try {
      await mark().catch(() => wait(1000).then(mark));
    } catch (e) {
      this.log.warn(`[Puzzel] Rechnungsschritt nicht als fehlgeschlagen vermerkt: ${safeErrorText(e)}`);
    }
  }

  // -------------------------------------------------------------------------
  // For the page
  // -------------------------------------------------------------------------

  /** The draft as the ticket page shows it, or null. */
  async view(ticketId: string, analysisHash: string | null) {
    const draft = await this.prisma.puzzelReplyDraft.findUnique({ where: { ticketId }, include: DRAFT_INCLUDE });
    if (!draft) return null;
    return this.toView(draft, analysisHash);
  }

  /** One-word states for the ticket list. */
  async statesFor(ticketIds: string[]): Promise<Map<string, DraftState>> {
    if (!ticketIds.length) return new Map();
    const rows = await this.prisma.puzzelReplyDraft.findMany({
      where: { ticketId: { in: ticketIds } },
      select: {
        ticketId: true,
        status: true,
        invoiceStep: true,
        messagesHash: true,
        sentAction: { select: { status: true, finishedAt: true, result: true } },
        ticket: { select: { status: true, messages: MAIL_TIMES, analysis: { select: { messagesHash: true } } } },
        attachments: { where: { mimeType: PDF }, select: { id: true }, take: 1 },
      },
    });
    return new Map(
      rows.map((d) => {
        const state = draftState({
          status: d.status,
          invoiceStep: d.invoiceStep,
          hasInvoiceFile: d.attachments.length > 0,
          outdated: Boolean(d.ticket.analysis && d.ticket.analysis.messagesHash !== d.messagesHash),
          sendState: sendStateOf(d.sentAction?.status),
          guestWroteAgain: !!d.sentAction && guestWroteAgain(d.ticket.messages, d.sentAction),
        });
        // Kept for a while on a closed ticket (supersedeInactive), but nothing there waits for a person.
        const over = !ACTIVE_TICKET_STATUSES.includes(d.ticket.status) && EDITABLE_STATES.includes(state);
        return [d.ticketId, over ? 'superseded' : state];
      }),
    );
  }

  private async toView(draft: DraftRow, analysisHash: string | null) {
    const userIds = [draft.editedByUserId, draft.closedByUserId, draft.sentAction?.requestedByUserId].filter((x): x is string => Boolean(x));
    const users = userIds.length
      ? await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
      : [];
    const nameOf = (id: string | null | undefined) => (id ? users.find((u) => u.id === id)?.name ?? null : null);
    const { messages, analysis } = draft.ticket;
    const hasInvoiceFile = draft.attachments.some((a) => a.mimeType === PDF);
    const state = draftState({
      status: draft.status,
      invoiceStep: draft.invoiceStep,
      hasInvoiceFile,
      outdated: analysisHash !== null && analysisHash !== draft.messagesHash,
      sendState: sendStateOf(draft.sentAction?.status),
      guestWroteAgain: !!draft.sentAction && guestWroteAgain(messages, draft.sentAction),
    });
    const editable = EDITABLE_STATES.includes(state);
    const details = analysis?.messagesHash === draft.messagesHash ? normalizeAnalysisDetails(analysis.details) : null;
    const invoices = invoicesOn(draft.reservations);
    // Without the note the page fetches the invoice by itself: a draft from when it waited because of a wish, or EMMA is back.
    const noteIsOver = waitedForWishes(draft.invoiceNote) || (editable && draft.invoiceNote === NOT_CONNECTED_NOTE && (await this.invoicesComeAlone(draft.ticketId)));
    return {
      id: draft.id,
      state,
      editable,
      kind: draft.kind,
      text: draft.text,
      aiText: draft.aiText,
      edited: draft.text !== draft.aiText,
      editedByName: nameOf(draft.editedByUserId),
      editedAt: draft.editedAt,
      invoiceStep: draft.invoiceStep,
      invoiceNote: noteIsOver ? null : draft.invoiceNote,
      suggestedStatus: suggestedStatus({
        kind: draft.kind,
        invoiceStep: draft.invoiceStep,
        hasInvoiceFile,
        invoiceMissing: !!details && sinceFetched(draft.reservations, details).added.length > 0,
        details,
      }),
      reservations: draft.reservations,
      // Who each invoice is made out to now, and what was changed on it.
      attachments: draft.attachments.map((a) => {
        const on = a.source === PuzzelAttachmentSource.INVOICE ? invoices.find((i) => i.fileName === a.fileName) : undefined;
        return on ? { ...a, invoice: { name: splitAddress(on.recipient).rest[0] ?? on.recipient[0] ?? null, recipient: on.recipient, before: on.before, hint: on.hint } } : a;
      }),
      closedByName: nameOf(draft.closedByUserId),
      closedAt: draft.closedAt,
      sent: draft.sentAction
        ? {
            actionId: draft.sentAction.id,
            status: draft.sentAction.status,
            byName: nameOf(draft.sentAction.requestedByUserId),
            finishedAt: draft.sentAction.finishedAt,
            error: draft.sentAction.error,
          }
        : null,
      createdAt: draft.createdAt,
      updatedAt: draft.updatedAt,
    };
  }

  private async editable(ticketId: string) {
    const draft = await this.prisma.puzzelReplyDraft.findUnique({ where: { ticketId }, include: DRAFT_INCLUDE });
    if (!draft) throw new NotFoundException('Für dieses Ticket gibt es keinen vorbereiteten Entwurf');
    const view = await this.toView(draft, draft.ticket.analysis?.messagesHash ?? null);
    if (!view.editable) throw new BadRequestException('Dieser Entwurf kann nicht mehr geändert werden');
    return draft;
  }

  // -------------------------------------------------------------------------
  // Changes by staff
  // -------------------------------------------------------------------------

  async updateText(ticketId: string, userId: string, rawText: unknown) {
    const text = cleanDraftText(rawText);
    if (!text) throw new BadRequestException('Der Text ist leer oder zu lang');
    const draft = await this.editable(ticketId);
    if (text !== draft.text) {
      await this.prisma.puzzelReplyDraft.update({
        where: { id: draft.id },
        data: { text, editedByUserId: userId, editedAt: new Date() },
      });
    }
    return this.view(ticketId, null);
  }

  /** Put the draft aside; a new email from the guest makes a new one. */
  async discard(ticketId: string, userId: string) {
    const draft = await this.editable(ticketId);
    await this.prisma.puzzelReplyDraft.update({
      where: { id: draft.id },
      data: { status: PuzzelDraftStatus.DISCARDED, closedByUserId: userId, closedAt: new Date() },
    });
    return this.view(ticketId, null);
  }

  /**
   * Fetch the invoice now: after a failure, or as it is when the new recipient
   * cannot be written into it. That only when the page has told the person so;
   * after a failure nobody has seen it yet, so the step says it first. Should
   * a step that got stuck still end after all, only the first one is saved.
   */
  async retryInvoice(ticketId: string, invoices = this.invoiceReader(ticketId)) {
    const draft = await this.editable(ticketId);
    if (draft.invoiceStep === PuzzelInvoiceStep.NOT_NEEDED) throw new BadRequestException('Diese Antwort braucht keine Rechnung');
    const asItIs = draft.invoiceStep === PuzzelInvoiceStep.TODO && asksAboutWishes(draft.invoiceNote);
    const stuck = draft.invoiceStep === PuzzelInvoiceStep.RUNNING && Date.now() - draft.updatedAt.getTime() > STUCK_AFTER_MS;
    await this.prisma.puzzelReplyDraft.updateMany({
      where: {
        id: draft.id,
        // updatedAt: somebody else may have just started the stuck step again.
        OR: [{ invoiceStep: { in: [PuzzelInvoiceStep.FAILED, PuzzelInvoiceStep.DONE] } }, ...(stuck ? [{ invoiceStep: PuzzelInvoiceStep.RUNNING, updatedAt: draft.updatedAt }] : [])],
      },
      data: { invoiceStep: PuzzelInvoiceStep.TODO },
    });
    await this.prepareInvoice(draft.id, invoices, { asItIs });
    return this.view(ticketId, null);
  }

  /** The open draft of a ticket that a new upload goes to, or null. */
  async openDraftId(ticketId: string): Promise<string | null> {
    const draft = await this.prisma.puzzelReplyDraft.findUnique({
      where: { ticketId },
      select: { id: true, status: true, sentAction: { select: { status: true } } },
    });
    if (!draft || draft.status !== PuzzelDraftStatus.OPEN) return null;
    const send = sendStateOf(draft.sentAction?.status);
    return send === 'none' || send === 'failed' ? draft.id : null;
  }
}
