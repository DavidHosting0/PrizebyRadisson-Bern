import {
  BERN_TICKET_2FA_REQUIRED,
  BERN_TICKET_REMAINING_IDS_HEADER,
  type BernTicketCreateBody,
  type BernTicketDto,
  type BernTicketListResponse,
  type BernTicketPdfBody,
  type BernTicketPdfGuest,
  type BernTicketStats,
  type BernTicketUpdateBody,
} from '@housekeeping/shared';
import { api, apiResponse, hasAccessToken } from './api';

/**
 * BernTicket through prizebern (/bernticket/…) with the panel's own sign-in.
 * The separate bernticket.com account is gone: who may see or change tickets
 * comes from the prizebern permissions BERNTICKET_ACCESS / BERNTICKET_WRITE.
 */

export { BERN_TICKET_2FA_REQUIRED };

/** Error code when Puma has fewer tickets than persons and needs guest data for the PDF. */
export const BT_GUEST_DATA_REQUIRED = 'GUEST_DATA_REQUIRED';

export type BtTicket = BernTicketDto;
export type BtTicketCreateBody = BernTicketCreateBody;
export type BtTicketUpdateBody = BernTicketUpdateBody;
export type BtPdfGuest = BernTicketPdfGuest;

export class BtApiError extends Error {
  code?: string;
  status: number;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'BtApiError';
    this.status = status;
    this.code = code;
  }
}

export function getActivationCode(ticket: BtTicket | null | undefined): string | null {
  return ticket?.activationCode ?? null;
}

/** Cancelled here or on Puma: the code no longer works. Same rule as the website. */
export function isTicketClosed(t: Pick<BtTicket, 'status' | 'platformState'>): boolean {
  return t.status === 'INVALIDATED' || t.platformState === 'CANCELLED';
}

/** The panel is signed in to prizebern (BernTicket uses the same session). */
export async function btSignedIn(): Promise<boolean> {
  return hasAccessToken();
}

/** Nest error bodies: `{ statusCode, message, code? }`. */
export function toBtError(e: unknown): BtApiError {
  if (e instanceof BtApiError) return e;
  const raw = e instanceof Error ? e.message : String(e ?? '');
  try {
    const body = JSON.parse(raw) as { statusCode?: number; message?: unknown; code?: string };
    const message = Array.isArray(body.message)
      ? String(body.message[0] ?? '')
      : typeof body.message === 'string'
        ? body.message
        : '';
    return new BtApiError(message || 'Anfrage fehlgeschlagen', body.statusCode ?? 0, body.code);
  } catch {
    const short = raw && raw.length < 200 && !raw.trimStart().startsWith('<') ? raw : '';
    return new BtApiError(short || 'Anfrage fehlgeschlagen', 0);
  }
}

export function needs2fa(e: unknown): boolean {
  return e instanceof BtApiError && e.code === BERN_TICKET_2FA_REQUIRED;
}

export async function btApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  try {
    return await api<T>(`/bernticket${path}`, init);
  } catch (e) {
    throw toBtError(e);
  }
}

export async function btSearchTickets(search: string, limit = 30): Promise<BtTicket[]> {
  const qs = new URLSearchParams({ search: search.trim(), limit: String(limit) });
  const data = await btApi<BernTicketListResponse>(`/tickets?${qs.toString()}`);
  return data.items ?? [];
}

/** Totals and the ten newest tickets. */
export async function btStats(): Promise<BernTicketStats> {
  return btApi<BernTicketStats>('/stats');
}

/** True while Puma waits for a 2FA code that someone has to enter. */
export async function btTwoFaPending(): Promise<boolean> {
  const data = await btApi<{ requires2FA?: boolean }>('/2fa-status');
  return Boolean(data.requires2FA);
}

export async function btGetTicket(id: string): Promise<BtTicket> {
  return btApi<BtTicket>(`/tickets/${encodeURIComponent(id)}`);
}

export async function btCreateTicket(body: BtTicketCreateBody): Promise<BtTicket> {
  return btApi<BtTicket>('/tickets', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function btUpdateTicket(id: string, body: BtTicketUpdateBody): Promise<BtTicket> {
  return btApi<BtTicket>(`/tickets/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export async function btInvalidateTicket(id: string): Promise<{ message: string }> {
  return btApi<{ message: string }>(`/tickets/${encodeURIComponent(id)}/invalidate`, { method: 'POST' });
}

export async function btComplete2fa(code: string): Promise<void> {
  await btApi('/complete-2fa', {
    method: 'POST',
    body: JSON.stringify({ code: code.trim() }),
  });
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function filenameFrom(res: Response, fallback: string): string {
  const m = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '');
  return m?.[1] || fallback;
}

/**
 * Ticket PDFs, one per person, as on the website: the first call names the
 * other Puma ticket ids, each of those is fetched once. Without `guests` Puma
 * must already have enough tickets; otherwise the error code is
 * BT_GUEST_DATA_REQUIRED and the caller asks for one guest per ticket.
 */
export async function btDownloadPdfs(ticket: BtTicket, guests?: BtPdfGuest[]): Promise<void> {
  const required = Math.max(1, ticket.ticketsAmount || 1);
  const base: BernTicketPdfBody = { desiredTicketCount: required };
  if (guests?.length) {
    const entries = guests.map((g) => ({
      guestFirstName: g.guestFirstName.trim(),
      guestName: g.guestName.trim(),
      guestBirthDate: g.guestBirthDate,
    }));
    base.guestEntries = entries;
    Object.assign(base, entries[0]);
  }
  const one = async (extra?: BernTicketPdfBody) => {
    let res: Response;
    try {
      res = await apiResponse(`/bernticket/tickets/${encodeURIComponent(ticket.id)}/pdf`, {
        method: 'POST',
        body: JSON.stringify({ ...base, ...extra }),
      });
    } catch (e) {
      throw toBtError(e);
    }
    const remaining = (res.headers.get(BERN_TICKET_REMAINING_IDS_HEADER) ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    saveBlob(await res.blob(), filenameFrom(res, `bernticket-${ticket.bookingNumber ?? ticket.id}.pdf`));
    return remaining;
  };
  const remaining = await one();
  for (const id of remaining.slice(0, Math.max(0, required - 1))) {
    await one({ ticketIdOverride: id });
  }
}

/** The field holds exactly this number, alone or next to others ("123456 / 123457"). */
function hasNumber(field: string | null | undefined, number: string): boolean {
  return (field ?? '').split(/[^0-9a-z]+/i).some((part) => part.replace(/^0+/, '') === number);
}

/**
 * The ticket that belongs to a booking: a working one before a cancelled one,
 * the newest first (the list comes newest first). The search also finds partial
 * numbers, so a ticket only counts when the whole number is the same: otherwise
 * a guest would get somebody else's activation code.
 */
export function pickTicketForBooking(tickets: BtTicket[], bookingNumber: string): BtTicket | null {
  const number = bookingNumber.trim().replace(/^0+/, '');
  if (!number) return null;
  const matching = tickets.filter((t) => hasNumber(t.bookingNumber, number) || hasNumber(t.otaNumber, number));
  return matching.find((t) => !isTicketClosed(t)) ?? matching[0] ?? null;
}

export function toDateInputValue(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(isoOrDate)) return isoOrDate.slice(0, 10);
  try {
    return new Date(isoOrDate).toISOString().slice(0, 10);
  } catch {
    return isoOrDate.slice(0, 10);
  }
}
