/**
 * Row mapping for the one-off move of the bernticket.com gateway data
 * (SQLite, Prisma) into prizebern (Postgres). Pure functions, tested in
 * bernticket-sqlite-map.test.ts; the runner is migrate-bernticket-from-sqlite.ts.
 */
import { activationCodeFrom } from '../src/bernticket/puma-logic';

export type SqliteUser = { id: string; email: string; name: string };

export type SqliteTicket = {
  id: string;
  externalId: string | null;
  title: string;
  guestName: string | null;
  bookingNumber: string | null;
  otaNumber: string | null;
  validFrom: unknown;
  validTo: unknown;
  ticketsAmount: number | bigint | null;
  rawData: string | null;
  status: string | null;
  source: string | null;
  platformState: string | null;
  platformStateUpdatedAt: unknown;
  redeemedAt: unknown;
  createdAt: unknown;
  updatedAt: unknown;
  createdById: string;
};

export type SqliteImport = {
  id: string;
  createdAt: unknown;
  createdById: string;
  originalFileName: string | null;
  ticketType: string | null;
  rowCount: number | bigint | null;
  rowsJson: string | null;
  importedAt: unknown;
  ticketIds: string | null;
};

const STATUSES = ['CREATED', 'PRINTED', 'IMPORTED', 'INVALIDATED'] as const;
type Status = (typeof STATUSES)[number];

/** Prisma on SQLite stores DateTime as epoch ms (number or numeric text) or ISO text. */
export function sqliteDate(v: unknown): Date | null {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v === 'bigint') return new Date(Number(v));
  if (typeof v === 'number') return new Date(v);
  if (typeof v === 'string') {
    const d = /^\d{10,}$/.test(v.trim()) ? new Date(Number(v.trim())) : new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/** Calendar day of a stored validity date, for the Postgres DATE column. */
export function sqliteDay(v: unknown): Date | null {
  const d = sqliteDate(v);
  if (!d) return null;
  // The gateway stored "YYYY-MM-DD" as UTC midnight; late-evening local times
  // (stored as the previous day 22:00/23:00 UTC) belong to the next day.
  const shifted = new Date(d.getTime() + 3 * 60 * 60 * 1000);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()));
}

function parseJson(text: string | null): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function codeFromRaw(raw: unknown): string | null {
  const direct = activationCodeFrom(raw);
  if (direct) return direct;
  const codes = raw && typeof raw === 'object' ? (raw as { codes?: unknown }).codes : null;
  return Array.isArray(codes) && codes[0] != null ? String(codes[0]) : null;
}

function nonEmpty(v: string | null | undefined): string | null {
  const t = v?.trim();
  return t ? t : null;
}

export type UserMatch = { id: string | null; name: string | null; email: string | null };

/**
 * Old gateway user → prizebern user by e-mail. Unmatched users keep their
 * name and e-mail as a snapshot on the ticket.
 */
export function matchUser(
  oldUser: SqliteUser | undefined,
  prizebernByEmail: Map<string, string>,
): UserMatch {
  if (!oldUser) return { id: null, name: null, email: null };
  const email = oldUser.email.trim().toLowerCase();
  return { id: prizebernByEmail.get(email) ?? null, name: oldUser.name || null, email: oldUser.email || null };
}

export function mapTicket(t: SqliteTicket, creator: UserMatch) {
  const raw = parseJson(t.rawData);
  const status = (t.status ?? '').toUpperCase();
  return {
    id: t.id,
    externalId: nonEmpty(t.externalId),
    guestName: nonEmpty(t.guestName) ?? nonEmpty(t.title) ?? '–',
    bookingNumber: nonEmpty(t.bookingNumber),
    otaNumber: nonEmpty(t.otaNumber),
    validFrom: sqliteDay(t.validFrom),
    validTo: sqliteDay(t.validTo),
    ticketsAmount: Math.max(1, Number(t.ticketsAmount ?? 1) || 1),
    activationCode: codeFromRaw(raw),
    rawData: raw ?? undefined,
    status: (STATUSES.includes(status as Status) ? status : 'CREATED') as Status,
    source: (t.source ?? '').toLowerCase() === 'imported' ? ('IMPORTED' as const) : ('CREATED' as const),
    platformState: nonEmpty(t.platformState),
    platformStateUpdatedAt: sqliteDate(t.platformStateUpdatedAt),
    redeemedAt: sqliteDate(t.redeemedAt),
    createdById: creator.id,
    createdByName: creator.name,
    createdByEmail: creator.email,
    createdAt: sqliteDate(t.createdAt) ?? new Date(),
    updatedAt: sqliteDate(t.updatedAt) ?? sqliteDate(t.createdAt) ?? new Date(),
  };
}

export function mapImport(b: SqliteImport, creator: UserMatch) {
  const rows = parseJson(b.rowsJson);
  const ids = parseJson(b.ticketIds);
  return {
    id: b.id,
    createdAt: sqliteDate(b.createdAt) ?? new Date(),
    createdById: creator.id,
    createdByName: creator.name,
    createdByEmail: creator.email,
    originalFileName: nonEmpty(b.originalFileName),
    ticketType: nonEmpty(b.ticketType),
    rowCount: Number(b.rowCount ?? 0) || 0,
    rows: Array.isArray(rows) ? rows : [],
    importedAt: sqliteDate(b.importedAt),
    ticketIds: Array.isArray(ids) ? ids.map(String) : [],
  };
}
