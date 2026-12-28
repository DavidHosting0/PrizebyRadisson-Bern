import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import {
  Prisma,
  PuzzelActionStatus,
  PuzzelAttachmentSource,
  PuzzelDraftStatus,
  PuzzelInvoiceStep,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  EDITABLE_STATES,
  cleanDraftText,
  draftState,
  planDraft,
  sendStateOf,
  type DraftState,
} from './puzzel-draft-logic';
import { normalizeAnalysisDetails, replyNeedsInvoice, requestsNeedingInvoice, type AnalysisDetails } from './puzzel-guest-request';
import { noInvoiceNote } from './puzzel-reply';
import { confirmedStays } from './puzzel-reservation-decision';
import {
  asksAboutWishes,
  invoiceTargets,
  leftOutRequestsNote,
  readInvoicesOf,
  readOnce,
  runInvoiceStep,
  staysToInvoice,
  waitedForWishes,
  wishesFor,
  type PuzzelInvoiceBridge,
} from './puzzel-invoice-bridge';
import { missingForWishes } from './puzzel-invoice-changes';
import { ACTIVE_TICKET_STATUSES, latestMail, safeErrorText } from './puzzel-sync-logic';
import { PuzzelTicketHotelService } from './puzzel-ticket-hotel.service';

const PDF = 'application/pdf';

const DRAFT_INCLUDE = {
  sentAction: { select: { id: true, status: true, requestedByUserId: true, finishedAt: true, error: true } },
  attachments: {
    orderBy: { createdAt: 'asc' },
    select: { id: true, fileName: true, mimeType: true, size: true, source: true, createdAt: true },
  },
} satisfies Prisma.PuzzelReplyDraftInclude;

/** What the reply has to know about the invoices, kept with the analysis. */
export type InvoiceFacts = Pick<AnalysisDetails, 'platformInvoices' | 'invoiceGaps'>;

type DraftRow = Prisma.PuzzelReplyDraftGetPayload<{ include: typeof DRAFT_INCLUDE }>;

/**
 * The prepared reply of a ticket: written from the AI analysis, changed by
 * staff, sent by a person with the normal reply action (signed with their
 * name). This service never sends anything to Puzzel or to the guest.
 */
@Injectable()
export class PuzzelDraftService implements OnModuleInit {
  private readonly log = new Logger(PuzzelDraftService.name);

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
      ticketActive: ACTIVE_TICKET_STATUSES.includes(ticket.status),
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

  /** Open drafts of tickets that are no longer active are not needed any more. */
  async supersedeInactive(): Promise<void> {
    try {
      const done = await this.prisma.puzzelReplyDraft.updateMany({
        where: {
          status: PuzzelDraftStatus.OPEN,
          ticket: { status: { notIn: ACTIVE_TICKET_STATUSES } },
          OR: [{ sentActionId: null }, { sentAction: { status: PuzzelActionStatus.FAILED } }],
        },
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
        const { reservationId } = stays[n];
        const { invoices: ours, platform } = read.value;
        if (platform) facts.platformInvoices.push({ reservationId, platform, ours: ours.length > 0 });
        const wanted = wishesFor(reservationId, details.requests, results, targets);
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
   * longer confirmed are removed; files a person attached stay. When another
   * reservation was added, all are fetched again, unless a person has changed
   * one of the files: then a note says what is still missing. Throws when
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
    const results = details.reservationSearch?.results ?? [];
    const confirmed = results.flatMap(confirmedStays).map((s) => s.reservationId);
    const fetched = Array.isArray(draft.reservations) ? (draft.reservations as { reservationId?: unknown }[]) : [];
    const ids = fetched.map((f) => String(f?.reservationId));
    const added = ids.length ? staysToInvoice(results, invoiceTargets(details.requests)).filter((s) => !ids.includes(s.reservationId)) : [];
    const byHand = added.length
      ? await this.prisma.puzzelAttachment.count({ where: { draftId: draft.id, source: PuzzelAttachmentSource.INVOICE, uploadedByUserId: { not: null } } })
      : 0;
    if (ids.some((id) => !confirmed.includes(id)) || (added.length && !byHand)) {
      await this.prisma.$transaction([
        this.prisma.puzzelAttachment.deleteMany({ where: { draftId: draft.id, source: PuzzelAttachmentSource.INVOICE } }),
        this.prisma.puzzelReplyDraft.updateMany({
          where: { id: draft.id, invoiceStep: { in: [PuzzelInvoiceStep.DONE, PuzzelInvoiceStep.FAILED] } },
          data: { invoiceStep: PuzzelInvoiceStep.TODO, invoiceNote: null },
        }),
        this.prisma.puzzelReplyDraft.update({ where: { id: draft.id }, data: { reservations: Prisma.DbNull } }),
      ]);
    } else if (added.length) {
      await this.prisma.puzzelReplyDraft.update({
        where: { id: draft.id },
        data: { invoiceNote: `Noch nicht angehängt: die Rechnung zu Reservierung ${added.map((s) => s.reservationId).join(', ')}. Bitte im Rechnungs-Editor anhängen.` },
      });
    }
    // "Expedia sends it" was true for another reservation (the text was changed by hand, so it stays).
    if (draft.invoiceStep === PuzzelInvoiceStep.NOT_NEEDED && draft.invoiceNote && !noInvoiceNote(details)) {
      await this.prisma.puzzelReplyDraft.updateMany({
        where: { id: draft.id, invoiceStep: PuzzelInvoiceStep.NOT_NEEDED },
        data: { invoiceStep: PuzzelInvoiceStep.TODO, invoiceNote: null },
      });
    }
    await this.prepareInvoice(draft.id, invoices);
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

  /** Run the invoice step if the draft needs one and has none yet. Never throws. */
  private async prepareInvoice(draftId: string, invoices: PuzzelInvoiceBridge, opts: { asItIs?: boolean } = {}): Promise<void> {
    try {
      const draft = await this.prisma.puzzelReplyDraft.findUnique({
        where: { id: draftId },
        include: {
          ticket: { select: { analysis: { select: { details: true } } } },
          sentAction: { select: { status: true } },
          attachments: { where: { mimeType: PDF, data: { not: null } }, select: { id: true } },
        },
      });
      if (!draft || draft.status !== PuzzelDraftStatus.OPEN) return;
      const send = sendStateOf(draft.sentAction?.status);
      if (send !== 'none' && send !== 'failed') return;
      if (draft.invoiceStep === PuzzelInvoiceStep.NOT_NEEDED || draft.invoiceStep === PuzzelInvoiceStep.RUNNING) return;
      if (draft.attachments.length) {
        if (draft.invoiceStep !== PuzzelInvoiceStep.DONE) {
          await this.prisma.puzzelReplyDraft.update({ where: { id: draftId }, data: { invoiceStep: PuzzelInvoiceStep.DONE, invoiceNote: null } });
        }
        return;
      }
      const claimed = await this.prisma.puzzelReplyDraft.updateMany({
        where: { id: draftId, messagesHash: draft.messagesHash, invoiceStep: draft.invoiceStep },
        data: { invoiceStep: PuzzelInvoiceStep.RUNNING, invoiceNote: null },
      });
      if (!claimed.count) return;

      const details = normalizeAnalysisDetails(draft.ticket.analysis?.details);
      let outcome: Awaited<ReturnType<typeof runInvoiceStep>>;
      try {
        outcome = await runInvoiceStep(invoices, details.requests, details.reservationSearch?.results ?? [], opts);
      } catch (e) {
        outcome = { step: 'FAILED', note: `Rechnungsschritt fehlgeschlagen: ${safeErrorText(e, 200)}`, reservations: [] };
      }
      // Save only if the draft was not rewritten meanwhile.
      const same = { id: draftId, messagesHash: draft.messagesHash, invoiceStep: PuzzelInvoiceStep.RUNNING };
      if (outcome.step === 'DONE') {
        const files = outcome.files;
        const note = [outcome.note, leftOutRequestsNote(details.requestsLeftOut)].filter(Boolean).join(' ') || null;
        await this.prisma.$transaction(async (tx) => {
          const saved = await tx.puzzelReplyDraft.updateMany({
            where: same,
            data: { invoiceStep: PuzzelInvoiceStep.DONE, invoiceNote: note, reservations: outcome.reservations },
          });
          if (!saved.count) return;
          for (const f of files) {
            await tx.puzzelAttachment.create({
              data: { ticketId: draft.ticketId, draftId, source: PuzzelAttachmentSource.INVOICE, uploadedByUserId: null, ...f },
            });
          }
        });
        this.log.log(`[Puzzel] Entwurf ${draftId}: ${files.length} Rechnung(en) angehängt`);
      } else {
        await this.prisma.puzzelReplyDraft.updateMany({
          where: same,
          data: {
            invoiceStep: outcome.step === 'NOT_NEEDED' ? PuzzelInvoiceStep.NOT_NEEDED : outcome.step,
            invoiceNote: 'note' in outcome ? outcome.note : null,
            ...('reservations' in outcome && outcome.reservations.length ? { reservations: outcome.reservations } : {}),
          },
        });
      }
    } catch (e) {
      this.log.warn(`[Puzzel] Entwurf ${draftId}: Rechnungsschritt fehlgeschlagen: ${safeErrorText(e)}`);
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
        sentAction: { select: { status: true } },
        ticket: { select: { analysis: { select: { messagesHash: true } } } },
        attachments: { where: { mimeType: PDF }, select: { id: true }, take: 1 },
      },
    });
    return new Map(
      rows.map((d) => [
        d.ticketId,
        draftState({
          status: d.status,
          invoiceStep: d.invoiceStep,
          hasInvoiceFile: d.attachments.length > 0,
          outdated: Boolean(d.ticket.analysis && d.ticket.analysis.messagesHash !== d.messagesHash),
          sendState: sendStateOf(d.sentAction?.status),
        }),
      ]),
    );
  }

  private async toView(draft: DraftRow, analysisHash: string | null) {
    const userIds = [draft.editedByUserId, draft.closedByUserId, draft.sentAction?.requestedByUserId].filter((x): x is string => Boolean(x));
    const users = userIds.length
      ? await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
      : [];
    const nameOf = (id: string | null | undefined) => (id ? users.find((u) => u.id === id)?.name ?? null : null);
    const state = draftState({
      status: draft.status,
      invoiceStep: draft.invoiceStep,
      hasInvoiceFile: draft.attachments.some((a) => a.mimeType === PDF),
      outdated: analysisHash !== null && analysisHash !== draft.messagesHash,
      sendState: sendStateOf(draft.sentAction?.status),
    });
    return {
      id: draft.id,
      state,
      editable: EDITABLE_STATES.includes(state),
      kind: draft.kind,
      text: draft.text,
      aiText: draft.aiText,
      edited: draft.text !== draft.aiText,
      editedByName: nameOf(draft.editedByUserId),
      editedAt: draft.editedAt,
      invoiceStep: draft.invoiceStep,
      // A draft from when the invoice waited because of a wish: without the note the page fetches it by itself.
      invoiceNote: waitedForWishes(draft.invoiceNote) ? null : draft.invoiceNote,
      reservations: draft.reservations,
      attachments: draft.attachments,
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
    const draft = await this.prisma.puzzelReplyDraft.findUnique({
      where: { ticketId },
      include: { ...DRAFT_INCLUDE, ticket: { select: { analysis: { select: { messagesHash: true } } } } },
    });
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
   * after a failure nobody has seen it yet, so the step says it first.
   */
  async retryInvoice(ticketId: string, invoices = this.invoiceReader(ticketId)) {
    const draft = await this.editable(ticketId);
    if (draft.invoiceStep === PuzzelInvoiceStep.NOT_NEEDED) throw new BadRequestException('Diese Antwort braucht keine Rechnung');
    const asItIs = draft.invoiceStep === PuzzelInvoiceStep.TODO && asksAboutWishes(draft.invoiceNote);
    await this.prisma.puzzelReplyDraft.updateMany({
      where: { id: draft.id, invoiceStep: { in: [PuzzelInvoiceStep.FAILED, PuzzelInvoiceStep.DONE] } },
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
