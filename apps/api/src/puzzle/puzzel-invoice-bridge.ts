import { MAX_REQUESTS, requestsNeedingInvoice, type GuestRequest, type SearchHit, type StoredSearchResult } from './puzzel-guest-request';
import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS_PER_REPLY, detectAttachmentType, safeFileName, type checkUpload } from './puzzel-attachments';
import { applyWishes, leftWishes, onInvoice, type OnInvoice } from './puzzel-invoice-changes';
import { leftOutNote } from './puzzel-platform-invoices';
import { confirmedStays, isConfirmed } from './puzzel-reservation-decision';
import { readEach, safeErrorText } from './puzzel-sync-logic';

/**
 * The invoice step of a prepared reply. It starts when a person has confirmed
 * the ticket's reservation (one click on the ticket page): the invoices of
 * that reservation are fetched from the hotel system as PDF, the recipient the
 * guest asks for is written into them (puzzel-invoice-changes), and they are
 * attached to the draft: the reply is complete, and whoever sends it can look
 * at the PDFs there but does not have to do anything first.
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
/** What the guest wants and the PDF cannot show. The invoice is attached anyway. */
export const leftWishesNote = (wishes: string[]) => `Nicht geändert, das geht nur in EMMA: ${wishes.join(', ')}.`;
/** The new recipient could not be written into the PDF, and the reply says it was. */
export const EDITOR_NOTE = 'Der Empfänger konnte nicht von selbst geändert werden';
/** Does this note ask a person to look at the guest's wishes? Only who has seen it can say "fetch the invoice as it is". */
export const asksAboutWishes = (note: string | null | undefined): boolean => !!note && note.includes(EDITOR_NOTE);
/** Until 2026-12-26 the invoice waited for a person because of such a wish. Drafts from then are treated like new ones. */
export const waitedForWishes = (note: string | null | undefined): boolean => !!note && /^Bitte zuerst in EMMA ändern|Bitte im Rechnungs-Editor prüfen: /.test(note);

/** The mail names more reservations than the system takes: the invoices of the others are missing. */
export const leftOutRequestsNote = (more: number): string | null =>
  more > 0 ? `Die E-Mail nennt mehr als ${MAX_REQUESTS} Reservierungen: ${more} ${more === 1 ? 'fehlt hier und muss' : 'fehlen hier und müssen'} von Hand erledigt werden.` : null;

/** Same shape as a checked upload, so it is stored the same way. */
export type InvoiceFile = ReturnType<typeof checkUpload>;

export type AttachedInvoice = { fileName: string } & OnInvoice;

/** What stands on the attached invoices, by file name (draft.reservations). */
export function invoicesOn(reservations: unknown): AttachedInvoice[] {
  return Array.isArray(reservations) ? (reservations as Partial<FoundReservation>[]).flatMap((r) => r?.invoices ?? []) : [];
}

/** The same reservations after a person attached an edited invoice, of this stay if it came from EMMA. Forgets what it cannot tell. */
export function withEdited(reservations: FoundReservation[], fileName: string, recipient: string[], reservationId?: string): FoundReservation[] {
  return reservations.map((r) => {
    if (r.reservationId !== reservationId && !r.invoices?.some((i) => i.fileName === fileName)) return r;
    const { open: _, ...attached } = r;
    return {
      ...attached,
      invoices: (r.invoices ?? []).flatMap((i) => {
        if (i.fileName !== fileName) return [i];
        const original = i.before ?? i.recipient;
        if (!original.length || !recipient.length) return [];
        return [{ fileName, recipient, before: original.join('\n') === recipient.join('\n') ? null : original, hint: null }];
      }),
    };
  });
}

/** Stays whose invoice a person still has to attach. */
export const notAttachedNote = (reservationIds: string[]): string | null =>
  reservationIds.length ? `Noch nicht angehängt: die Rechnung zu Reservierung ${reservationIds.join(', ')}. Bitte im Rechnungs-Editor anhängen.` : null;

/** Stays that belong to one more request, after a person has changed the attached files. */
export const sharedNote = (reservationIds: string[]): string | null =>
  reservationIds.length ? `Die Rechnung zu Reservierung ${reservationIds.join(', ')} gilt jetzt für eine weitere Anfrage. Bitte prüfen, ob der Empfänger stimmt.` : null;

/** What the step read, next to what a person attached from the editor meanwhile: their file counts, so what stands on the one in EMMA is not said about it. */
export function besideByHand(read: FoundReservation[], meanwhile: FoundReservation[], byHand: string[]): FoundReservation[] {
  const stays = read.map(({ open, ...r }) => ({
    ...r,
    invoices: (r.invoices ?? []).filter((i) => !byHand.includes(i.fileName)),
    ...(open && !meanwhile.some((m) => m.reservationId === r.reservationId) ? { open } : {}),
  }));
  return [...stays, ...meanwhile.filter((m) => !read.some((r) => r.reservationId === m.reservationId))];
}

/** requests: all that have this stay, their wishes are on its invoices. open: a person still has to attach its invoices; what was read of them is known. */
export type FoundReservation = { requestIndex: number; reservationId: string; label: string; requests?: number[]; note?: string; invoices?: AttachedInvoice[]; open?: true };

export type InvoiceStepOutcome =
  | { step: 'NOT_NEEDED' }
  | { step: 'TODO'; note: string; reservations?: FoundReservation[] }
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
export function staysToInvoice(results: StoredSearchResult[], targets: number[]): (StayToInvoice & { requestIndex: number; requests: number[] })[] {
  const stays = targets.flatMap((requestIndex) => {
    const result = results.find((r) => r.requestIndex === requestIndex);
    return confirmedStays(result).map(({ reservationId, label }) => ({ requestIndex, reservationId, label }));
  });
  return stays
    .filter((s, i) => stays.findIndex((x) => x.reservationId === s.reservationId) === i)
    .map((s) => ({ ...s, requests: stays.filter((x) => x.reservationId === s.reservationId).map((x) => x.requestIndex) }));
}

/** What is wanted on the invoices of this stay. A mail that names both of them can give two requests: their wishes count for both. */
export const wishesFor = (requests: GuestRequest[], stay: { requests: number[] }): Pick<GuestRequest, 'changes'> => ({ changes: stay.requests.flatMap((i) => requests[i].changes) });

/** The invoices of these stays, in this order. After one that cannot be read, no more are asked for. */
export const readInvoicesOf = (bridge: PuzzelInvoiceBridge, stays: StayToInvoice[]): Promise<PromiseSettledResult<StayInvoices>[]> =>
  readEach(stays, ({ reservationId, label }) => bridge.invoicesOf({ reservationId, label }));

/**
 * Fetch the invoices for the requests of one ticket. Only for reservations a
 * person has confirmed, so nobody gets an invoice because of a guess. When one
 * cannot be read, none is attached; a stay that has no invoice yet does not
 * hold the others back, the reply says so. What the guest wants goes onto every
 * invoice of the stay that the hotel sends (the user's rule); a wish that only
 * EMMA can fulfil does not hold them back, the note names it. Only when the
 * new recipient cannot be written into the PDF a person has to look: the reply
 * would promise something else than what is attached. What a platform like
 * Expedia invoices itself is left out.
 */
export async function runInvoiceStep(
  bridge: PuzzelInvoiceBridge,
  requests: GuestRequest[],
  results: StoredSearchResult[],
  /** A person has seen that the recipient cannot be changed and wants the invoice as it is. */
  opts: { asItIs?: boolean } = {},
): Promise<InvoiceStepOutcome> {
  const targets = invoiceTargets(requests);
  if (!targets.length) return { step: 'TODO', note: 'Die Anfrage nennt keine Rechnung. Bitte das PDF von Hand anhängen.' };
  if (!(await bridge.isConnected())) return { step: 'TODO', note: NOT_CONNECTED_NOTE };
  const resultOf = (i: number) => results.find((r) => r.requestIndex === i);
  if (!targets.every((i) => isConfirmed(resultOf(i)))) return { step: 'TODO', note: CONFIRM_NOTE };

  const files: InvoiceFile[] = [];
  const found: FoundReservation[] = [];
  /** What could not be done, and on which invoices. */
  const notes = new Map<string, string[]>();
  /** What is left out, and of which stays. */
  const leftOut = new Map<string, string[]>();
  /** Stays without an invoice. */
  const without = new Map<string, string[]>();
  const remember = (to: Map<string, string[]>, note: string, which: string) => to.set(note, [...(to.get(note) ?? []), ...(which ? [which] : [])]);
  const texts = (of: Map<string, string[]>) => [...of].map(([note, which]) => (which.length ? `${which.join(', ')}: ${note}` : note));
  const stays = staysToInvoice(results, targets);
  const read = await readInvoicesOf(bridge, stays);
  /** For the person who attaches them by hand: the page can then say what was on them before, and what is still missing. */
  const asInEmma = (): Promise<FoundReservation[]> =>
    Promise.all(
      stays.map(async (stay, n) => {
        // After a failure the others were not asked for.
        const answer: PromiseSettledResult<StayInvoices> | undefined = read[n];
        const pdfs = answer?.status === 'fulfilled' ? answer.value.invoices : null;
        const invoices = await Promise.all((pdfs ?? []).map(async (i) => ({ fileName: safeFileName(i.fileName, '.pdf'), ...(await onInvoice(i.pdf, i)) })));
        return { ...stay, invoices, ...(pdfs && !pdfs.length ? {} : { open: true as const }) };
      }),
    );
  for (const [n, stay] of stays.entries()) {
    const { requestIndex: index, reservationId } = stay;
    const attached: AttachedInvoice[] = [];
    found.push({ ...stay, invoices: attached });
    const several = confirmedStays(resultOf(index)).length > 1;
    const nr = several ? `Reservierung ${reservationId}` : targets.length > 1 ? `Anfrage ${index + 1}` : '';
    try {
      const answer = read[n];
      if (answer.status === 'rejected') throw answer.reason;
      const { invoices: pdfs, platform } = answer.value;
      if (platform) remember(leftOut, leftOutNote(platform), nr);
      else if (!pdfs.length) remember(without, `In ${bridge.name} gibt es noch keine Rechnung.`, nr);
      const wanted = wishesFor(requests, stay);
      for (const invoice of pdfs) {
        invoiceFileFrom(invoice);
        const known = { holder: invoice.holder, invoiceNumber: invoice.invoiceNumber };
        const done = await applyWishes(invoice.pdf, wanted, known);
        const which = targets.length > 1 || stays.length > 1 || pdfs.length > 1 ? (invoice.invoiceNumber ?? '') : '';
        if (!done.ok) {
          if (!opts.asItIs) return { step: 'TODO', note: `${which && `${which}: `}${EDITOR_NOTE}: ${done.why}. Bitte im Rechnungs-Editor eintragen.`, reservations: await asInEmma() };
          remember(notes, `Der Empfänger wurde nicht geändert (${done.why}).`, which);
        }
        const file = invoiceFileFrom(done.ok ? { ...invoice, pdf: done.pdf } : invoice);
        files.push(file);
        attached.push({ fileName: file.fileName, ...(done.ok ? done.on : await onInvoice(invoice.pdf, known)) });
      }
    } catch (e) {
      return { step: 'FAILED', note: `${nr && `${nr}: `}Rechnung konnte nicht geholt werden: ${safeErrorText(e, 200)}`, reservations: await asInEmma() };
    }
  }
  if (files.length > MAX_ATTACHMENTS_PER_REPLY) {
    return { step: 'FAILED', note: `Es sind ${files.length} Rechnungen, eine Antwort kann höchstens ${MAX_ATTACHMENTS_PER_REPLY} Dateien haben. Bitte von Hand anhängen.`, reservations: await asInEmma() };
  }
  // Nothing to attach, and the text still says so: the person has to change it (or have it written again).
  if (!files.length) return { step: 'TODO', note: `${[...texts(without), ...texts(leftOut)].join(' ')} Bitte prüfen, ob der Text dazu passt.` };
  const wishes = [...new Set(targets.flatMap((i) => leftWishes(requests[i])))];
  const all = [...texts(notes), ...(wishes.length ? [leftWishesNote(wishes)] : []), ...texts(without), ...texts(leftOut)];
  return { step: 'DONE', files, reservations: found, note: all.length ? all.join(' ') : null };
}
