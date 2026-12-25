import { requestsNeedingInvoice, type GuestRequest, type SearchHit, type StoredSearchResult } from './puzzel-guest-request';
import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS_PER_REPLY, detectAttachmentType, safeFileName, type checkUpload } from './puzzel-attachments';
import { isConfirmed } from './puzzel-reservation-decision';
import { safeErrorText } from './puzzel-sync-logic';

/**
 * The invoice step of a prepared reply. It starts when a person has confirmed
 * the ticket's reservation (one click on the ticket page): the invoices of
 * that reservation are fetched from the hotel system as PDF and attached to
 * the draft, so the person only has to check and send.
 *
 * The hotel system (EMMA) is asked through a PuzzelInvoiceBridge. Until it is
 * connected, NotConnectedInvoiceBridge is used and staff attach the PDF by
 * hand. A bridge only reads: it never changes an invoice, and never sends
 * anything to the guest.
 */

export const PUZZEL_INVOICE_BRIDGE = Symbol('PUZZEL_INVOICE_BRIDGE');

export type InvoicePdf = {
  fileName: string;
  pdf: Buffer;
};

export interface PuzzelInvoiceBridge {
  /** Shown to staff, e.g. "EMMA". */
  readonly name: string;
  isConnected(): Promise<boolean>;
  /**
   * The invoices of this reservation as PDF, as they are in the hotel system
   * now. A stay can have several (guest and company). Only reads. Throws with
   * a German reason when there is none yet.
   */
  invoicesOf(reservation: Pick<SearchHit, 'reservationId' | 'label'>, request: GuestRequest): Promise<InvoicePdf[]>;
}

/** Used until EMMA is connected: the invoice is attached by hand. */
export class NotConnectedInvoiceBridge implements PuzzelInvoiceBridge {
  readonly name = 'EMMA';
  async isConnected() {
    return false;
  }
  async invoicesOf(): Promise<InvoicePdf[]> {
    throw new Error('EMMA ist noch nicht angebunden.');
  }
}

export const NOT_CONNECTED_NOTE = 'Die Rechnung kommt noch nicht automatisch (EMMA ist noch nicht angebunden). Bitte das PDF von Hand anhängen.';
export const CONFIRM_NOTE = 'Bitte zuerst die Reservierung bestätigen, dann wird die Rechnung aus EMMA geholt.';
export const CHANGES_NOTE = 'Der Gast möchte Änderungen an der Rechnung. Bitte zuerst in EMMA ändern und danach die Rechnung holen.';

/** Same shape as a checked upload, so it is stored the same way. */
export type InvoiceFile = ReturnType<typeof checkUpload>;

export type FoundReservation = { requestIndex: number; reservationId: string; label: string; note?: string };

export type InvoiceStepOutcome =
  | { step: 'NOT_NEEDED' }
  | { step: 'TODO'; note: string }
  | { step: 'DONE'; files: InvoiceFile[]; reservations: FoundReservation[]; note: string | null }
  | { step: 'FAILED'; note: string; reservations: FoundReservation[] };

/** Check a PDF from the bridge like an upload: really a PDF, not too big, a safe name. */
export function invoiceFileFrom(prepared: InvoicePdf): InvoiceFile {
  const buf = prepared.pdf;
  if (!buf?.length) throw new Error('Die Rechnung ist leer.');
  if (buf.length > MAX_ATTACHMENT_BYTES) throw new Error('Die Rechnung ist größer als 10 MB.');
  if (detectAttachmentType(buf)?.mime !== 'application/pdf') throw new Error('Die Rechnung ist kein PDF.');
  return { fileName: safeFileName(prepared.fileName, '.pdf'), mimeType: 'application/pdf', size: buf.length, data: new Uint8Array(buf) };
}

/** The requests an invoice is needed for: those that ask for one, else the first (the reply announces one). */
export function invoiceTargets(requests: GuestRequest[]): number[] {
  const needed = requestsNeedingInvoice(requests).map((r) => requests.indexOf(r));
  return needed.length ? needed : requests.length ? [0] : [];
}

/** The guest wants something else on the invoice than what is in the hotel system. */
const wantsChanges = (r: GuestRequest): boolean => r.changes.length > 0 || r.action === 'correct_and_reissue' || r.action === 'new_or_additional_invoice';

/**
 * Fetch the invoices for the requests of one ticket. Only for reservations a
 * person has confirmed, so nobody gets an invoice because of a guess. Either
 * all of them come or none is attached.
 */
export async function runInvoiceStep(
  bridge: PuzzelInvoiceBridge,
  requests: GuestRequest[],
  results: StoredSearchResult[],
  /** A person says the invoice in the hotel system is as the guest wants it. */
  opts: { changesDone?: boolean } = {},
): Promise<InvoiceStepOutcome> {
  const targets = invoiceTargets(requests);
  if (!targets.length) return { step: 'TODO', note: 'Die Anfrage nennt keine Rechnung. Bitte das PDF von Hand anhängen.' };
  if (!(await bridge.isConnected())) return { step: 'TODO', note: NOT_CONNECTED_NOTE };
  const resultOf = (i: number) => results.find((r) => r.requestIndex === i);
  if (!targets.every((i) => isConfirmed(resultOf(i)))) return { step: 'TODO', note: CONFIRM_NOTE };
  if (!opts.changesDone && targets.some((i) => wantsChanges(requests[i]))) return { step: 'TODO', note: CHANGES_NOTE };

  const files: InvoiceFile[] = [];
  const found: FoundReservation[] = [];
  for (const index of targets) {
    const { reservationId, label } = resultOf(index)!.match!;
    // Two requests about the same stay: its invoices once.
    if (found.some((f) => f.reservationId === reservationId)) continue;
    found.push({ requestIndex: index, reservationId, label });
    const nr = targets.length > 1 ? `Anfrage ${index + 1}: ` : '';
    try {
      const pdfs = await bridge.invoicesOf({ reservationId, label }, requests[index]);
      if (!pdfs.length) throw new Error(`Zu dieser Reservierung gibt es in ${bridge.name} keine Rechnung.`);
      files.push(...pdfs.map(invoiceFileFrom));
    } catch (e) {
      return { step: 'FAILED', note: `${nr}Rechnung konnte nicht geholt werden: ${safeErrorText(e, 200)}`, reservations: found };
    }
  }
  if (files.length > MAX_ATTACHMENTS_PER_REPLY) {
    return { step: 'FAILED', note: `Es sind ${files.length} Rechnungen, eine Antwort kann höchstens ${MAX_ATTACHMENTS_PER_REPLY} Dateien haben. Bitte von Hand anhängen.`, reservations: found };
  }
  return { step: 'DONE', files, reservations: found, note: null };
}
