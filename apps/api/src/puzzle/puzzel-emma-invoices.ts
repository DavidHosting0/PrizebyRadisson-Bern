import { Injectable } from '@nestjs/common';
import type { EmmaInvoice } from '../emma/emma-invoice-fetch';
import { EmmaService } from '../emma/emma.service';
import type { GuestRequest, SearchHit } from './puzzel-guest-request';
import type { InvoicePdf, PuzzelInvoiceBridge } from './puzzel-invoice-bridge';

/** The invoices of a reservation from EMMA. Only reads. */

const CANCELLED = /cancel|storn|void|revers|annul/i;
/** Finished invoices. Any other word of EMMA's: a person decides. */
const FINISHED = /^(?:billed|paid|closed)$/i;

const bare = (s: string) => s.replace(/[^a-z0-9]/gi, '').toUpperCase();

export const invoiceFileName = (invoiceNumber: string) => `Rechnung ${invoiceNumber}.pdf`;

/** Which invoices the guest gets: the one the mail names, else all finished ones of the stay. */
export function chooseInvoices(all: EmmaInvoice[], wantedNumber: string | null): EmmaInvoice[] {
  const wanted = wantedNumber ? bare(wantedNumber) : '';
  const named = wanted ? all.filter((i) => bare(i.invoiceNumber) === wanted) : [];
  const chosen = (named.length ? named : all).filter((i) => !CANCELLED.test(i.status ?? ''));
  const open = chosen.find((i) => !FINISHED.test(i.status ?? ''));
  if (open) throw new Error(`Rechnung ${open.invoiceNumber} hat in EMMA den Status «${open.status ?? 'unbekannt'}». Bitte im Rechnungs-Editor auswählen.`);
  return chosen;
}

@Injectable()
export class EmmaInvoiceBridge implements PuzzelInvoiceBridge {
  readonly name = 'EMMA';

  constructor(private readonly emma: EmmaService) {}

  isConnected(): Promise<boolean> {
    return this.emma.isReady();
  }

  async invoicesOf({ reservationId }: Pick<SearchHit, 'reservationId' | 'label'>, request: GuestRequest): Promise<InvoicePdf[]> {
    const chosen = chooseInvoices(await this.emma.fetchReservationInvoices(reservationId), request.reservation.invoiceNumber);
    if (!chosen.length) return [];
    const pdfs = await this.emma.fetchInvoicePdfs(chosen.map((i) => i.invoiceNumber));
    return chosen.map((i, n) => ({ fileName: invoiceFileName(i.invoiceNumber), pdf: pdfs[n], holder: i.holder, invoiceNumber: i.invoiceNumber }));
  }
}
