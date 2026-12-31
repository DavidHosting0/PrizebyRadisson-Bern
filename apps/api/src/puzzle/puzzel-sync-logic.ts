import { dateTimeFormat } from '@housekeeping/shared';
/**
 * Pure helpers for the Puzzel sync: configuration, status and time mapping,
 * the failed-login brake, and the mapping from parsed Puzzel data to rows.
 * Nothing here touches the network or the database.
 */
import { createHash } from 'node:crypto';
import { PuzzelMessageDirection, PuzzelTicketStatus, type Prisma } from '@prisma/client';
import type { PuzzelTicketEmail } from './puzzel-http-client';
import { listRowFingerprint, type PuzzelListRow } from './puzzel-http-parse';

// ---------------------------------------------------------------------------
// Configuration (environment)
// ---------------------------------------------------------------------------

export type PuzzelConfig = {
  baseUrl: string;
  ticketsPath: string;
  /** Automatic sync in the background (PUZZEL_AUTO_SYNC=false turns it off). */
  autoSync: boolean;
  /** Minutes between automatic syncs, counted from the last start (a manual one too). */
  syncMinutes: number;
  /** Chromium without a window for the login (PUZZEL_HEADLESS=false shows it). */
  headless: boolean;
  /** Time zone of the times Puzzel shows (they carry no offset). */
  timeZone: string;
  /** How far back resolved and closed tickets are read. */
  closedDays: number;
  /** Tickets whose emails are loaded per sync run. */
  messageBudget: number;
  /** AI analyses per sync run. */
  analysisBudget: number;
  /** Team switched on by the first sync; admins change it later. */
  defaultTeamName: string;
};

const DEFAULT_TIME_ZONE = 'Europe/Zurich';

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function intFromEnv(raw: string | undefined, fallback: number, min: number, max: number): number {
  const n = raw === undefined || raw.trim() === '' ? NaN : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function readPuzzelConfig(env: NodeJS.ProcessEnv = process.env): PuzzelConfig {
  const tz = env.PUZZEL_TIMEZONE?.trim();
  return {
    baseUrl: (env.PUZZEL_BASE_URL?.trim() || 'https://radissonemea.cm.puzzel.com').replace(/\/+$/, ''),
    ticketsPath: env.PUZZEL_TICKETS_PATH?.trim() || '/tickets',
    autoSync: env.PUZZEL_AUTO_SYNC !== 'false',
    syncMinutes: intFromEnv(env.PUZZEL_SYNC_MINUTES, 5, 1, 60),
    headless: env.PUZZEL_HEADLESS !== 'false',
    timeZone: tz && isValidTimeZone(tz) ? tz : DEFAULT_TIME_ZONE,
    closedDays: intFromEnv(env.PUZZEL_CLOSED_DAYS, 14, 0, 365),
    messageBudget: intFromEnv(env.PUZZEL_MESSAGE_BUDGET, 100, 1, 500),
    analysisBudget: intFromEnv(env.PUZZEL_ANALYSIS_BUDGET, 60, 0, 200),
    defaultTeamName: env.PUZZEL_DEFAULT_TEAM?.trim() || 'PZ | Billing Bern',
  };
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

export const ACTIVE_TICKET_STATUSES: PuzzelTicketStatus[] = [
  PuzzelTicketStatus.OPEN,
  PuzzelTicketStatus.PENDING,
  PuzzelTicketStatus.ON_HOLD,
];

export const CLOSED_TICKET_STATUSES: PuzzelTicketStatus[] = [
  PuzzelTicketStatus.RESOLVED,
  PuzzelTicketStatus.CLOSED,
];

export function mapPuzzelStatus(text: string | null | undefined): PuzzelTicketStatus {
  switch ((text ?? '').replace(/[\s_-]+/g, ' ').trim().toUpperCase()) {
    case 'OPEN':
      return PuzzelTicketStatus.OPEN;
    case 'PENDING':
      return PuzzelTicketStatus.PENDING;
    case 'ON HOLD':
      return PuzzelTicketStatus.ON_HOLD;
    case 'RESOLVED':
      return PuzzelTicketStatus.RESOLVED;
    case 'CLOSED':
      return PuzzelTicketStatus.CLOSED;
    case 'ERROR':
      return PuzzelTicketStatus.ERROR;
    default:
      return PuzzelTicketStatus.UNKNOWN;
  }
}

// ---------------------------------------------------------------------------
// Time: Puzzel shows wall-clock times like "December 10, 2026 16:44"
// ---------------------------------------------------------------------------

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, januar: 1, jänner: 1,
  february: 2, feb: 2, februar: 2,
  march: 3, mar: 3, märz: 3, maerz: 3, mrz: 3,
  april: 4, apr: 4,
  may: 5, mai: 5,
  june: 6, jun: 6, juni: 6,
  july: 7, jul: 7, juli: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oct: 10, oktober: 10, okt: 10,
  november: 11, nov: 11,
  december: 12, dec: 12, dezember: 12, dez: 12,
};

function tzOffsetMs(utcMs: number, timeZone: string): number {
  const dtf = dateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const p = Object.fromEntries(dtf.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return asUtc - utcMs;
}

/** The instant at which the clock in `timeZone` shows the given wall time. */
export function zonedWallTimeToDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  let utc = wall - tzOffsetMs(wall, timeZone);
  utc = wall - tzOffsetMs(utc, timeZone);
  return new Date(utc);
}

function to24h(hour: number, ampm: string | undefined): number {
  if (!ampm) return hour;
  const pm = ampm.toUpperCase() === 'PM';
  if (hour === 12) return pm ? 12 : 0;
  return pm ? hour + 12 : hour;
}

/** Parse a Puzzel time; null when the text has no recognisable date. */
export function parsePuzzelTime(text: string | null | undefined, timeZone: string): Date | null {
  const t = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  let y: number, mo: number | undefined, d: number, h = 0, mi = 0;
  let m = /^([A-Za-zäÄ]+)\.? (\d{1,2}),? (\d{4})(?:,? (?:at )?(\d{1,2}):(\d{2})(?: ?([AaPp][Mm]))?)?$/.exec(t);
  if (m) {
    mo = MONTHS[m[1].toLowerCase()];
    d = +m[2];
    y = +m[3];
    if (m[4]) {
      h = to24h(+m[4], m[6]);
      mi = +m[5];
    }
  } else if ((m = /^(\d{1,2})\.? ([A-Za-zäÄ]+)\.?,? (\d{4})(?:,? (\d{1,2}):(\d{2})(?: ?([AaPp][Mm]))?)?$/.exec(t))) {
    mo = MONTHS[m[2].toLowerCase()];
    d = +m[1];
    y = +m[3];
    if (m[4]) {
      h = to24h(+m[4], m[6]);
      mi = +m[5];
    }
  } else if ((m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(t))) {
    y = +m[1];
    mo = +m[2];
    d = +m[3];
    if (m[4]) {
      h = +m[4];
      mi = +m[5];
    }
  } else if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,? (\d{1,2}):(\d{2}))?$/.exec(t))) {
    d = +m[1];
    mo = +m[2];
    y = +m[3];
    if (m[4]) {
      h = +m[4];
      mi = +m[5];
    }
  } else {
    return null;
  }
  if (!mo || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  return zonedWallTimeToDate(y, mo, d, h, mi, timeZone);
}

// ---------------------------------------------------------------------------
// Failed-login brake
// ---------------------------------------------------------------------------

/** Failed logins in a row before automatic logins pause. */
export const LOGIN_FAILURES_BEFORE_PAUSE = 3;
const LOGIN_PAUSE_BASE_MS = 30 * 60_000;
const LOGIN_PAUSE_MAX_MS = 24 * 3600_000;

/**
 * Until when automatic logins pause after `failedLogins` failures in a row:
 * none for the first two, then 30 min, 1 h, 2 h … up to 24 h. This keeps a
 * wrong password or a changed 2FA seed from locking the Puzzel account.
 */
export function loginPausedUntil(failedLogins: number, now: Date): Date | null {
  if (failedLogins < LOGIN_FAILURES_BEFORE_PAUSE) return null;
  const steps = failedLogins - LOGIN_FAILURES_BEFORE_PAUSE;
  const ms = Math.min(LOGIN_PAUSE_MAX_MS, LOGIN_PAUSE_BASE_MS * 2 ** Math.min(steps, 10));
  return new Date(now.getTime() + ms);
}

/** Requests to EMMA at the same time, at most. */
const AT_ONCE = 4;

/**
 * Read something for each item, a few at a time, in the order of the items.
 * The first one goes alone: if EMMA needs a new sign-in, that happens once.
 * Nothing more is asked for after a failure, so the list may be shorter.
 */
export async function readEach<T, R>(items: T[], read: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = [];
  while (out.length < items.length && !out.some((r) => r.status === 'rejected')) {
    const next = items.slice(out.length, out.length + (out.length ? AT_ONCE : 1));
    out.push(...(await Promise.allSettled(next.map((x) => read(x)))));
  }
  return out;
}

/** Do something for each item, at most `atOnce` at a time. work returns false to start no more. Never throws for work that catches its own errors. */
export async function workThrough<T>(items: T[], atOnce: number, work: (item: T) => Promise<boolean | void>): Promise<void> {
  const left = [...items];
  let go = true;
  const worker = async () => {
    for (let item = left.shift(); item !== undefined && go; item = left.shift()) if ((await work(item)) === false) go = false;
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, items.length) }, worker));
}

/** Error text that is safe to store and show: one line, no URLs with query strings, no request headers. */
export function safeErrorText(e: unknown, max = 300): string {
  const raw = e instanceof Error ? e.message : String(e);
  return raw
    .replace(/\u001b\[[\d;]*[A-Za-z]/g, '')
    // Playwright lists the whole request from here on, with the session cookie.
    .replace(/Call log:[\s\S]*$/i, '')
    .replace(/\b((?:set-)?cookie|(?:x-)?csrf-token|(?:proxy-)?authorization)\b["']?\s*[:=].*/gi, '$1: …')
    .replace(/https?:\/\/[^\s?#]+[?#][^\s]*/g, (u) => u.replace(/[?#].*$/, '?…'))
    .replace(/[\s\u0000-\u001f]+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Midnight of the day it is now in `timeZone`. */
export function startOfDayIn(timeZone: string, now: Date): Date {
  const p = Object.fromEntries(
    dateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' })
      .formatToParts(now)
      .map((x) => [x.type, Number(x.value)]),
  );
  return zonedWallTimeToDate(p.year, p.month, p.day, 0, 0, timeZone);
}

// ---------------------------------------------------------------------------
// Mapping parsed Puzzel data to database rows
// ---------------------------------------------------------------------------

function toInt(value: string | null | undefined): number | null {
  if (!value || !/^\d+$/.test(value.trim())) return null;
  const n = Number(value.trim());
  return Number.isSafeInteger(n) ? n : null;
}

/** Postgres stores no NUL characters; one in a mail would keep the ticket from loading for good. */
const storable = <T extends string | null | undefined>(text: T): T => (typeof text === 'string' ? (text.replace(/\u0000/g, '') as T) : text);

/** Ticket fields from a list row; null when the row has no usable Puzzel id. */
export function ticketDataFromRow(
  row: PuzzelListRow,
  ctx: { teamId: string | null; timeZone: string; now: Date },
): Omit<Prisma.PuzzelTicketUncheckedCreateInput, 'id'> | null {
  const puzzelId = toInt(row.puzzelId);
  if (puzzelId === null || !/^\d+$/.test(row.ref)) return null;
  const extra: Record<string, unknown> = {};
  if (Object.keys(row.categories).length) extra.categories = row.categories;
  if (row.fromTo) extra.fromTo = row.fromTo;
  if (row.lastOpen) extra.lastOpen = row.lastOpen;
  return {
    puzzelId,
    reference: row.ref,
    subject: storable(row.subject) || `Ticket ${row.ref}`,
    status: mapPuzzelStatus(row.status),
    priority: row.priority,
    teamId: ctx.teamId,
    channel: row.channel,
    fromText: storable(row.from),
    assignedPuzzelUserId: toInt(row.assignedUserId),
    assignedName: row.assignedName,
    tags: row.tags,
    unread: row.unread,
    slaOverdue: row.slaOverdue,
    respondBy: parsePuzzelTime(row.respondBy, ctx.timeZone),
    resolveBy: parsePuzzelTime(row.resolveBy, ctx.timeZone),
    openedAt: parsePuzzelTime(row.opened, ctx.timeZone),
    lastActivityAt: parsePuzzelTime(row.lastActivity, ctx.timeZone),
    lastInboundAt: parsePuzzelTime(row.lastInboundActivity, ctx.timeZone),
    extra: Object.keys(extra).length ? (extra as Prisma.InputJsonValue) : undefined,
    listFingerprint: listRowFingerprint(row),
    lastSeenAt: ctx.now,
  };
}

export function messageDataFromEmail(
  email: PuzzelTicketEmail,
  ctx: { ticketId: string; timeZone: string },
): (Omit<Prisma.PuzzelTicketMessageUncheckedCreateInput, 'id' | 'sentAt'> & { sentAt: Date | null }) | null {
  const puzzelEmailId = toInt(email.emailId);
  if (puzzelEmailId === null) return null;
  return {
    ticketId: ctx.ticketId,
    puzzelEmailId,
    direction: email.direction === 'outbound' ? PuzzelMessageDirection.OUTBOUND : PuzzelMessageDirection.INBOUND,
    sentAt: parsePuzzelTime(email.sentAtText, ctx.timeZone),
    sentAtText: email.sentAtText,
    subject: storable(email.subject),
    fromName: storable(email.fromName),
    fromAddress: storable(email.fromAddress),
    toText: email.to.length ? email.to.join(', ') : null,
    ccText: email.cc.length ? email.cc.join(', ') : null,
    bodyText: storable(email.bodyText),
    bodyHtml: storable(email.bodyHtml) || null,
    attachmentCount: email.attachmentCount ?? 0,
  };
}

/**
 * A mail of the hotel this soon after the guest's was sent by the mailbox
 * itself, to say that the guest's has arrived: nobody reads and answers that
 * fast. Puzzel shows whole minutes: the same minute or the next one.
 */
export const AUTOMATIC_REPLY_MS = 60_000;

type TimedMail = { puzzelEmailId: number; direction: string; sentAt?: Date | null };

/** The newest mail a person wrote. What the mailbox sent by itself answers nothing and is passed over. */
export function latestMail<T extends TimedMail>(messages: T[]): T | undefined {
  let guest: T | undefined;
  let latest: T | undefined;
  for (const m of [...messages].sort((a, b) => a.puzzelEmailId - b.puzzelEmailId)) {
    if (m.direction === 'INBOUND') guest = m;
    else if (m.sentAt && guest?.sentAt) {
      const after = m.sentAt.getTime() - guest.sentAt.getTime();
      if (after >= 0 && after <= AUTOMATIC_REPLY_MS) continue;
    }
    latest = m;
  }
  return latest;
}

/** Version of the AI input; bump it to have every ticket analysed again. */
export const PUZZEL_ANALYSIS_VERSION = 'v2';

type HashedMail = { puzzelEmailId: number; direction: string; bodyText: string };

/** One hash per mail an analysis may end with, the guest's newest first: that one, then each mail the hotel sent after it. */
function mailHashes(messages: HashedMail[]): string[] {
  const h = createHash('sha256').update(`${PUZZEL_ANALYSIS_VERSION}\n`);
  let hashes: string[] = [];
  for (const m of [...messages].sort((a, b) => a.puzzelEmailId - b.puzzelEmailId)) {
    h.update(`${m.puzzelEmailId}|${m.direction}|${m.bodyText}\n--\n`);
    if (m.direction === 'INBOUND') hashes = [];
    hashes.push(h.copy().digest('hex'));
  }
  return hashes;
}

/**
 * Changes when the guest writes. What the hotel sends afterwards does not
 * change what the guest wants, so it costs no new analysis; the next one reads
 * it along with the guest's answer.
 */
export function messagesHash(messages: HashedMail[]): string {
  return mailHashes(messages)[0] ?? '';
}

/** Does this hash of an analysis fit the mails? Until 2026-12-26 it covered the hotel's last mails as well. */
export function fitsMails(hash: string, messages: HashedMail[]): boolean {
  return mailHashes(messages).includes(hash);
}

/**
 * Whether a ticket needs a (new) analysis: there are emails, and the stored
 * analysis is missing, made before prepared replies, or for other emails.
 */
/** Analyses from schemaVersion 2 on have requests and a reply kind. */
export function hasRequestsShape(details: unknown): boolean {
  const v = (details as { schemaVersion?: unknown } | null)?.schemaVersion;
  return typeof v === 'number' && v >= 2;
}

export function analysisDue(
  analysis: { messagesHash: string; details: unknown } | null | undefined,
  messages: HashedMail[],
): boolean {
  if (!messages.length) return false;
  if (!analysis) return true;
  // Made before prepared replies (no schemaVersion 2 or later): analyse again. Version 2 lacks only
  // the topics, which "assess again" adds; opening such a ticket does not pay for a new analysis.
  if (!hasRequestsShape(analysis.details)) return true;
  return !fitsMails(analysis.messagesHash, messages);
}

/**
 * The sync analyses a ticket by itself only when it was opened in Puzzel from
 * `from` on (or, without an opening time, first seen by PrizeBern from then).
 * Older tickets are analysed when someone opens them.
 */
export function isAutoAnalyzed(ticket: { openedAt: Date | null; createdAt: Date }, from: Date): boolean {
  return (ticket.openedAt ?? ticket.createdAt).getTime() >= from.getTime();
}
