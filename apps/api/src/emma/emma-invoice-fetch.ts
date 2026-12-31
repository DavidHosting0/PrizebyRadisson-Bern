import type { EmmaCookieJar } from './emma-cookie-jar';
import { emmaHttpFetchBytes, emmaHttpFetchCsrfToken, emmaHttpPostBatch } from './emma-http-auth';
import {
  EMMA_ODATA_RSRVS_SRV,
  buildODataBatchBody,
  parseODataBatchResponse,
  parseODataResultsJson,
  reservationInvoiceListPath,
  invoicePdfPath,
} from './emma-odata-client';

/**
 * The invoices of a reservation as EMMA shows them in Folio Management
 * ("Display"). Only reads: nothing is created, printed or changed in EMMA.
 */

export type EmmaInvoice = {
  invoiceNumber: string;
  reservationId: string;
  folioId: string | null;
  /** YYYY-MM-DD */
  date: string | null;
  /** Name of the recipient, as on the invoice. */
  holder: string | null;
  total: string | null;
  currency: string | null;
  /** EMMA's own word, e.g. "Billed". */
  status: string | null;
};

type Session = { jar: EmmaCookieJar; baseUrl: string; hotelId: string; sapClient: string };

const text = (v: unknown): string | null => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() || null : null);

function sapDate(v: unknown): string | null {
  const ms = /^\/Date\((-?\d+)/.exec(String(v ?? ''))?.[1];
  const date = ms ? new Date(Number(ms)) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}

/** The rows of the invoice list; rows of another reservation or without a number are left out. */
export function invoicesFromRows(rows: Record<string, unknown>[], reservationId: string): EmmaInvoice[] {
  return rows.flatMap((r) => {
    const invoiceNumber = text(r.InvoiceNumber);
    if (!invoiceNumber || text(r.ReservationId) !== reservationId) return [];
    return [
      {
        invoiceNumber,
        reservationId,
        folioId: text(r.FolioId),
        date: sapDate(r.InvoiceDate),
        holder: text(r.NameHolder),
        total: text(r.Total),
        currency: text(r.Currency),
        status: text(r.Status),
      },
    ];
  });
}

/** Each read of the invoice list. Without a limit the invoice of a reply would stay "being fetched" while EMMA hangs. */
const LIST_TIMEOUT_MS = 30_000;

export async function fetchEmmaInvoices(session: Session, reservationId: string, timeoutMs = LIST_TIMEOUT_MS): Promise<EmmaInvoice[]> {
  try {
    return await readInvoiceList(session, reservationId, timeoutMs);
  } catch (e) {
    // Staff read this as the reason.
    throw e instanceof Error && e.name === 'TimeoutError' ? new Error('EMMA hat nicht rechtzeitig geantwortet.') : e;
  }
}

async function readInvoiceList({ jar, baseUrl, hotelId, sapClient }: Session, reservationId: string, timeoutMs: number): Promise<EmmaInvoice[]> {
  const csrf = await emmaHttpFetchCsrfToken(jar, baseUrl, sapClient, EMMA_ODATA_RSRVS_SRV, timeoutMs);
  const { body, contentType } = buildODataBatchBody([{ path: reservationInvoiceListPath(hotelId, reservationId, sapClient) }], csrf);
  const raw = await emmaHttpPostBatch(jar, baseUrl, EMMA_ODATA_RSRVS_SRV, sapClient, csrf, body, contentType, { label: `invoices.${reservationId}`, timeoutMs });
  const part = parseODataBatchResponse(raw)[0];
  if (!part || part.status < 200 || part.status >= 300) throw new Error(`EMMA hat die Rechnungsliste nicht geliefert (HTTP ${part?.status ?? '–'}).`);
  return invoicesFromRows(parseODataResultsJson(part.body), reservationId);
}

/** The PDF of one invoice (the content EMMA names for it in the list, "media_src"). */
export async function fetchEmmaInvoicePdf({ jar, baseUrl, hotelId, sapClient }: Session, invoiceNumber: string): Promise<Buffer> {
  const res = await emmaHttpFetchBytes(jar, baseUrl, invoicePdfPath(hotelId, invoiceNumber, sapClient));
  return invoicePdfFrom(res);
}

export function invoicePdfFrom(res: { status: number; contentType: string; bytes: Buffer }): Buffer {
  if (res.status < 200 || res.status >= 300) throw new Error(`EMMA hat das PDF der Rechnung nicht geliefert (HTTP ${res.status}).`);
  // Some servers put a few bytes in front; the PDF itself starts at "%PDF-".
  const start = res.bytes.subarray(0, 1024).indexOf('%PDF-');
  if (start < 0) throw new Error(`EMMA hat statt des PDFs etwas anderes geliefert (${res.contentType.split(';')[0].slice(0, 60) || 'unbekannt'}).`);
  return res.bytes.subarray(start);
}
