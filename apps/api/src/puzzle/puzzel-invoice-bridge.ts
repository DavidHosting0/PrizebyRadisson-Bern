import { MAX_REQUESTS, requestsNeedingInvoice, type GuestRequest, type SearchHit, type StoredSearchResult } from './puzzel-guest-request';
import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS_PER_REPLY, detectAttachmentType, safeFileName, type checkUpload } from './puzzel-attachments';
import { applyWishes, inEmma } from './puzzel-invoice-changes';
import { leftOutNote } from './puzzel-platform-invoices';
import { confirmedStays, isConfirmed } from './puzzel-reservation-decision';
import { readEach, safeErrorText } from './puzzel-sync-logic';

/**
 * The invoice step of a prepared reply. It starts when a person has confirmed
 * the ticket's reservation (one click on the ticket page): the invoices of
 * that reservation are fetched from the hotel system as PDF, the recipient the
 * guest asks for is written into them (puzzel-invoice-changes), and they are
 * attached to the draft, so the person only has to check and send.
 *
 * The hotel system (EMMA) is asked through a PuzzelInvoiceBridge. A bridge
 * only reads: it never changes an invoice in the hotel system, and never sends
 * anything to the guest. Which hotel's EMMA it is depends on the ticket
 * (puzzel-ticket-hotel.service). While EMMA is switched off, staff attach the
 * PDF by hand.
 */

export type InvoicePdf = {
  fileName: string;
  pdf: Buffer;
  /** Who it is made out to and its number, as the hotel system has them; needed to change the PDF. */
  holder?: string | null;
  invoiceNumber?: string | null;
};

/** A confirmed reservation. */
export type StayToInvoice = Pick<SearchHit, 'reservationId' | 'label'>;

export type StayInvoices = {
  /** What the guest gets from the hotel. */
  invoices: InvoicePdf[];
  /** Left out: this platform sends the guest the invoice for what was paid to it in advance (e.g. "Expedia"). */
  platform: string | null;
};

export interface PuzzelInvoiceBridge {
  /** Shown to staff, e.g. "EMMA". */
  readonly name: string;
  isConnected(): Promise<boolean>;
  /**
   * The invoices of this reservation that the guest gets from the hotel, as
   * PDF, as they are in the hotel system now. A stay can have two, for
   * different items (paid in advance through a platform, and paid on arrival).
   * Only reads. Throws with a German reason when a person has to decide.
   */
  invoicesOf(stay: StayToInvoice): Promise<StayInvoices>;
}

/** For a hotel without an EMMA sign-in: the invoice is attached by hand. */
export class NotConnectedInvoiceBridge implements PuzzelInvoiceBridge {
  readonly name = 'EMMA';
  async isConnected() {
    return false;
  }
  async invoicesOf(): Promise<StayInvoices> {
    throw new Error('EMMA ist noch nicht angebunden.');
  }
}

/**
 * The same bridge for one click: several steps look at the invoices of a stay,
 * they are fetched once. A fetch that failed is tried again.
 */
export function readOnce(bridge: PuzzelInvoiceBridge): PuzzelInvoiceBridge {
  const read = new Map<string, Promise<StayInvoices>>();
  return {
    name: bridge.name,
    isConnected: () => bridge.isConnected(),
    invoicesOf: (stay) => {
      const known = read.get(stay.reservationId);
      if (known) return known;
      const fetched = bridge.invoicesOf(stay).catch((e) => {
        read.delete(stay.reservationId);
        throw e;
      });
      read.set(stay.reservationId, fetched);
      return fetched;
    },
  };
}

export const NOT_CONNECTED_NOTE = 'Die Rechnung kommt nicht automatisch (EMMA ist nicht verbunden). Bitte das PDF von Hand anhängen.';
export const CONFIRM_NOTE = 'Bitte zuerst die Reservierung bestätigen, dann wird die Rechnung aus EMMA geholt.';
const CHANGES_FIRST = 'Bitte zuerst in EMMA ändern';
export const changesNote = (what: string[]) => `${CHANGES_FIRST} (${what.join(', ')}) und danach die Rechnung holen.`;
export const EDITOR_NOTE = 'Bitte im Rechnungs-Editor prüfen';
/** Does this note ask a person to look at the guest's wishes? Only who has seen it can say "fetch the invoice as it is". */
export const asksAboutWishes = (note: string | null | undefined): boolean => !!note && (note.includes(CHANGES_FIRST) || note.includes(EDITOR_NOTE));
export const NOT_IN_EMMA_NOTE = 'In EMMA bleibt der bisherige Empfänger stehen.';

/** The mail names more reservations than the system takes: the invoices of the others are missing. */
export const leftOutRequestsNote = (more: number): string | null =>
  more > 0 ? `Die E-Mail nennt mehr als ${MAX_REQUESTS} Reservierungen: ${more} ${more === 1 ? 'fehlt hier und muss' : 'fehlen hier und müssen'} von Hand erledigt werden.` : null;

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

/** The confirmed stays of these requests, each once: two requests can be about the same one, and one request about several. */
export function staysToInvoice(results: StoredSearchResult[], targets: number[]): (StayToInvoice & { requestIndex: number })[] {
  const stays = targets.flatMap((requestIndex) => {
    const result = results.find((r) => r.requestIndex === requestIndex);
    return confirmedStays(result).map(({ reservationId, label }) => ({ requestIndex, reservationId, label }));
  });
  return stays.filter((s, i) => stays.findIndex((x) => x.reservationId === s.reservationId) === i);
}

/** The invoices of these stays, in this order. After one that cannot be read, no more are asked for. */
export const readInvoicesOf = (bridge: PuzzelInvoiceBridge, stays: StayToInvoice[]): Promise<PromiseSettledResult<StayInvoices>[]> =>
  readEach(stays, ({ reservationId, label }) => bridge.invoicesOf({ reservationId, label }));

/**
 * Fetch the invoices for the requests of one ticket. Only for reservations a
 * person has confirmed, so nobody gets an invoice because of a guess. Either
 * all of them come or none is attached; the same when a wish of the guest is
 * not clear enough to write it into the PDF without a person. What the
 * guest wants goes onto every invoice of the stay that the hotel sends (the
 * user's rule). What a platform like Expedia invoices itself is left out.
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
  /** What is left out, and of which stays. */
  const leftOut = new Map<string, string[]>();
  const remember = (to: Map<string, string[]>, note: string, which: string) => to.set(note, [...(to.get(note) ?? []), ...(which ? [which] : [])]);
  const texts = (of: Map<string, string[]>) => [...of].map(([note, which]) => (which.length ? `${which.join(', ')}: ${note}` : note));
  let edited = false;
  const stays = staysToInvoice(results, targets);
  const read = await readInvoicesOf(bridge, stays);
  for (const [n, { requestIndex: index, reservationId, label }] of stays.entries()) {
    found.push({ requestIndex: index, reservationId, label });
    const several = confirmedStays(resultOf(index)).length > 1;
    const nr = several ? `Reservierung ${reservationId}` : targets.length > 1 ? `Anfrage ${index + 1}` : '';
    try {
      const answer = read[n];
      if (answer.status === 'rejected') throw answer.reason;
      const { invoices: pdfs, platform } = answer.value;
      if (platform) remember(leftOut, leftOutNote(platform), nr);
      else if (!pdfs.length) throw new Error(`Zu dieser Reservierung gibt es in ${bridge.name} keine Rechnung.`);
      const sameStay = targets.filter((i) => confirmedStays(resultOf(i)).some((s) => s.reservationId === reservationId));
      // A mail that names both invoices of a stay can give two requests: their wishes count for both invoices.
      const wishes = { changes: sameStay.flatMap((i) => requests[i].changes) };
      for (const invoice of pdfs) {
        invoiceFileFrom(invoice);
        const done = await applyWishes(invoice.pdf, wishes, { holder: invoice.holder, invoiceNumber: invoice.invoiceNumber });
        const which = targets.length > 1 || stays.length > 1 || pdfs.length > 1 ? (invoice.invoiceNumber ?? '') : '';
        if (!done.ok) {
          if (!opts.changesDone) return { step: 'TODO', note: `${which && `${which}: `}${EDITOR_NOTE}: ${done.why}.` };
          remember(notes, `Der Empfänger wurde nicht geändert (${done.why}).`, which);
        } else if (done.note) {
          edited = true;
          remember(notes, done.note, which);
        }
        files.push(invoiceFileFrom(done.ok ? { ...invoice, pdf: done.pdf } : invoice));
      }
    } catch (e) {
      return { step: 'FAILED', note: `${nr && `${nr}: `}Rechnung konnte nicht geholt werden: ${safeErrorText(e, 200)}`, reservations: found };
    }
  }
  if (files.length > MAX_ATTACHMENTS_PER_REPLY) {
    return { step: 'FAILED', note: `Es sind ${files.length} Rechnungen, eine Antwort kann höchstens ${MAX_ATTACHMENTS_PER_REPLY} Dateien haben. Bitte von Hand anhängen.`, reservations: found };
  }
  // Nothing to attach, and the text still says so: the person has to change it (or have it written again).
  if (!files.length) return { step: 'TODO', note: `${texts(leftOut).join(' ')} Bitte prüfen, ob der Text dazu passt.` };
  const all = [...texts(notes), ...(edited ? [NOT_IN_EMMA_NOTE] : []), ...texts(leftOut)];
  return { step: 'DONE', files, reservations: found, note: all.length ? all.join(' ') : null };
}
