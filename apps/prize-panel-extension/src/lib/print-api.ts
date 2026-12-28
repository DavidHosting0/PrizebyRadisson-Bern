/** Printing on the hotel's print computer, through prizebern.com. */
import type { PrintJobDto, PrintPrinterOption } from '@housekeeping/shared';
import { api, hasAccessToken } from './api';
import { toBtError } from './bernticket-api';

export type { PrintJobDto, PrintPrinterOption };

export type PrinterList =
  | { kind: 'ok'; printers: PrintPrinterOption[] }
  /** Signed out, no permission, or a server that cannot print yet: nothing to offer. */
  | { kind: 'none' }
  /** No answer; worth another try. */
  | { kind: 'error' };

export async function fetchPrinters(): Promise<PrinterList> {
  if (!(await hasAccessToken())) return { kind: 'none' };
  try {
    return { kind: 'ok', printers: await api<PrintPrinterOption[]>('/print/printers') };
  } catch (e) {
    return { kind: [401, 403, 404].includes(toBtError(e).status) ? 'none' : 'error' };
  }
}

export function printRegistrationCard(printerId: string, reservationId: string): Promise<PrintJobDto> {
  return api<PrintJobDto>('/print/jobs/registration-card', {
    method: 'POST',
    body: JSON.stringify({ printerId, reservationId }),
  });
}

export function fetchPrintJob(id: string): Promise<PrintJobDto> {
  return api<PrintJobDto>(`/print/jobs/${encodeURIComponent(id)}`);
}

/** What the server says went wrong; null when it did not answer (properly). */
export function printErrorText(e: unknown): string | null {
  const error = toBtError(e);
  return error.status ? error.message : null;
}

/** The printer a click uses: the last one, or the only one. Null = the person has to choose. */
export function printerForClick(printers: PrintPrinterOption[], lastId: string | null): PrintPrinterOption | null {
  return printers.find((p) => p.id === lastId) ?? (printers.length === 1 ? printers[0] : null);
}
