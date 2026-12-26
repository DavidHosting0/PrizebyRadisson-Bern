import { api, apiResponse } from '@/lib/api';
import type { PuzzelAttachmentMeta } from '@/lib/puzzel';

/** The invoice editor's side of the API (see puzzel-invoice-editor.controller.ts). */

export type EditorInvoice = {
  invoiceNumber: string;
  reservationId: string;
  folioId: string | null;
  date: string | null;
  holder: string | null;
  total: string | null;
  currency: string | null;
  status: string | null;
  fileName: string;
  /** The holder is this booking platform; whether the hotel sends the invoice is decided by its address (EditorView). */
  platform: string | null;
};

export type EditorSources = {
  connected: boolean;
  /** How many reservations of the ticket are confirmed. */
  confirmed: number;
  /** There is an open prepared reply to attach to. */
  canAttach: boolean;
  reservations: { reservationId: string; label: string; invoices: EditorInvoice[]; error: string | null }[];
  attached: { id: string; fileName: string; size: number; source: 'UPLOAD' | 'INVOICE'; createdAt: string }[];
};

export type LineLock = 'amount' | 'date' | 'number' | 'issuer' | 'label';

export type EditorProposal = {
  requestIndex: number;
  label: string;
  /** The first of reservationIds. */
  reservationId: string | null;
  /** All confirmed stays of the request (missing from an API older than the page). */
  reservationIds?: string[];
  lines: string[];
  changed: boolean;
  doubts: string[];
  notes: string[];
  inEmma: string[];
};

export type EditorView = {
  pages: number;
  lines: { id: string; text: string; locked: LineLock | null }[];
  /** emma: in EMMA's own form, where only the address can be changed. */
  recipient: { lineIds: string[]; lines: string[]; name: string; sure: boolean; emma: boolean } | null;
  alsoNamed: string[];
  proposals: EditorProposal[];
  /** Made out to this platform, which sends the guest an invoice itself (e.g. "Expedia"): not to be sent. */
  platform: string | null;
};

export type EditorSource =
  | { kind: 'emma'; key: string; fileName: string; reservationId: string; invoiceNumber: string; holder: string | null; platform: string | null }
  | { kind: 'attached'; key: string; fileName: string; id: string }
  | { kind: 'file'; key: string; fileName: string; file: File };

const PDF = 'application/pdf';
const base = (ticketId: string) => `/puzzle/tickets/${encodeURIComponent(ticketId)}`;

export const invoiceSourcesKey = (ticketId: string) => ['puzzle', 'invoices', ticketId];
export const fetchInvoiceSources = (ticketId: string) => api<EditorSources>(`${base(ticketId)}/invoices`);

export const sourceOfInvoice = (i: EditorInvoice): EditorSource => ({
  kind: 'emma',
  key: `emma:${i.invoiceNumber}`,
  fileName: i.fileName,
  reservationId: i.reservationId,
  invoiceNumber: i.invoiceNumber,
  holder: i.holder,
  platform: i.platform,
});
export const sourceOfAttachment = (a: { id: string; fileName: string }): EditorSource => ({ kind: 'attached', key: `file:${a.id}`, fileName: a.fileName, id: a.id });

export async function attachmentBlob(id: string): Promise<Blob> {
  return (await apiResponse(`/puzzle/attachments/${encodeURIComponent(id)}/file`)).blob();
}

/** The PDF as it is, from wherever it comes. */
export async function loadSource(ticketId: string, source: EditorSource): Promise<File> {
  if (source.kind === 'file') return source.file;
  const blob =
    source.kind === 'attached'
      ? await attachmentBlob(source.id)
      : await (
          await apiResponse(`${base(ticketId)}/invoices/${encodeURIComponent(source.reservationId)}/${encodeURIComponent(source.invoiceNumber)}/file`)
        ).blob();
  return new File([blob], source.fileName, { type: PDF });
}

function form(pdf: File, source: EditorSource | null, fields: Record<string, string> = {}): FormData {
  const body = new FormData();
  if (source?.kind === 'emma') {
    body.append('invoiceNumber', source.invoiceNumber);
    if (source.holder) body.append('holder', source.holder);
  }
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  body.append('file', pdf, pdf.name);
  return body;
}

export const readInvoicePdf = (ticketId: string, pdf: File, source: EditorSource) =>
  api<EditorView>(`${base(ticketId)}/invoice-editor/read`, { method: 'POST', body: form(pdf, source) });

export async function changeInvoicePdf(ticketId: string, pdf: File, source: EditorSource, change: { lineIds: string[]; lines: string[] }): Promise<File> {
  const res = await apiResponse(`${base(ticketId)}/invoice-editor/change`, {
    method: 'POST',
    body: form(pdf, source, { lineIds: JSON.stringify(change.lineIds), lines: JSON.stringify(change.lines) }),
  });
  return new File([await res.blob()], pdf.name, { type: PDF });
}

export const attachInvoicePdf = (ticketId: string, pdf: File, source: EditorSource) =>
  api<PuzzelAttachmentMeta>(`${base(ticketId)}/invoice-editor/attach`, { method: 'POST', body: form(pdf, null, source.kind === 'emma' ? { reservationId: source.reservationId } : {}) });
