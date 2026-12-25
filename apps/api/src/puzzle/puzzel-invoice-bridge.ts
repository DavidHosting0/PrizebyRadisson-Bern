import { requestsNeedingInvoice, type GuestRequest, type SearchHit, type StoredSearchResult } from './puzzel-guest-request';
import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS_PER_REPLY, detectAttachmentType, safeFileName, type checkUpload } from './puzzel-attachments';
import { applyWishes, inEmma, inPdf } from './puzzel-invoice-changes';
import { isConfirmed } from './puzzel-reservation-decision';
import { safeErrorText } from './puzzel-sync-logic';

/**
 * The invoice step of a prepared reply. It starts when a person has confirmed
 * the ticket's reservation (one click on the ticket page): the invoices of
 * that reservation are fetched from the hotel system as PDF, the recipient the
 * guest asks for is written into them (puzzel-invoice-changes), and they are
 * attached to the draft, so the person only has to check and send.
 *
 * The hotel system (EMMA) is asked through a PuzzelInvoiceBridge. A bridge
 * only reads: it never changes an invoice in the hotel system, and never sends
 * anything to the guest. While EMMA is switched off, staff attach the PDF by
 * hand.
 */

export const PUZZEL_INVOICE_BRIDGE = Symbol('PUZZEL_INVOICE_BRIDGE');

export type InvoicePdf = {
  fileName: string;
  pdf: Buffer;
  /** Who it is made out to and its number, as the hotel system has them; needed to change the PDF. */
  holder?: string | null;
  invoiceNumber?: string | null;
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

/** Without a hotel system: the invoice is attached by hand. */
export class NotConnectedInvoiceBridge implements PuzzelInvoiceBridge {
  readonly name = 'EMMA';
  async isConnected() {
    return false;
  }
  async invoicesOf(): Promise<InvoicePdf[]> {
    throw new Error('EMMA ist noch nicht angebunden.');
  }
}

export const NOT_CONNECTED_NOTE = 'Die Rechnung kommt nicht automatisch (EMMA ist nicht verbunden). Bitte das PDF von Hand anhängen.';
export const CONFIRM_NOTE = 'Bitte zuerst die Reservierung bestätigen, dann wird die Rechnung aus EMMA geholt.';
export const changesNote = (what: string[]) => `Bitte zuerst in EMMA ändern (${what.join(', ')}) und danach die Rechnung holen.`;
export const EDITOR_NOTE = 'Bitte im Rechnungs-Editor prüfen';
export const NOT_IN_EMMA_NOTE = 'In EMMA bleibt der bisherige Empfänger stehen.';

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

/**
 * Fetch the invoices for the requests of one ticket. Only for reservations a
 * person has confirmed, so nobody gets an invoice because of a guess. Either
 * all of them come or none is attached; the same when a wish of the guest is
 * not clear enough to write it into the PDF without a person.
 */
export async function runInvoiceStep(
  bridge: PuzzelInvoiceBridge,
  requests: GuestRequest[],
  results: StoredSearchResult[],
  /** A person says the hotel system is up to date: unclear wishes no longer hold the invoice back. */
  opts: { changesDone?: boolean } = {},
): Promise<InvoiceStepOutcome> {
  const targets = invoiceTargets(requests);
  if (!targets.length) return { step: 'TODO', note: 'Die Anfrage nennt keine Rechnung. Bitte das PDF von Hand anhängen.' };
  if (!(await bridge.isConnected())) return { step: 'TODO', note: NOT_CONNECTED_NOTE };
  const resultOf = (i: number) => results.find((r) => r.requestIndex === i);
  if (!targets.every((i) => isConfirmed(resultOf(i)))) return { step: 'TODO', note: CONFIRM_NOTE };
  const first = [...new Set(targets.flatMap((i) => inEmma(requests[i])))];
  if (!opts.changesDone && first.length) return { step: 'TODO', note: changesNote(first) };

  const files: InvoiceFile[] = [];
  const found: FoundReservation[] = [];
  /** What was done, and to which invoices. */
  const notes = new Map<string, string[]>();
  const remember = (note: string, which: string) => notes.set(note, [...(notes.get(note) ?? []), ...(which ? [which] : [])]);
  let edited = false;
  for (const index of targets) {
    const { reservationId, label } = resultOf(index)!.match!;
    // Two requests about the same stay: its invoices once.
    if (found.some((f) => f.reservationId === reservationId)) continue;
    found.push({ requestIndex: index, reservationId, label });
    const nr = targets.length > 1 ? `Anfrage ${index + 1}: ` : '';
    try {
      const pdfs = await bridge.invoicesOf({ reservationId, label }, requests[index]);
      if (!pdfs.length) throw new Error(`Zu dieser Reservierung gibt es in ${bridge.name} keine Rechnung.`);
      const sameStay = targets.filter((i) => resultOf(i)!.match!.reservationId === reservationId);
      const mixed = sameStay.length > 1 && sameStay.some((i) => inPdf(requests[i]).length > 0);
      for (const invoice of pdfs) {
        invoiceFileFrom(invoice);
        const done = mixed
          ? { ok: false as const, why: 'Für diesen Aufenthalt sind mehrere Rechnungen mit Änderungen gewünscht' }
          : await applyWishes(invoice.pdf, requests[index], { holder: invoice.holder, invoiceNumber: invoice.invoiceNumber });
        const which = targets.length > 1 || pdfs.length > 1 ? (invoice.invoiceNumber ?? '') : '';
        if (!done.ok) {
          if (!opts.changesDone) return { step: 'TODO', note: `${which && `${which}: `}${EDITOR_NOTE}: ${done.why}.` };
          remember(`Der Empfänger wurde nicht geändert (${done.why}).`, which);
        } else if (done.note) {
          edited = true;
          remember(done.note, which);
        }
        files.push(invoiceFileFrom(done.ok ? { ...invoice, pdf: done.pdf } : invoice));
      }
    } catch (e) {
      return { step: 'FAILED', note: `${nr}Rechnung konnte nicht geholt werden: ${safeErrorText(e, 200)}`, reservations: found };
    }
  }
  if (files.length > MAX_ATTACHMENTS_PER_REPLY) {
    return { step: 'FAILED', note: `Es sind ${files.length} Rechnungen, eine Antwort kann höchstens ${MAX_ATTACHMENTS_PER_REPLY} Dateien haben. Bitte von Hand anhängen.`, reservations: found };
  }
  const texts = [...notes].map(([note, which]) => (which.length ? `${which.join(', ')}: ${note}` : note));
  return { step: 'DONE', files, reservations: found, note: notes.size ? [...texts, ...(edited ? [NOT_IN_EMMA_NOTE] : [])].join(' ') : null };
}
