import { Injectable } from '@nestjs/common';
import type { EmmaInvoice } from '../emma/emma-invoice-fetch';
import { EmmaService } from '../emma/emma.service';
import { InvoicePdfError, readInvoice } from '../invoice-pdf/invoice-pdf';
import type { InvoicePdf, PuzzelInvoiceBridge, StayInvoices, StayToInvoice } from './puzzel-invoice-bridge';
import { platformNamed, platformOnInvoice } from './puzzel-platform-invoices';

/** The invoices of a reservation from EMMA. Only reads. */

const CANCELLED = /cancel|storn|void|revers|annul/i;
/** Finished invoices. Any other word of EMMA's: a person decides. */
const FINISHED = /^(?:billed|paid|closed)$/i;

export const invoiceFileName = (invoiceNumber: string) => `Rechnung ${invoiceNumber}.pdf`;

/**
 * The finished invoices of a stay, all of them (the user's rule): a stay has
 * one, sometimes two for different items, what was paid in advance through a
 * platform like Expedia and what was paid on arrival, like the city tax. A
 * guest who names one number usually does not know that there is another.
 * Which of them the hotel sends is decided by the address on the PDF.
 * platform: of an invoice that is not finished and that the hotel does not
 * send anyway.
 */
export function chooseInvoices(all: EmmaInvoice[]): { finished: EmmaInvoice[]; platform: string | null } {
  const valid = all.filter((i) => !CANCELLED.test(i.status ?? ''));
  const finished = valid.filter((i) => FINISHED.test(i.status ?? ''));
  const others = valid.filter((i) => !finished.includes(i));
  const open = others.find((i) => !platformNamed(i.holder));
  if (open) throw new Error(`Rechnung ${open.invoiceNumber} hat in EMMA den Status «${open.status ?? 'unbekannt'}». Bitte im Rechnungs-Editor auswählen.`);
  return { finished, platform: platformNamed(others[0]?.holder) };
}

/** The platform an invoice PDF is made out to, or null: the hotel sends it. */
async function platformOf(invoice: InvoicePdf): Promise<string | null> {
  try {
    return platformOnInvoice(await readInvoice(invoice.pdf, invoice), invoice.holder);
  } catch (e) {
    if (e instanceof InvoicePdfError) return platformOnInvoice(null, invoice.holder);
    throw e;
  }
}

@Injectable()
export class EmmaInvoiceBridge implements PuzzelInvoiceBridge {
  readonly name = 'EMMA';

  constructor(private readonly emma: EmmaService) {}

  isConnected(): Promise<boolean> {
    return this.emma.isReady();
  }

  async invoicesOf({ reservationId }: StayToInvoice): Promise<StayInvoices> {
    const chosen = chooseInvoices(await this.emma.fetchReservationInvoices(reservationId));
    const pdfs = chosen.finished.length ? await this.emma.fetchInvoicePdfs(chosen.finished.map((i) => i.invoiceNumber)) : [];
    const invoices: InvoicePdf[] = [];
    let { platform } = chosen;
    for (const [n, i] of chosen.finished.entries()) {
      const invoice = { fileName: invoiceFileName(i.invoiceNumber), pdf: pdfs[n], holder: i.holder, invoiceNumber: i.invoiceNumber };
      const theirs = await platformOf(invoice);
      if (theirs) platform ??= theirs;
      else invoices.push(invoice);
    }
    return { invoices, platform };
  }
}
