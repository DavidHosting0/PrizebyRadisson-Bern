import {
  BERN_TICKET_2FA_REQUIRED,
  type BernTicketCreateBody,
  type BernTicketDto,
  type BernTicketListResponse,
} from '@housekeeping/shared';
import { api, hasAccessToken } from './api';

/**
 * BernTicket through prizebern (/bernticket/…) with the panel's own sign-in.
 * The separate bernticket.com account is gone: who may see or change tickets
 * comes from the prizebern permissions BERNTICKET_ACCESS / BERNTICKET_WRITE.
 */

export { BERN_TICKET_2FA_REQUIRED };

export type BtTicket = BernTicketDto;
export type BtTicketCreateBody = BernTicketCreateBody;
export type BtTicketUpdateBody = Partial<BtTicketCreateBody>;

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

/** The panel is signed in to prizebern (BernTicket uses the same session). */
export async function btSignedIn(): Promise<boolean> {
  return hasAccessToken();
}

/** Nest error bodies: `{ statusCode, message, code? }`. */
function toBtError(e: unknown): BtApiError {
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

export async function btApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  try {
    return await api<T>(`/bernticket${path}`, init);
  } catch (e) {
    throw toBtError(e);
  }
}

export async function btSearchTickets(search: string): Promise<BtTicket[]> {
  const qs = new URLSearchParams({ search: search.trim(), limit: '30' });
  const data = await btApi<BernTicketListResponse>(`/tickets?${qs.toString()}`);
  return data.items ?? [];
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

export function pickTicketForBooking(tickets: BtTicket[], bookingNumber: string): BtTicket | null {
  const bnr = bookingNumber.replace(/^0+/, '');
  if (!bnr) return tickets[0] ?? null;
  const match = tickets.find((t) => t.bookingNumber && t.bookingNumber.replace(/^0+/, '').includes(bnr));
  return match ?? tickets[0] ?? null;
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
