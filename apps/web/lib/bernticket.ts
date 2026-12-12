import {
  BERN_TICKET_2FA_REQUIRED,
  type BernTicketDto,
  type BernTicketStatus,
} from '@housekeeping/shared';

export const BT_STATUSES: BernTicketStatus[] = ['CREATED', 'PRINTED', 'IMPORTED', 'INVALIDATED'];

export const BT_STATUS_DOT: Record<BernTicketStatus, string> = {
  CREATED: 'bg-action',
  PRINTED: 'bg-success',
  IMPORTED: 'bg-[#8B7CF6]',
  INVALIDATED: 'bg-sidebar-muted/60',
};

/** Puma state from the status sync; unknown states get the neutral dot. */
export const BT_PLATFORM_DOT: Record<string, string> = {
  CREATED: 'bg-action',
  REDEEMED: 'bg-success',
  CANCELLED: 'bg-danger',
  EXPIRED: 'bg-sidebar-muted',
};

export type BtError = { message: string; code: string | null };

/** Nest error bodies are JSON with `message` and (for BernTicket) `code`. */
export function btError(e: unknown, fallback: string): BtError {
  const raw = e instanceof Error ? e.message : String(e ?? '');
  try {
    const parsed = JSON.parse(raw) as { message?: unknown; code?: unknown };
    const code = typeof parsed.code === 'string' ? parsed.code : null;
    if (typeof parsed.message === 'string' && parsed.message.trim()) return { message: parsed.message, code };
    if (Array.isArray(parsed.message) && parsed.message.length) return { message: String(parsed.message[0]), code };
    return { message: fallback, code };
  } catch {
    /* not JSON */
  }
  const text = raw && raw.length < 200 && !raw.trimStart().startsWith('<') ? raw : fallback;
  return { message: text, code: null };
}

export function needs2FA(e: unknown): boolean {
  return btError(e, '').code === BERN_TICKET_2FA_REQUIRED;
}

/** YYYY-MM-DD → localised short date. */
export function formatBtDate(iso: string | null, locale: string): string {
  if (!iso) return '–';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatBtDateTime(iso: string | null, locale: string): string {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  return d.toLocaleString(locale, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function todayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Cancelled on Puma, or locally: nothing more to do with it. */
export function isTicketClosed(t: BernTicketDto): boolean {
  return t.status === 'INVALIDATED' || t.platformState === 'CANCELLED';
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function filenameFrom(res: Response, fallback: string): string {
  const m = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '');
  return m?.[1] || fallback;
}
