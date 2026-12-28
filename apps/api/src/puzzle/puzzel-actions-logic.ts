/**
 * Pure rules for Puzzel actions (assign, status, reply): input checks, who may
 * act, and what an error during a write means. No database, no network.
 */
import { PermissionCode, PuzzelTicketStatus, UserRole } from '@prisma/client';
import { PuzzelHttpError, PuzzelSessionExpiredError } from './puzzel-http-client';
import { AttachmentError, parseAttachmentIds } from './puzzel-attachments';
import { STATUS_NAME_FOR, type PuzzelStatusName } from './puzzel-write-parse';

/** Statuses an action can set, and the statuses a ticket must have to be changed at all. */
export const SETTABLE_STATUSES = ['OPEN', 'PENDING', 'ON_HOLD', 'RESOLVED'] as const;
export type SettableStatus = (typeof SETTABLE_STATUSES)[number];

export const MAX_REPLY_CHARS = 20_000;
export const MAX_RECIPIENTS = 10;

/** Definitely not done; safe to try again. `details` is stored as the action's result. */
export class ActionFailedError extends Error {
  constructor(
    message: string,
    readonly details?: Record<string, string[] | string | boolean>,
  ) {
    super(message);
  }
}
/** Maybe done, maybe not. A reply in this state is never sent again automatically. */
export class ActionUnknownError extends Error {}

export type AssignPayload = Record<string, never>;
export type StatusPayload = { status: SettableStatus; seenStatus: PuzzelTicketStatus };
export type ReplyPayload = {
  text: string;
  to: string[];
  cc: string[];
  newStatus: SettableStatus;
  seenStatus: PuzzelTicketStatus;
  /** Highest Puzzel email id the user had on screen. */
  seenEmailId: number | null;
  /** PuzzelAttachment ids, uploaded beforehand. */
  attachmentIds: string[];
  /** The prepared reply this text comes from, if any. */
  draftId?: string;
};

export class ActionInputError extends Error {}

const isSettable = (v: unknown): v is SettableStatus => SETTABLE_STATUSES.includes(v as SettableStatus);
export const isTicketStatus = (v: unknown): v is PuzzelTicketStatus =>
  Object.values(PuzzelTicketStatus).includes(v as PuzzelTicketStatus);

export function parseDedupeKey(raw: unknown): string {
  if (typeof raw !== 'string' || !/^[A-Za-z0-9_-]{8,80}$/.test(raw)) {
    throw new ActionInputError('dedupeKey fehlt oder ist ungültig');
  }
  return raw;
}

export function parseStatusPayload(body: Record<string, unknown>): StatusPayload {
  if (!isSettable(body.status)) throw new ActionInputError('Ungültiger Status');
  if (!isTicketStatus(body.seenStatus)) throw new ActionInputError('seenStatus fehlt');
  return { status: body.status, seenStatus: body.seenStatus };
}

const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

function parseAddressList(raw: unknown, field: string): string[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new ActionInputError(`${field} muss eine Liste sein`);
  const list = raw.map((v) => (typeof v === 'string' ? v.trim().toLowerCase() : ''));
  if (list.some((v) => !EMAIL_RE.test(v))) throw new ActionInputError(`${field} enthält eine ungültige Adresse`);
  if (list.length > MAX_RECIPIENTS) throw new ActionInputError(`${field}: zu viele Empfänger`);
  return [...new Set(list)];
}

export function parseReplyPayload(body: Record<string, unknown>): ReplyPayload {
  const text = typeof body.text === 'string' ? body.text.replace(/\r\n?/g, '\n').trim() : '';
  if (!text) throw new ActionInputError('Der Antworttext ist leer');
  if (text.length > MAX_REPLY_CHARS) throw new ActionInputError('Der Antworttext ist zu lang');
  const to = parseAddressList(body.to, 'to');
  if (!to.length) throw new ActionInputError('Kein Empfänger');
  const cc = parseAddressList(body.cc, 'cc');
  if (!isSettable(body.newStatus)) throw new ActionInputError('Ungültiger Status nach dem Senden');
  if (!isTicketStatus(body.seenStatus)) throw new ActionInputError('seenStatus fehlt');
  const seen = body.seenEmailId;
  if (seen !== null && seen !== undefined && !(Number.isInteger(seen) && (seen as number) > 0)) {
    throw new ActionInputError('seenEmailId ist ungültig');
  }
  let attachmentIds: string[];
  try {
    attachmentIds = parseAttachmentIds(body.attachmentIds);
  } catch (e) {
    throw new ActionInputError(e instanceof AttachmentError ? e.message : 'attachmentIds ist ungültig');
  }
  const draftId = body.draftId;
  if (draftId !== undefined && draftId !== null && !(typeof draftId === 'string' && /^[a-z0-9]{20,40}$/.test(draftId))) {
    throw new ActionInputError('draftId ist ungültig');
  }
  return {
    text,
    to,
    cc,
    newStatus: body.newStatus,
    seenStatus: body.seenStatus,
    seenEmailId: (seen as number | null | undefined) ?? null,
    attachmentIds,
    ...(typeof draftId === 'string' ? { draftId } : {}),
  };
}

/** Only tickets in one of these statuses can be changed from PrizeBern. */
export function canChangeTicket(status: PuzzelTicketStatus): boolean {
  return isSettable(status);
}

export type ActionSettings = { actionsEnabled: boolean };

/** Admins and users with the "handle Puzzel tickets" permission may act, and only while actions are switched on. */
export function mayAct(settings: ActionSettings, user: { role: UserRole; effectivePermissions?: PermissionCode[] }): boolean {
  if (!settings.actionsEnabled) return false;
  return user.role === UserRole.ADMIN || (user.effectivePermissions ?? []).includes(PermissionCode.PUZZEL_TICKETS_WRITE);
}

export function statusName(status: SettableStatus): PuzzelStatusName {
  return STATUS_NAME_FOR[status];
}

const APP_STATUS_BY_NAME: Record<string, SettableStatus> = {
  open: 'OPEN',
  pending: 'PENDING',
  on_hold: 'ON_HOLD',
  resolved: 'RESOLVED',
};

export function appStatusFromName(name: string): SettableStatus | null {
  return APP_STATUS_BY_NAME[name] ?? null;
}

/** The ticket form must still show the status the user saw; otherwise someone changed it meanwhile. */
export function statusChangedMeanwhile(formStatus: string, seen: PuzzelTicketStatus): boolean {
  if (!isSettable(seen)) return true;
  return formStatus !== STATUS_NAME_FOR[seen];
}

/** Emails on the timeline that the user did not have on screen. */
export function emailsNewerThan<T extends { emailId: string }>(emails: T[], seenEmailId: number | null): T[] {
  return emails.filter((e) => Number(e.emailId) > (seenEmailId ?? 0));
}

/**
 * A write that failed this way was not carried out by Puzzel: the session had
 * expired (redirect, 401, 422 CSRF) or Puzzel refused it with a 4xx status.
 * Anything else (timeout, network, 5xx) may have been carried out.
 */
export function writeSurelyNotDone(e: unknown): boolean {
  if (e instanceof PuzzelSessionExpiredError) return true;
  return e instanceof PuzzelHttpError && e.status >= 400 && e.status < 500;
}
