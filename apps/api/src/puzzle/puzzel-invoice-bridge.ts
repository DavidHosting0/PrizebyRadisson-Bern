import { requestsNeedingInvoice, type GuestRequest } from './puzzel-guest-request';
import type { ReservationCandidate, ReservationSource } from './puzzel-reservation-match';
import { findReservation, type ReservationSearch } from './puzzel-search-plan';
import { MAX_ATTACHMENT_BYTES, detectAttachmentType, safeFileName, type checkUpload } from './puzzel-attachments';
import { safeErrorText } from './puzzel-sync-logic';

/**
 * The invoice step of a prepared reply: find the reservation, make the
 * invoice the guest asked for (a copy, or one with the requested changes) and
 * hand back the PDF, which is attached to the draft.
 *
 * The hotel system (EMMA) does this later through a PuzzelInvoiceBridge. It
 * only lists reservations by number or by dates; which one the guest means is
 * decided by the search plan in puzzel-search-plan (number, name with
 * arrival or departure, name in the months before the mail, ...). Until it is connected, NotConnectedInvoiceBridge is used and
 * staff attach the PDF by hand. A bridge must never send anything to the
 * guest: the reply and its files are sent only by a person, from the ticket
 * page.
 */

export const PUZZEL_INVOICE_BRIDGE = Symbol('PUZZEL_INVOICE_BRIDGE');

export type ReservationMatch = Pick<ReservationCandidate, 'reservationId' | 'label'>;

export type PreparedInvoice = {
  fileName: string;
  pdf: Buffer;
  /** What was changed, for staff (German), e.g. "Firmenadresse eingetragen". */
  note?: string;
};

export interface PuzzelInvoiceBridge extends ReservationSource {
  /** Shown to staff, e.g. "EMMA". */
  readonly name: string;
  isConnected(): Promise<boolean>;
  /**
   * Apply the requested changes to the invoice of this reservation (none for
   * a copy) and return it as PDF. Must not send it anywhere.
   */
  prepareInvoice(match: ReservationMatch, request: GuestRequest): Promise<PreparedInvoice>;
}

/** Used until EMMA is connected: the invoice is attached by hand. */
export class NotConnectedInvoiceBridge implements PuzzelInvoiceBridge {
  readonly name = 'EMMA';
  async isConnected() {
    return false;
  }
  async findByNumber(): Promise<ReservationCandidate[]> {
    throw new Error('EMMA ist noch nicht angebunden.');
  }
  async findByStay(): Promise<ReservationCandidate[]> {
    throw new Error('EMMA ist noch nicht angebunden.');
  }
  async prepareInvoice(): Promise<PreparedInvoice> {
    throw new Error('EMMA ist noch nicht angebunden.');
  }
}

export const NOT_CONNECTED_NOTE = 'Die Rechnung kommt noch nicht automatisch (EMMA ist noch nicht angebunden). Bitte das PDF von Hand anhängen.';

/** Same shape as a checked upload, so it is stored the same way. */
export type InvoiceFile = ReturnType<typeof checkUpload>;

export type FoundReservation = { requestIndex: number; reservationId: string; label: string; note?: string };

export type InvoiceStepOutcome =
  | { step: 'NOT_NEEDED' }
  | { step: 'TODO'; note: string }
  | { step: 'DONE'; files: InvoiceFile[]; reservations: FoundReservation[]; note: string | null }
  | { step: 'FAILED'; note: string; reservations: FoundReservation[] };

/** Check a PDF from the bridge like an upload: really a PDF, not too big, a safe name. */
export function invoiceFileFrom(prepared: PreparedInvoice): InvoiceFile {
  const buf = prepared.pdf;
  if (!buf?.length) throw new Error('Die Rechnung ist leer.');
  if (buf.length > MAX_ATTACHMENT_BYTES) throw new Error('Die Rechnung ist größer als 10 MB.');
  if (detectAttachmentType(buf)?.mime !== 'application/pdf') throw new Error('Die Rechnung ist kein PDF.');
  return { fileName: safeFileName(prepared.fileName, '.pdf'), mimeType: 'application/pdf', size: buf.length, data: new Uint8Array(buf) };
}

/**
 * Run the invoice step for the requests of one ticket. Each request that
 * needs an invoice must lead to exactly one reservation (by number, or by
 * name with arrival or departure); otherwise a person decides (the step fails
 * with the reason and the candidates, and nothing is attached).
 */
export async function runInvoiceStep(
  bridge: PuzzelInvoiceBridge,
  requests: GuestRequest[],
  /** Day of the guest's first mail (YYYY-MM-DD), so a name alone is searched in the months before it. */
  mailDay: string | null = null,
): Promise<InvoiceStepOutcome> {
  const needed = requestsNeedingInvoice(requests);
  const targets = needed.length ? needed : requests.slice(0, 1);
  if (!targets.length) return { step: 'TODO', note: 'Die Anfrage nennt keine Rechnung. Bitte das PDF von Hand anhängen.' };
  if (!(await bridge.isConnected())) return { step: 'TODO', note: NOT_CONNECTED_NOTE };

  const files: InvoiceFile[] = [];
  const found: FoundReservation[] = [];
  for (const request of targets) {
    const index = requests.indexOf(request);
    const nr = targets.length > 1 ? `Anfrage ${index + 1}: ` : '';
    let search: ReservationSearch;
    try {
      search = await findReservation(bridge, request.reservation, { mailDay, action: request.action });
    } catch (e) {
      return { step: 'FAILED', note: `${nr}Reservierung konnte nicht gesucht werden: ${safeErrorText(e, 200)}`, reservations: found };
    }
    if (search.status === 'not_found') return { step: 'FAILED', note: `${nr}${search.note}`, reservations: found };
    if (search.status === 'choose') {
      const labels = search.candidates.slice(0, 5).map((m) => m.label).join('; ');
      return { step: 'FAILED', note: `${nr}${search.note} In Frage kommen: ${labels}. Bitte von Hand wählen.`, reservations: found };
    }
    const match = search.match;
    const hit = { requestIndex: index, reservationId: match.reservationId, label: match.label };
    try {
      const prepared = await bridge.prepareInvoice({ reservationId: match.reservationId, label: match.label }, request);
      files.push(invoiceFileFrom(prepared));
      const note = [search.note, prepared.note].filter(Boolean).join(' ');
      found.push({ ...hit, ...(note ? { note } : {}) });
    } catch (e) {
      found.push({ ...hit, ...(search.note ? { note: search.note } : {}) });
      return { step: 'FAILED', note: `${nr}Rechnung konnte nicht erstellt werden: ${safeErrorText(e, 200)}`, reservations: found };
    }
  }
  return { step: 'DONE', files, reservations: found, note: null };
}
