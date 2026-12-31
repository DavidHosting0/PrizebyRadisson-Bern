import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PuzzelAttachmentSource, PuzzelDraftStatus, PuzzelInvoiceStep } from '@prisma/client';
import type { EmmaInvoice } from '../emma/emma-invoice-fetch';
import { InvoicePdfError, changeRecipient, readInvoice, type InvoiceView } from '../invoice-pdf/invoice-pdf';
import type { Known } from '../invoice-pdf/invoice-recipient';
import { PrismaService } from '../prisma/prisma.service';
import { PuzzelActionsService } from './puzzel-actions.service';
import { PuzzelDraftService } from './puzzel-draft.service';
import { invoiceFileName } from './puzzel-emma-invoices';
import { normalizeAnalysisDetails } from './puzzel-guest-request';
import { inEmma, inPdf, onInvoice, proposeRecipient } from './puzzel-invoice-changes';
import { notAttachedNote, withEdited, type FoundReservation } from './puzzel-invoice-bridge';
import { platformInList, platformOnInvoice } from './puzzel-platform-invoices';
import { confirmedStays } from './puzzel-reservation-decision';
import { readEach, safeErrorText } from './puzzel-sync-logic';
import { NO_EMMA, PuzzelTicketHotelService } from './puzzel-ticket-hotel.service';

/**
 * The invoice editor of a ticket: which invoices there are, what is on one,
 * and the same invoice with another recipient. The page keeps the PDF while a
 * person works on it; nothing is stored before it is attached to the reply,
 * and nothing is changed in EMMA.
 */

type Upload = { originalname?: string; size?: number; buffer?: Buffer } | undefined;
type Actor = Parameters<PuzzelActionsService['uploadAttachment']>[1];

/** platform: by the holder's name; what counts is the address on the PDF (read). */
export type EditorInvoice = EmmaInvoice & { fileName: string; platform: string | null };
export type EditorReservation = { reservationId: string; label: string; invoices: EditorInvoice[]; error: string | null };

export type EditorProposal = {
  requestIndex: number;
  label: string;
  /** The first of reservationIds. */
  reservationId: string | null;
  /** The confirmed reservations of this request: the wishes count for the invoices of all of them. */
  reservationIds: string[];
  lines: string[];
  changed: boolean;
  doubts: string[];
  /** Notes of the analysis to the wishes, e.g. "nur für die erste Nacht". */
  notes: string[];
  /** Wishes that have to be done in EMMA. */
  inEmma: string[];
};

const PDF = 'application/pdf';

@Injectable()
export class PuzzelInvoiceEditorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hotels: PuzzelTicketHotelService,
    private readonly actions: PuzzelActionsService,
    private readonly drafts: PuzzelDraftService,
  ) {}

  private async details(ticketId: string) {
    const ticket = await this.prisma.puzzelTicket.findUnique({ where: { id: ticketId }, select: { analysis: { select: { details: true } } } });
    return normalizeAnalysisDetails(ticket?.analysis?.details);
  }

  /** The reservations a person has confirmed for this ticket. */
  private async confirmed(ticketId: string): Promise<FoundReservation[]> {
    const results = (await this.details(ticketId)).reservationSearch?.results ?? [];
    const hits = results.flatMap((r) => confirmedStays(r).map(({ reservationId, label }) => ({ requestIndex: r.requestIndex, reservationId, label })));
    return [...new Map(hits.map((h) => [h.reservationId, h])).values()];
  }

  /** What can be opened: the invoices in EMMA and the PDFs already on the prepared reply. */
  async sources(ticketId: string, mayReadReservations: boolean) {
    const emma = (await this.hotels.ofTicket(ticketId))?.invoices;
    const [connected, confirmed, draftId] = await Promise.all([emma?.isReady().catch(() => false) ?? false, this.confirmed(ticketId), this.drafts.openDraftId(ticketId)]);
    // One that fails says so in its own row; the others are still read.
    const read = await readEach(emma && connected && mayReadReservations ? confirmed : [], async ({ reservationId, label }): Promise<EditorReservation> => {
      try {
        const invoices = await emma!.fetchReservationInvoices(reservationId);
        return { reservationId, label, invoices: invoices.map((i) => ({ ...i, fileName: invoiceFileName(i.invoiceNumber), platform: platformInList(i) })), error: null };
      } catch (e) {
        return { reservationId, label, invoices: [], error: safeErrorText(e, 200) };
      }
    });
    const reservations = read.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    const attached = draftId
      ? await this.prisma.puzzelAttachment.findMany({
          where: { draftId, mimeType: PDF, data: { not: null } },
          orderBy: { createdAt: 'asc' },
          select: { id: true, fileName: true, size: true, source: true, createdAt: true },
        })
      : [];
    return { connected, confirmed: confirmed.length, canAttach: !!draftId, reservations, attached };
  }

  /** One invoice as it is in EMMA. Only invoices of a reservation confirmed for this ticket. */
  async original(ticketId: string, reservationId: string, invoiceNumber: string): Promise<{ fileName: string; pdf: Buffer }> {
    if (!(await this.confirmed(ticketId)).some((r) => r.reservationId === reservationId)) throw new NotFoundException('Diese Reservierung ist für das Ticket nicht bestätigt');
    const emma = (await this.hotels.ofTicket(ticketId))?.invoices;
    if (!emma) throw new BadRequestException(NO_EMMA);
    try {
      const invoice = (await emma.fetchReservationInvoices(reservationId)).find((i) => i.invoiceNumber === invoiceNumber);
      if (!invoice) throw new NotFoundException('Diese Rechnung gibt es zu der Reservierung nicht');
      const [pdf] = await emma.fetchInvoicePdfs([invoice.invoiceNumber]);
      return { fileName: invoiceFileName(invoice.invoiceNumber), pdf };
    } catch (e) {
      if (e instanceof NotFoundException) throw e;
      throw new BadRequestException(safeErrorText(e, 200));
    }
  }

  async attachment(id: string): Promise<{ fileName: string; mimeType: string; data: Buffer }> {
    const row = await this.prisma.puzzelAttachment.findUnique({ where: { id }, select: { fileName: true, mimeType: true, data: true } });
    if (!row?.data) throw new NotFoundException('Die Datei ist nicht mehr gespeichert');
    return { fileName: row.fileName, mimeType: row.mimeType, data: Buffer.from(row.data) };
  }

  /**
   * What is on the invoice, and the recipient each request of the mail asks
   * for. platform: the invoice is made out to it, so it sends the guest one
   * itself and the hotel does not (e.g. "Expedia").
   */
  async read(ticketId: string, file: Upload, known: Known): Promise<InvoiceView & { proposals: EditorProposal[]; platform: string | null }> {
    const view = await checked(() => readInvoice(pdfOf(file), known));
    const { requests, reservationSearch } = await this.details(ticketId);
    const proposals = requests.flatMap((r, requestIndex): EditorProposal[] => {
      const emma = inEmma(r);
      if (!inPdf(r).length && !emma.length) return [];
      const reservationIds = confirmedStays(reservationSearch?.results.find((x) => x.requestIndex === requestIndex)).map((s) => s.reservationId);
      const { hints, ...proposal } = proposeRecipient(view.recipient?.lines ?? [], r, view.recipient?.emma);
      return [
        {
          requestIndex,
          label: r.label,
          reservationId: reservationIds[0] ?? null,
          reservationIds,
          ...proposal,
          notes: [...r.changes.flatMap((c) => (c.note ? [c.note] : [])), ...hints],
          inEmma: emma,
        },
      ];
    });
    return { ...view, proposals, platform: platformOnInvoice(view, known.holder) };
  }

  change(file: Upload, change: { lineIds: unknown; lines: unknown }, known: Known): Promise<Buffer> {
    const lineIds = change.lineIds;
    if (!Array.isArray(lineIds) || lineIds.length > 20 || lineIds.some((l) => typeof l !== 'string')) throw new BadRequestException('Bitte die Zeilen des Empfängers auswählen.');
    return checked(() => changeRecipient(pdfOf(file), { lineIds: lineIds as string[], lines: change.lines as string[] }, known));
  }

  /**
   * Put the invoice on the prepared reply, in place of the file with the same
   * name. An invoice from EMMA counts like a fetched one: it goes again when
   * its reservation turns out to be the wrong one.
   */
  async attach(ticketId: string, user: Actor, file: Upload, reservationId: string | null) {
    const pdf = pdfOf(file);
    const stay = reservationId ? (await this.confirmed(ticketId)).find((r) => r.reservationId === reservationId) : undefined;
    if (reservationId && !stay) throw new BadRequestException('Die Reservierung dieser Rechnung ist nicht mehr bestätigt. Bitte die Seite neu laden.');
    const saved = await this.actions.uploadAttachment(ticketId, user, file, true);
    const draftId = await this.drafts.openDraftId(ticketId);
    if (draftId) {
      const replaced = { draftId, fileName: saved.fileName, id: { not: saved.id } };
      const { recipient } = await onInvoice(pdf, {});
      await this.prisma.$transaction(async (tx) => {
        let missing: string[] = [];
        const fetched = !!stay || (await tx.puzzelAttachment.count({ where: { ...replaced, source: PuzzelAttachmentSource.INVOICE } })) > 0;
        if (fetched) await tx.puzzelAttachment.update({ where: { id: saved.id }, data: { source: PuzzelAttachmentSource.INVOICE } });
        await tx.puzzelAttachment.deleteMany({ where: replaced });
        if (fetched) {
          const draft = await tx.puzzelReplyDraft.findUniqueOrThrow({ where: { id: draftId }, select: { reservations: true } });
          const known = withEdited(Array.isArray(draft.reservations) ? (draft.reservations as FoundReservation[]) : [], saved.fileName, recipient, stay?.reservationId);
          const added = stay && !known.some((r) => r.reservationId === stay.reservationId) ? [stay] : [];
          missing = known.filter((r) => r.open).map((r) => r.reservationId);
          if (known.length || added.length) await tx.puzzelReplyDraft.update({ where: { id: draftId }, data: { reservations: [...known, ...added] } });
        }
        await tx.puzzelReplyDraft.updateMany({
          where: { id: draftId, status: PuzzelDraftStatus.OPEN, invoiceStep: { in: [PuzzelInvoiceStep.TODO, PuzzelInvoiceStep.FAILED, PuzzelInvoiceStep.DONE] } },
          data: { invoiceStep: PuzzelInvoiceStep.DONE, invoiceNote: notAttachedNote(missing) },
        });
      });
    }
    return saved;
  }
}

function pdfOf(file: Upload): Buffer {
  if (!file?.buffer?.length) throw new BadRequestException('Keine Datei erhalten');
  if (file.buffer.subarray(0, 1024).indexOf('%PDF-') < 0) throw new BadRequestException('Die Datei ist kein PDF');
  return file.buffer;
}

/** An invoice that cannot be read or changed is a 400 with its German reason. */
async function checked<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof InvoicePdfError) throw new BadRequestException(e.message);
    throw e;
  }
}
