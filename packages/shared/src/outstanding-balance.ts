import type {
  ReservationEmmaDetailBundle,
  ReservationEmmaFolioBundle,
} from './reservations';
import { normalizeFolioId, rehydrateFolioBundle } from './folio-charges';

export type OutstandingBalanceSource = 'folio' | 'detail' | 'list' | null;

export type ResolvedOutstandingBalance = {
  balance: string | null;
  source: OutstandingBalanceSource;
};

/** Parse EMMA numeric strings (e.g. "380.480000", "240,50"). */
export function parseEmmaAmount(value: unknown): number | null {
  if (value == null || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const raw = String(value).trim().replace(/\s/g, '').replace(',', '.');
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function formatOutstandingAmount(amount: number, currency?: string | null): string {
  const formatted = new Intl.NumberFormat('de-CH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
  const cur = currency?.trim();
  return cur ? `${formatted} ${cur}` : formatted;
}

function reservationScalarOutstanding(
  reservation: Record<string, unknown>,
): number | null {
  for (const key of ['TotalAmountDueFolios', 'Balance', 'AmountDue', 'OpenBalance']) {
    const n = parseEmmaAmount(reservation[key]);
    if (n != null) return n;
  }
  return null;
}

/** Everything charged, paid or not: only a stand-in while EMMA gives no open amount. */
function reservationTotal(reservation: Record<string, unknown>): number | null {
  return parseEmmaAmount(reservation.TotalAmountFolios);
}

export type OpenBalance = {
  amount: number;
  currency: string | null;
  /** Per folio, by folio number. Empty when EMMA gives only the sum. */
  byFolio: { folio: string; amount: number }[];
};

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * Open amount of a reservation as Folio Management shows it: AmountDue of every folio.
 * Null when EMMA names none, so that "unknown" is never read as "nothing to pay".
 */
export function openBalanceFromFolios(
  reservation: Record<string, unknown>,
  folios: Record<string, unknown>[],
): OpenBalance | null {
  const byFolio: OpenBalance['byFolio'] = [];
  let currency = String(reservation.Currency ?? '').trim() || null;
  for (const folio of folios) {
    const due = parseEmmaAmount(folio.AmountDue);
    if (due == null) continue;
    byFolio.push({ folio: normalizeFolioId(folio.Id), amount: cents(due) });
    currency ??= String(folio.Currency ?? '').trim() || null;
  }
  if (byFolio.length > 0) {
    byFolio.sort((a, b) => a.folio.localeCompare(b.folio));
    return { amount: cents(byFolio.reduce((sum, f) => sum + f.amount, 0)), currency, byFolio };
  }
  const total = parseEmmaAmount(reservation.TotalAmountDueFolios);
  return total == null ? null : { amount: cents(total), currency, byFolio: [] };
}

function sumFolioHeaderAmountDue(
  folios: Record<string, unknown>[],
): { sum: number; currency: string | null } | null {
  let sum = 0;
  let currency: string | null = null;
  let any = false;
  for (const folio of folios) {
    const due = parseEmmaAmount(folio.AmountDue);
    if (due == null) continue;
    any = true;
    sum += due;
    const cur = String(folio.Currency ?? '').trim();
    if (!currency && cur) currency = cur;
  }
  return any ? { sum, currency } : null;
}

function normalizeStoredBalance(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  const n = parseEmmaAmount(raw);
  if (n != null) return formatOutstandingAmount(n);
  return raw;
}

/** Outstanding balance from stored EMMA Folio Management snapshot. */
export function outstandingFromFolio(
  folio: ReservationEmmaFolioBundle | null | undefined,
): string | null {
  if (!folio) return null;
  const bundle = rehydrateFolioBundle(folio);
  const reservation = bundle.reservation;
  const currency = String(reservation.Currency ?? '').trim() || null;

  const scalar = reservationScalarOutstanding(reservation);
  if (scalar != null) return formatOutstandingAmount(scalar, currency);

  const summed = sumFolioHeaderAmountDue(bundle.folios);
  if (summed) {
    return formatOutstandingAmount(summed.sum, summed.currency ?? currency);
  }

  if (bundle.amount && typeof bundle.amount === 'object') {
    const amount = bundle.amount as Record<string, unknown>;
    const total = parseEmmaAmount(amount.Total ?? amount.AmountDue ?? amount.Due);
    if (total != null) return formatOutstandingAmount(total, currency);
  }

  const charged = reservationTotal(reservation);
  return charged != null ? formatOutstandingAmount(charged, currency) : null;
}

/** Outstanding balance from stored EMMA reservation detail snapshot. */
export function outstandingFromDetail(
  detail: ReservationEmmaDetailBundle | null | undefined,
): string | null {
  if (!detail) return null;
  const reservation = detail.reservation;
  const currency = String(reservation.Currency ?? '').trim() || null;
  const scalar = reservationScalarOutstanding(reservation) ?? reservationTotal(reservation);
  if (scalar != null) return formatOutstandingAmount(scalar, currency);
  return null;
}

/** Prefer folio (arrival-check) → detail → list-sync sensitive payload. */
export function resolveOutstandingBalance(input: {
  sensitiveBalance?: string | null;
  folio?: ReservationEmmaFolioBundle | null;
  detail?: ReservationEmmaDetailBundle | null;
}): ResolvedOutstandingBalance {
  const fromFolio = outstandingFromFolio(input.folio);
  if (fromFolio) return { balance: fromFolio, source: 'folio' };

  const fromDetail = outstandingFromDetail(input.detail);
  if (fromDetail) return { balance: fromDetail, source: 'detail' };

  const fromList = normalizeStoredBalance(input.sensitiveBalance);
  if (fromList) return { balance: fromList, source: 'list' };

  return { balance: null, source: null };
}
