import { BadRequestException, Inject, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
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
import { normalizeAnalysisDetails, replyNeedsInvoice } from './puzzel-guest-request';
import { isConfirmed } from './puzzel-reservation-decision';
import { PUZZEL_INVOICE_BRIDGE, runInvoiceStep, type PuzzelInvoiceBridge } from './puzzel-invoice-bridge';
import { ACTIVE_TICKET_STATUSES, safeErrorText } from './puzzel-sync-logic';

const PDF = 'application/pdf';

const DRAFT_INCLUDE = {
  sentAction: { select: { id: true, status: true, requestedByUserId: true, finishedAt: true, error: true } },
  attachments: {
    orderBy: { createdAt: 'asc' },
    select: { id: true, fileName: true, mimeType: true, size: true, source: true, createdAt: true },
  },
} satisfies Prisma.PuzzelReplyDraftInclude;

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
    @Inject(PUZZEL_INVOICE_BRIDGE) private readonly bridge: PuzzelInvoiceBridge,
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
  async syncFromAnalysis(ticketId: string, opts: { force?: boolean; renewed?: boolean } = {}): Promise<void> {
    const ticket = await this.prisma.puzzelTicket.findUnique({
      where: { id: ticketId },
      select: {
        status: true,
        analysis: { select: { messagesHash: true, details: true, suggestedReply: true } },
        messages: { orderBy: { puzzelEmailId: 'desc' }, take: 1, select: { direction: true } },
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
      latestInbound: ticket.messages[0]?.direction === 'INBOUND',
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
      invoiceNote: null,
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
    await this.prepareInvoice(draftId);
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

  /** Would the invoices come by themselves after the reservation is confirmed? */
  async invoicesComeAlone(): Promise<boolean> {
    return this.bridge.isConnected().catch(() => false);
  }

  /**
   * A person confirmed a reservation of the ticket, or took that back: bring
   * the draft's invoices in line. Fetched invoices of a reservation that is no
   * longer confirmed are removed; files a person attached stay. Throws when
   * they cannot be removed, so nobody sends a wrong invoice unnoticed.
   */
  async reservationsDecided(ticketId: string): Promise<void> {
    const draft = await this.prisma.puzzelReplyDraft.findUnique({
      where: { ticketId },
      select: { id: true, status: true, reservations: true, sentAction: { select: { status: true } }, ticket: { select: { analysis: { select: { details: true } } } } },
    });
    if (!draft || draft.status !== PuzzelDraftStatus.OPEN) return;
    const send = sendStateOf(draft.sentAction?.status);
    if (send !== 'none' && send !== 'failed') return;
    const results = normalizeAnalysisDetails(draft.ticket.analysis?.details).reservationSearch?.results ?? [];
    const confirmed = results.filter(isConfirmed).map((r) => r.match!.reservationId);
    const fetched = Array.isArray(draft.reservations) ? (draft.reservations as { reservationId?: unknown }[]) : [];
    if (fetched.some((f) => !confirmed.includes(String(f?.reservationId)))) {
      await this.prisma.$transaction([
        this.prisma.puzzelAttachment.deleteMany({ where: { draftId: draft.id, source: PuzzelAttachmentSource.INVOICE } }),
        this.prisma.puzzelReplyDraft.updateMany({
          where: { id: draft.id, invoiceStep: { in: [PuzzelInvoiceStep.DONE, PuzzelInvoiceStep.FAILED] } },
          data: { invoiceStep: PuzzelInvoiceStep.TODO, invoiceNote: null },
        }),
        this.prisma.puzzelReplyDraft.update({ where: { id: draft.id }, data: { reservations: Prisma.DbNull } }),
      ]);
    }
    await this.prepareInvoice(draft.id);
  }

  /** Run the invoice step if the draft needs one and has none yet. Never throws. */
  async prepareInvoice(draftId: string, opts: { changesDone?: boolean } = {}): Promise<void> {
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
        outcome = await runInvoiceStep(this.bridge, details.requests, details.reservationSearch?.results ?? [], opts);
      } catch (e) {
        outcome = { step: 'FAILED', note: `Rechnungsschritt fehlgeschlagen: ${safeErrorText(e, 200)}`, reservations: [] };
      }
      // Save only if the draft was not rewritten meanwhile.
      const same = { id: draftId, messagesHash: draft.messagesHash, invoiceStep: PuzzelInvoiceStep.RUNNING };
      if (outcome.step === 'DONE') {
        const files = outcome.files;
        await this.prisma.$transaction(async (tx) => {
          const saved = await tx.puzzelReplyDraft.updateMany({
            where: same,
            data: { invoiceStep: PuzzelInvoiceStep.DONE, invoiceNote: outcome.note, reservations: outcome.reservations },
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
      invoiceNote: draft.invoiceNote,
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

  /** Fetch the invoice now: after a failure, or after the changes the guest wants were made in EMMA. */
  async retryInvoice(ticketId: string) {
    const draft = await this.editable(ticketId);
    if (draft.invoiceStep === PuzzelInvoiceStep.NOT_NEEDED) throw new BadRequestException('Diese Antwort braucht keine Rechnung');
    await this.prisma.puzzelReplyDraft.updateMany({
      where: { id: draft.id, invoiceStep: { in: [PuzzelInvoiceStep.FAILED, PuzzelInvoiceStep.DONE] } },
      data: { invoiceStep: PuzzelInvoiceStep.TODO },
    });
    await this.prepareInvoice(draft.id, { changesDone: true });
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
