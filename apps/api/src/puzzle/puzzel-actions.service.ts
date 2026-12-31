import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import {
  PuzzelActionStatus,
  PuzzelActionType,
  PuzzelDraftStatus,
  type Prisma,
  type PermissionCode,
  type PuzzelAction,
  type UserRole,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  ActionFailedError,
  ActionUnknownError,
  appStatusFromName,
  canChangeTicket,
  emailsNewerThan,
  mayAct,
  statusChangedMeanwhile,
  statusName,
  writeSurelyNotDone,
  type ActionSettings,
  type ReplyPayload,
  type StatusPayload,
} from './puzzel-actions-logic';
import {
  ATTACHMENT_TTL_MS,
  AttachmentError,
  MAX_ATTACHMENTS_TOTAL_BYTES,
  checkUpload,
} from './puzzel-attachments';
import { FORWARD_STATUS, FORWARD_TO, buildForwardSend, isForwardPayload, wasForwarded, type ForwardPayload } from './puzzel-forward';
import type { PuzzelTimelineEmail } from './puzzel-http-parse';
import type { PuzzelHttpWriter, PuzzelTicketPage } from './puzzel-http-writer';
import { PuzzelDraftService } from './puzzel-draft.service';
import { PuzzelSessionService } from './puzzel-session.service';
import { PuzzelSyncService } from './puzzel-sync.service';
import { safeErrorText } from './puzzel-sync-logic';
import { buildKeyFormUpdate, buildReplySend, pickForwardUrl, replyTextToHtml, sameAddresses, type PuzzelDraft } from './puzzel-write-parse';

type Actor = { id: string; role: UserRole; effectivePermissions?: PermissionCode[] };
type ActionResult = Prisma.InputJsonObject;
type TicketRef = { id: string; reference: string };
type Upload = { originalname?: string; size?: number; buffer?: Buffer };
type AttachmentFile = { id: string; fileName: string; mimeType: string; data: Buffer };

/** Actions whose attachments must stay as they are. */
const HOLDS_ATTACHMENTS: PuzzelActionStatus[] = [
  PuzzelActionStatus.QUEUED,
  PuzzelActionStatus.RUNNING,
  PuzzelActionStatus.SUCCEEDED,
  PuzzelActionStatus.UNKNOWN,
];

const LEFTOVER_DRAFT = 'Ein leerer Antwort-Entwurf bleibt in Puzzel.';
const LEFTOVER_DRAFT_FILES = 'Ein Antwort-Entwurf (evtl. mit Anhängen) bleibt in Puzzel.';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Assign, status change, reply and forward, requested in PrizeBern and carried
 * out in Puzzel. Each request is a PuzzelAction row; a worker in this process runs
 * them one at a time through PuzzelSessionService.run, so they never overlap
 * with each other or with a sync step.
 *
 * Safety rules:
 * - Nothing reaches Puzzel unless an admin switched actions on.
 * - Before a status change or reply, the ticket must still look the way the
 *   user saw it (status, no newer emails); otherwise the action stops.
 * - A mail is sent only from a ticket that is ours: one nobody has is assigned
 *   to the team's account first, one that somebody else has is left alone.
 * - A reply whose outcome is unclear becomes UNKNOWN and is never sent again
 *   automatically. The same goes for a forward (stored as a REPLY too).
 *   Unclear is also a mail that Puzzel accepted but does not show in the ticket.
 * - A forward goes to FORWARD_TO only, once per mail.
 * - Logs carry ids and outcomes only, never email text or addresses.
 */
@Injectable()
export class PuzzelActionsService implements OnModuleInit {
  private readonly log = new Logger(PuzzelActionsService.name);
  private draining = false;
  private again = false;
  private retry?: NodeJS.Timeout;
  /** Start of the API: what was queued before it is not carried out. */
  private readonly startedAt = new Date();
  /** Pauses in ms. save: between tries to store an outcome; sentMail: between looks for the sent mail; shown: until Puzzel shows a taken ticket as ours; queue: after a database error. */
  private readonly waits = { save: [1_000, 3_000, 10_000, 30_000], sentMail: [1_500, 2_500], shown: [1_500, 2_500], queue: 5_000 };

  constructor(
    private readonly prisma: PrismaService,
    private readonly session: PuzzelSessionService,
    private readonly sync: PuzzelSyncService,
    private readonly drafts: PuzzelDraftService,
  ) {}

  async onModuleInit() {
    try {
      await this.closeCutOff();
    } catch (e) {
      this.tryLater(e);
    }
  }

  /**
   * Actions that were cut off, and what waited before a restart: nothing runs
   * late. Whatever surely sent nothing becomes FAILED, so its text and files can
   * be sent again. A mail counts as that only with the mark { sending: false }
   * (see drain and sendDraft); without one, e.g. from an older version, it may be out.
   */
  private async closeCutOff() {
    const finishedAt = new Date();
    const status = PuzzelActionStatus.RUNNING;
    await this.prisma.puzzelAction.updateMany({
      where: {
        OR: [
          { status: PuzzelActionStatus.QUEUED, createdAt: { lt: this.startedAt } },
          { status, type: { not: PuzzelActionType.REPLY } },
          { status, result: { path: ['sending'], equals: false } },
        ],
      },
      data: { status: PuzzelActionStatus.FAILED, finishedAt, error: 'Die Aktion wurde unterbrochen, es wurde nichts gesendet. Bitte noch einmal versuchen.' },
    });
    await this.prisma.puzzelAction.updateMany({
      where: { status },
      data: {
        status: PuzzelActionStatus.UNKNOWN,
        finishedAt,
        error: 'Das Senden wurde unterbrochen. Bitte in Puzzel prüfen, ob die E-Mail raus ist.',
      },
    });
  }

  // -------------------------------------------------------------------------
  // Settings
  // -------------------------------------------------------------------------

  async getSettings(): Promise<ActionSettings> {
    const row = await this.prisma.puzzelSettings.findUnique({ where: { id: 'default' } });
    return { actionsEnabled: row?.actionsEnabled ?? false };
  }

  async updateSettings(input: { actionsEnabled?: boolean }, userId: string) {
    await this.prisma.puzzelSettings.upsert({
      where: { id: 'default' },
      create: { id: 'default', actionsEnabled: input.actionsEnabled ?? false, updatedByUserId: userId },
      update: {
        ...(input.actionsEnabled !== undefined ? { actionsEnabled: input.actionsEnabled } : {}),
        updatedByUserId: userId,
      },
    });
    return this.getSettings();
  }

  /** What this user may do here, and the name their replies are signed with. */
  async permissionsFor(user: Actor & { name: string }) {
    const settings = await this.getSettings();
    return { enabled: settings.actionsEnabled, canAct: mayAct(settings, user), signatureName: user.name.trim() };
  }

  // -------------------------------------------------------------------------
  // Requests
  // -------------------------------------------------------------------------

  /** Queue an action. A second request with the same dedupeKey returns the first one. */
  async request(
    ticketId: string,
    user: Actor,
    type: PuzzelActionType,
    payload: Prisma.InputJsonObject,
    dedupeKey: string,
  ): Promise<PuzzelAction> {
    const existing = await this.prisma.puzzelAction.findUnique({ where: { dedupeKey } });
    if (existing) {
      if (existing.ticketId !== ticketId || existing.requestedByUserId !== user.id) {
        throw new ForbiddenException('Diese Anfrage gehört zu einer anderen Aktion');
      }
      return existing;
    }
    await this.assertMayChange(ticketId, user);
    const attachmentIds = type === PuzzelActionType.REPLY ? ((payload.attachmentIds as string[] | undefined) ?? []) : [];
    if (attachmentIds.length) await this.assertAttachmentsUsable(ticketId, attachmentIds);
    const draftId = type === PuzzelActionType.REPLY && typeof payload.draftId === 'string' ? payload.draftId : null;

    let action: PuzzelAction;
    try {
      action = await this.prisma.$transaction(async (tx) => {
        // Two people at the same moment: the second one waits here, and then finds the first one's action.
        await tx.$queryRaw`SELECT "id" FROM "PuzzelTicket" WHERE "id" = ${ticketId} FOR NO KEY UPDATE`;
        const busy = await tx.puzzelAction.findFirst({
          where: { ticketId, status: { in: [PuzzelActionStatus.QUEUED, PuzzelActionStatus.RUNNING] } },
        });
        if (busy) {
          // The same request sent twice at once: the first one won.
          if (busy.dedupeKey === dedupeKey && busy.requestedByUserId === user.id) return busy;
          throw new ForbiddenException('Für dieses Ticket läuft schon eine Aktion');
        }
        const created = await tx.puzzelAction.create({
          data: { ticketId, type, payload, dedupeKey, requestedByUserId: user.id },
        });
        if (attachmentIds.length) {
          const linked = await tx.puzzelAttachment.updateMany({
            where: {
              id: { in: attachmentIds },
              ticketId,
              data: { not: null },
              OR: [{ actionId: null }, { action: { status: PuzzelActionStatus.FAILED } }],
            },
            data: { actionId: created.id },
          });
          if (linked.count !== attachmentIds.length) throw new AttachmentError('Ein Anhang ist nicht mehr verfügbar. Bitte neu anhängen.');
        }
        if (draftId) {
          // The person who sends it is the one who checked it; their text is what went out.
          const draft = await tx.puzzelReplyDraft.findFirst({
            where: {
              id: draftId,
              ticketId,
              status: PuzzelDraftStatus.OPEN,
              OR: [{ sentActionId: null }, { sentAction: { status: PuzzelActionStatus.FAILED } }],
            },
            select: { text: true, aiText: true },
          });
          if (!draft) throw new AttachmentError('Der Entwurf wurde inzwischen geändert oder gesendet. Bitte die Seite neu laden.');
          const text = String(payload.text ?? '');
          await tx.puzzelReplyDraft.update({
            where: { id: draftId },
            data: {
              sentActionId: created.id,
              ...(text !== draft.text ? { text, ...(text !== draft.aiText ? { editedByUserId: user.id, editedAt: new Date() } : {}) } : {}),
            },
          });
        }
        return created;
      });
    } catch (e) {
      if (e instanceof AttachmentError) throw new BadRequestException(e.message);
      if (e instanceof ForbiddenException) throw e;
      // It may be stored all the same, when only the database's answer was lost.
      this.kick();
      // Double click raced past the lookup above.
      const raced = await this.prisma.puzzelAction.findUnique({ where: { dedupeKey } });
      if (raced) return raced;
      throw e;
    }
    this.log.log(`[Puzzel] Aktion ${action.id} (${type}) eingereiht`);
    this.kick();
    return action;
  }

  /** Queue forwarding the ticket's newest mail from outside, with the conversation, to FORWARD_TO; the ticket is resolved with it. */
  async requestForward(ticketId: string, user: Actor, seen: Pick<ForwardPayload, 'seenStatus' | 'seenEmailId'>, dedupeKey: string): Promise<PuzzelAction> {
    const mail = await this.prisma.puzzelTicketMessage.findFirst({
      where: { ticketId, direction: 'INBOUND' },
      orderBy: { puzzelEmailId: 'desc' },
      select: { puzzelEmailId: true },
    });
    if (!mail) throw new BadRequestException('Zu diesem Ticket ist noch keine E-Mail geladen');
    const earlier = await this.prisma.puzzelAction.findMany({
      where: { ticketId, type: PuzzelActionType.REPLY, dedupeKey: { not: dedupeKey } },
      select: { status: true, payload: true },
    });
    if (wasForwarded(earlier, mail.puzzelEmailId)) {
      throw new BadRequestException('Diese E-Mail wurde schon weitergeleitet, oder es ist unklar. Bitte in Puzzel prüfen.');
    }
    const payload: ForwardPayload = { forward: true, to: [FORWARD_TO], newStatus: FORWARD_STATUS, ...seen, emailId: mail.puzzelEmailId };
    return this.request(ticketId, user, PuzzelActionType.REPLY, payload, dedupeKey);
  }

  private async assertMayChange(ticketId: string, user: Actor) {
    const settings = await this.getSettings();
    if (!settings.actionsEnabled) throw new ForbiddenException('Aktionen in Puzzel sind ausgeschaltet');
    if (!mayAct(settings, user)) throw new ForbiddenException('Keine Berechtigung, Tickets in Puzzel zu ändern');
    const ticket = await this.prisma.puzzelTicket.findUnique({
      where: { id: ticketId },
      select: { status: true, team: { select: { syncEnabled: true } } },
    });
    if (!ticket) throw new NotFoundException('Puzzel-Ticket nicht gefunden');
    if (!ticket.team?.syncEnabled) throw new ForbiddenException('Das Team dieses Tickets ist nicht freigeschaltet');
    if (!canChangeTicket(ticket.status)) throw new ForbiddenException('Dieses Ticket kann nicht mehr geändert werden');
  }

  /** All files exist for this ticket, still have their content, are free, and are not too big together. */
  private async assertAttachmentsUsable(ticketId: string, ids: string[]) {
    const rows = await this.prisma.puzzelAttachment.findMany({
      where: { id: { in: ids }, ticketId, data: { not: null } },
      select: { id: true, size: true, action: { select: { status: true } } },
    });
    if (rows.length !== ids.length || rows.some((r) => r.action && HOLDS_ATTACHMENTS.includes(r.action.status))) {
      throw new BadRequestException('Ein Anhang ist nicht mehr verfügbar. Bitte neu anhängen.');
    }
    if (rows.reduce((sum, r) => sum + r.size, 0) > MAX_ATTACHMENTS_TOTAL_BYTES) {
      throw new BadRequestException('Die Anhänge sind zusammen größer als 20 MB');
    }
  }

  // -------------------------------------------------------------------------
  // Attachments
  // -------------------------------------------------------------------------

  /**
   * Store a file for a reply on this ticket. Only people who may act in Puzzel
   * can upload. toDraft: it belongs to the ticket's prepared reply (e.g. the
   * invoice attached by hand) and stays with it until that is sent.
   */
  async uploadAttachment(ticketId: string, user: Actor, file: Upload | undefined, toDraft = false) {
    await this.assertMayChange(ticketId, user);
    let checked: ReturnType<typeof checkUpload>;
    try {
      checked = checkUpload(file);
    } catch (e) {
      throw new BadRequestException(e instanceof AttachmentError ? e.message : 'Datei ungültig');
    }
    const open = await this.prisma.puzzelAttachment.count({
      where: { ticketId, uploadedByUserId: user.id, actionId: null, data: { not: null } },
    });
    if (open >= 20) throw new BadRequestException('Zu viele offene Anhänge für dieses Ticket');
    const draftId = toDraft ? await this.drafts.openDraftId(ticketId) : null;
    if (toDraft && !draftId) throw new BadRequestException('Für dieses Ticket gibt es keinen offenen Entwurf');
    const row = await this.prisma.puzzelAttachment.create({
      data: { ticketId, uploadedByUserId: user.id, draftId, ...checked },
      select: { id: true, fileName: true, mimeType: true, size: true, source: true, createdAt: true },
    });
    this.log.log(`[Puzzel] Anhang ${row.id} gespeichert (${row.mimeType}, ${row.size} Bytes)`);
    return row;
  }

  /** Remove a file that no reply uses (or only a failed one). Files of a prepared reply are shared by everyone who may act. */
  async deleteAttachment(id: string, user: Actor) {
    const row = await this.prisma.puzzelAttachment.findUnique({
      where: { id },
      select: { ticketId: true, uploadedByUserId: true, draftId: true, action: { select: { status: true } } },
    });
    if (!row) throw new NotFoundException('Anhang nicht gefunden');
    if (row.draftId) {
      await this.assertMayChange(row.ticketId, user);
    } else if (row.uploadedByUserId !== user.id && user.role !== 'ADMIN') {
      throw new ForbiddenException('Nur wer den Anhang hochgeladen hat, kann ihn entfernen');
    }
    if (row.action && HOLDS_ATTACHMENTS.includes(row.action.status)) {
      throw new BadRequestException('Dieser Anhang gehört zu einer gesendeten oder laufenden Antwort');
    }
    await this.prisma.puzzelAttachment.delete({ where: { id } });
    return { ok: true };
  }

  /**
   * Content is dropped after 24 h unless a reply is still waiting for it or an
   * open prepared reply holds it; unused uploads go entirely.
   */
  @Interval(60 * 60 * 1000)
  async cleanupAttachments() {
    try {
      const before = new Date(Date.now() - ATTACHMENT_TTL_MS);
      const notOnOpenDraft: Prisma.PuzzelAttachmentWhereInput = {
        OR: [{ draftId: null }, { draft: { status: { not: PuzzelDraftStatus.OPEN } } }],
      };
      const removed = await this.prisma.puzzelAttachment.deleteMany({
        where: { actionId: null, createdAt: { lt: before }, ...notOnOpenDraft },
      });
      const cleared = await this.prisma.puzzelAttachment.updateMany({
        where: {
          createdAt: { lt: before },
          data: { not: null },
          action: { status: { notIn: [PuzzelActionStatus.QUEUED, PuzzelActionStatus.RUNNING] } },
          // A failed send of an open draft can be tried again with the same files.
          NOT: { action: { status: PuzzelActionStatus.FAILED }, draft: { status: PuzzelDraftStatus.OPEN } },
        },
        data: { data: null },
      });
      if (removed.count || cleared.count) {
        this.log.log(`[Puzzel] Anhänge aufgeräumt: ${removed.count} gelöscht, ${cleared.count} Inhalte entfernt`);
      }
    } catch (e) {
      this.log.warn(`[Puzzel] Anhänge konnten nicht aufgeräumt werden: ${safeErrorText(e)}`);
    }
  }

  listForTicket(ticketId: string) {
    return this.prisma.puzzelAction.findMany({
      where: { ticketId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  // -------------------------------------------------------------------------
  // Worker
  // -------------------------------------------------------------------------

  private kick() {
    this.again = true;
    if (this.draining) return;
    this.draining = true;
    this.drain().catch((e) => this.tryLater(e));
  }

  private tryLater(e: unknown) {
    this.log.error(`[Puzzel] Aktionen angehalten, nächster Versuch gleich: ${safeErrorText(e)}`);
    clearTimeout(this.retry);
    this.retry = setTimeout(() => this.kick(), this.waits.queue).unref();
  }

  private async drain() {
    try {
      // Nothing runs at this point: what still says so could not store its outcome.
      await this.closeCutOff();
      while (this.again) {
        this.again = false;
        for (;;) {
          const next = await this.prisma.puzzelAction.findFirst({
            where: { status: PuzzelActionStatus.QUEUED },
            orderBy: { createdAt: 'asc' },
            include: { ticket: { select: { id: true, reference: true } } },
          });
          if (!next) break;
          const claimed = await this.prisma.puzzelAction.updateMany({
            where: { id: next.id, status: PuzzelActionStatus.QUEUED },
            data: { status: PuzzelActionStatus.RUNNING, startedAt: new Date(), result: { sending: false } },
          });
          if (!claimed.count) continue;
          await this.execute(next, next.ticket);
        }
      }
    } finally {
      this.draining = false;
    }
  }

  /** Throws only when the outcome could not be stored. */
  private async execute(action: PuzzelAction, ticket: TicketRef) {
    let result: ActionResult;
    try {
      result = await this.session.run((client) => this.carryOut(client, action, ticket));
    } catch (e) {
      const unknown = e instanceof ActionUnknownError;
      const details = e instanceof ActionFailedError && e.details ? e.details : null;
      await this.finish(action.id, unknown ? PuzzelActionStatus.UNKNOWN : PuzzelActionStatus.FAILED, details, safeErrorText(e, 600));
      // Not before: the session runs one job at a time.
      if (details?.newMails) await this.loadMails(action, ticket);
      return;
    }
    // Outside the try: what Puzzel has done is never stored as failed.
    await this.finish(action.id, PuzzelActionStatus.SUCCEEDED, result, null);
    await this.applyLocally(action, ticket, result);
  }

  private async finish(id: string, status: PuzzelActionStatus, result: ActionResult | null, error: string | null) {
    const data = { status, finishedAt: new Date(), error, ...(result ? { result } : {}) };
    for (let tries = 0; ; tries++) {
      try {
        await this.prisma.puzzelAction.updateMany({ where: { id }, data });
        break;
      } catch (e) {
        this.log.warn(`[Puzzel] Aktion ${id}: ${status} nicht gespeichert: ${safeErrorText(e)}`);
        if (tries >= this.waits.save.length) throw e;
        await sleep(this.waits.save[tries]);
      }
    }
    // Sent or maybe sent: the files are not needed again. After a clear failure they stay for a retry.
    if (status === PuzzelActionStatus.SUCCEEDED || status === PuzzelActionStatus.UNKNOWN) {
      await this.prisma.puzzelAttachment
        .updateMany({ where: { actionId: id, data: { not: null } }, data: { data: null } })
        .catch((e) => this.log.warn(`[Puzzel] Aktion ${id}: Anhänge nicht geleert: ${safeErrorText(e)}`));
    }
    this.log.log(`[Puzzel] Aktion ${id}: ${status}`);
  }

  private async carryOut(client: PuzzelHttpWriter, action: PuzzelAction, ticket: TicketRef): Promise<ActionResult> {
    switch (action.type) {
      case PuzzelActionType.ASSIGN:
        return (await this.assign(client, ticket.reference, await client.loadTicketPage(ticket.reference))).result;
      case PuzzelActionType.STATUS:
        return this.changeStatus(client, ticket, action.payload as unknown as StatusPayload);
      case PuzzelActionType.REPLY:
        return isForwardPayload(action.payload)
          ? this.forward(client, ticket, action.payload, action)
          : this.reply(client, ticket, action.payload as unknown as ReplyPayload, action);
      default:
        throw new ActionFailedError(`Unbekannte Aktion ${String(action.type)}`);
    }
  }

  /**
   * Send one key-form change, then read the ticket page again to see whether
   * it took effect. The read decides, also after an error on the write. `later`:
   * pauses in ms before looking again, when the change does not show yet.
   */
  private async writeAndConfirm(
    client: PuzzelHttpWriter,
    ref: string,
    body: string,
    applied: (page: PuzzelTicketPage) => boolean,
    later: number[] = [],
  ) {
    let writeError: unknown = null;
    let answer: unknown;
    try {
      answer = await client.updateTicket(ref, body);
    } catch (e) {
      if (writeSurelyNotDone(e)) throw new ActionFailedError(`Puzzel hat die Änderung abgelehnt (${safeErrorText(e)})`);
      writeError = e;
    }
    let after: PuzzelTicketPage;
    try {
      after = await client.loadTicketPage(ref);
      for (const wait of later) {
        if (applied(after)) break;
        await sleep(wait);
        after = await client.loadTicketPage(ref);
      }
    } catch (e) {
      throw new ActionUnknownError(`Änderung gesendet, aber nicht bestätigt (${safeErrorText(writeError ?? e)})`);
    }
    if (!applied(after)) {
      // Field names only: the answer itself is about a guest.
      if (!writeError) this.log.warn(`[Puzzel] Ticket ${ref}: Änderung ohne Wirkung; Antwort mit ${Object.keys(Object(answer)).slice(0, 12).join(', ') || typeof answer}`);
      throw writeError
        ? new ActionFailedError(`Puzzel hat die Änderung nicht übernommen (${safeErrorText(writeError)})`)
        : new ActionFailedError('Puzzel hat die Änderung nicht übernommen');
    }
    if (writeError) {
      // Done, but the answer looked wrong: keep it visible so the client can be fixed.
      this.log.warn(`[Puzzel] Ticket ${ref}: Antwort auf die Änderung unklar (${safeErrorText(writeError)}), Nachlesen bestätigt sie`);
    }
    return { page: after, confirmedAfterError: Boolean(writeError) };
  }

  /**
   * Assign the ticket to the team's account, like Puzzel's own button "Assign To
   * Me". Done when the page names the account, or when it now offers a reply or
   * a forward and did not before.
   */
  private async assign(client: PuzzelHttpWriter, ref: string, page: PuzzelTicketPage) {
    const own = page.form.ownUserId;
    if (!own) throw new ActionFailedError('Die Puzzel-Benutzer-ID des Kontos wurde nicht gefunden');
    const nameOn = ({ form }: PuzzelTicketPage) => form.userLabels[own] ?? null;
    if (page.form.userId === own) return { page, result: { puzzelUserId: own, assignedName: nameOn(page), already: true } satisfies ActionResult };
    const answerable = (p: PuzzelTicketPage) => p.channelIds.length + p.forwardUrls.length > 0;
    const isOurs = (p: PuzzelTicketPage) => p.form.userId === own || (answerable(p) && !answerable(page));
    const w = await this.writeAndConfirm(client, ref, buildKeyFormUpdate(page.form, { userId: own }), isOurs, this.waits.shown);
    const assignedName = nameOn(w.page) ?? nameOn(page);
    return { page: w.page, result: { puzzelUserId: own, assignedName, ...(w.confirmedAfterError ? { confirmedAfterError: true } : {}) } satisfies ActionResult };
  }

  private async changeStatus(client: PuzzelHttpWriter, ticket: TicketRef, payload: StatusPayload): Promise<ActionResult> {
    const ref = ticket.reference;
    const target = statusName(payload.status);
    const { form } = await client.loadTicketPage(ref);
    if (form.status === target) return { status: payload.status, already: true };
    if (statusChangedMeanwhile(form.status, payload.seenStatus)) {
      await this.keepStatus(ticket, form.status);
      throw new ActionFailedError(`Der Status wurde in Puzzel inzwischen geändert (jetzt „${form.status}“). Bitte neu laden.`);
    }
    const w = await this.writeAndConfirm(client, ref, buildKeyFormUpdate(form, { status: target }), (p) => p.form.status === target);
    return { status: payload.status, ...(w.confirmedAfterError ? { confirmedAfterError: true } : {}) };
  }

  /** The action stops because Puzzel shows another status: store it, so the ticket shows it once it is loaded again. */
  private async keepStatus(ticket: TicketRef, formStatus: string) {
    const status = appStatusFromName(formStatus);
    if (!status) return;
    await this.prisma.puzzelTicket
      .update({ where: { id: ticket.id }, data: { status } })
      .catch((e) => this.log.warn(`[Puzzel] Ticket ${ticket.reference}: Status nicht gespeichert: ${safeErrorText(e)}`));
  }

  /**
   * Before a mail is opened: who signs it, the ticket must still look the way
   * that person saw it, and Puzzel must offer the reply or forward. `since`: the
   * newest mail before ours, to find ours afterwards.
   */
  private async readyToSend(client: PuzzelHttpWriter, ticket: TicketRef, action: PuzzelAction, offered: (page: PuzzelTicketPage) => boolean) {
    const { seenStatus, seenEmailId } = action.payload as unknown as Pick<ReplyPayload, 'seenStatus' | 'seenEmailId'>;
    // One Puzzel account for everyone: the signature names the PrizeBern user who sends.
    const signer = await this.prisma.user.findUnique({ where: { id: action.requestedByUserId }, select: { name: true } });
    const signedAs = signer?.name.trim() ?? '';
    if (!signedAs) throw new ActionFailedError('Kein Name für die Signatur gefunden. Nicht gesendet.');
    const newer = async () => emailsNewerThan(await client.readTimelineEmails(ticket.reference), seenEmailId);
    const newMails = () => new ActionFailedError('In Puzzel gibt es neue E-Mails zu diesem Ticket. Nicht gesendet; bitte neu laden und noch einmal prüfen.', { newMails: true });
    const unseen = await newer();
    // The page last: taking the ticket writes back what it shows.
    const page = await client.loadTicketPage(ticket.reference);
    if (statusChangedMeanwhile(page.form.status, seenStatus)) {
      await this.keepStatus(ticket, page.form.status);
      throw new ActionFailedError(`Der Status wurde in Puzzel inzwischen geändert (jetzt „${page.form.status}“). Nicht gesendet.`);
    }
    if (unseen.length) throw newMails();
    if (offered(page) || page.form.userId === page.form.ownUserId) return { signedAs, page, since: seenEmailId };

    const taken = await this.takeFirst(client, ticket, page, action, offered);
    // Taking it was a step of its own: the guest may have written meanwhile, or Puzzel may have sent an automatic mail.
    const meanwhile = await newer();
    if (meanwhile.some((m) => m.direction === 'inbound')) throw newMails();
    return { signedAs, page: taken, since: Math.max(seenEmailId ?? 0, ...meanwhile.map((m) => Number(m.emailId))) };
  }

  /**
   * Puzzel offers no reply and no forward until a ticket is assigned to the
   * account that answers. A ticket nobody has is taken here, as a person does by
   * hand in Puzzel. One that somebody else has is left with them: taking that
   * over is a click of its own ("Übernehmen"). The page may not name that person
   * (a user it does not list reads like nobody), so the ticket list counts too.
   */
  private async takeFirst(client: PuzzelHttpWriter, ticket: TicketRef, before: PuzzelTicketPage, action: PuzzelAction, offered: (page: PuzzelTicketPage) => boolean) {
    const { userId, ownUserId, userLabels, status } = before.form;
    const listed = await this.prisma.puzzelTicket.findUnique({ where: { id: ticket.id }, select: { assignedPuzzelUserId: true, assignedName: true } });
    const holder = userId || String(listed?.assignedPuzzelUserId ?? listed?.assignedName ?? '');
    if (holder && holder !== ownUserId) {
      const name = userLabels[holder] || listed?.assignedName || 'jemand anderem';
      throw new ActionFailedError(
        `Das Ticket ist in Puzzel ${name} zugewiesen. Nicht gesendet. Bitte auf der Ticketseite zuerst auf «Übernehmen» klicken und es dann noch einmal versuchen.`,
      );
    }
    let taken: Awaited<ReturnType<PuzzelActionsService['assign']>>;
    try {
      taken = await this.assign(client, ticket.reference, before);
    } catch (e) {
      // Also when it is not clear whether Puzzel did it: no mail was opened yet, so nothing is unclear about the mail.
      const reason = safeErrorText(e);
      this.log.warn(`[Puzzel] Ticket ${ticket.reference}: nicht übernommen: ${reason}`);
      throw new ActionFailedError(
        'Das Ticket konnte in Puzzel nicht übernommen werden. Die E-Mail ist nicht raus. Bitte noch einmal versuchen. Klappt es wieder nicht: in Puzzel auf «Assign To Me» klicken und es hier noch einmal versuchen.',
        { reason },
      );
    }
    await this.keepTaken(ticket, taken.result, action);
    let { page } = taken;
    for (const wait of this.waits.shown) {
      if (offered(page)) break;
      await sleep(wait);
      page = await client.loadTicketPage(ticket.reference);
    }
    if (page.form.status !== status) await this.keepStatus(ticket, page.form.status);
    return page;
  }

  /** Puzzel does not offer what we need: keep what it shows instead, without personal data, so that the reason can be found. */
  private notOffered(ref: string, { form, draftLinks }: PuzzelTicketPage, message: string) {
    const holder = !form.userId ? 'nobody' : form.userId === form.ownUserId ? 'own account' : 'somebody else';
    this.log.warn(`[Puzzel] Ticket ${ref}: nicht angeboten; ${form.status}, ${holder}; Seite: ${draftLinks.join(' | ') || 'nichts zum Antworten'}`);
    return new ActionFailedError(message, { holder, offered: draftLinks });
  }

  /** Taken on the way to a send: shown on the ticket like a click on "Übernehmen", right before the send. */
  private async keepTaken(ticket: TicketRef, result: ActionResult, { requestedByUserId, createdAt }: PuzzelAction) {
    try {
      await this.keepAssignee(ticket.id, result);
      const now = new Date();
      await this.prisma.puzzelAction.create({
        data: {
          ticketId: ticket.id,
          type: PuzzelActionType.ASSIGN,
          status: PuzzelActionStatus.SUCCEEDED,
          requestedByUserId,
          payload: {},
          result,
          createdAt: new Date(createdAt.getTime() - 1),
          startedAt: now,
          finishedAt: now,
        },
      });
    } catch (e) {
      this.log.warn(`[Puzzel] Ticket ${ticket.reference}: Übernahme nicht gespeichert: ${safeErrorText(e)}`);
    }
  }

  private async keepAssignee(ticketId: string, { puzzelUserId, assignedName }: ActionResult) {
    await this.prisma.puzzelTicket.update({
      where: { id: ticketId },
      data: { assignedPuzzelUserId: Number(puzzelUserId) || null, ...(typeof assignedName === 'string' ? { assignedName } : {}) },
    });
  }

  private async reply(client: PuzzelHttpWriter, ticket: TicketRef, payload: ReplyPayload, action: PuzzelAction): Promise<ActionResult> {
    const ref = ticket.reference;
    const attachments = await this.attachmentsFor(action.id, payload.attachmentIds ?? []);
    const { signedAs, page, since } = await this.readyToSend(client, ticket, action, (p) => p.channelIds.length > 0);
    const { channelIds } = page;
    if (channelIds.length !== 1) {
      const why = channelIds.length ? 'Puzzel bietet mehrere Antwort-Kanäle an.' : 'Kein Antwort-Kanal gefunden.';
      throw this.notOffered(ref, page, `${why} Nicht gesendet. Bitte das Ticket in Puzzel öffnen und dort antworten.`);
    }

    // From here on a draft exists in Puzzel.
    const draft = await client.openReplyDraft(ref, channelIds[0]);
    if (!sameAddresses(draft.to, payload.to) || !sameAddresses(draft.cc, payload.cc) || draft.bcc.length) {
      throw new ActionFailedError(
        `Die Empfänger in Puzzel weichen ab (An: ${draft.to.join(', ') || '–'}; CC: ${draft.cc.join(', ') || '–'}; BCC: ${draft.bcc.join(', ') || '–'}). Nicht gesendet. ${LEFTOVER_DRAFT}`,
        { recipientMismatch: true, puzzelTo: draft.to, puzzelCc: draft.cc, puzzelBcc: draft.bcc },
      );
    }
    if (attachments.length && !draft.attachUrl) {
      throw new ActionFailedError(`Der Puzzel-Entwurf bietet keine Anhänge an. Nicht gesendet. ${LEFTOVER_DRAFT}`);
    }
    const puzzelAttachmentIds: string[] = [];
    for (const file of attachments) {
      try {
        puzzelAttachmentIds.push(await client.attachToDraft(draft, file));
      } catch (e) {
        throw new ActionFailedError(
          `Anhang „${file.fileName}“ konnte nicht in Puzzel hochgeladen werden (${safeErrorText(e)}). Nicht gesendet. ${LEFTOVER_DRAFT_FILES}`,
        );
      }
    }
    const leftover = attachments.length ? LEFTOVER_DRAFT_FILES : LEFTOVER_DRAFT;
    const emailId = draft.sendUrl.split('/').pop() ?? '';
    const body = buildReplySend(draft, replyTextToHtml(payload.text), statusName(payload.newStatus), signedAs);
    return this.sendDraft(client, ref, action, draft, body, { emailId, newStatus: payload.newStatus, signedAs, attachments: attachments.length }, leftover, since);
  }

  /**
   * Forward the ticket's mail with the rest of the conversation to FORWARD_TO
   * and resolve the ticket. Puzzel's forward draft has no recipient of its own;
   * if it has one, it is not the draft we meant and nothing is sent.
   */
  private async forward(client: PuzzelHttpWriter, ticket: TicketRef, payload: ForwardPayload, action: PuzzelAction): Promise<ActionResult> {
    const ref = ticket.reference;
    const { messages, messagesComplete } = await this.prisma.puzzelTicket.findUniqueOrThrow({
      where: { id: ticket.id },
      select: {
        messagesComplete: true,
        messages: {
          orderBy: { puzzelEmailId: 'desc' },
          select: { puzzelEmailId: true, fromName: true, fromAddress: true, sentAtText: true, subject: true, bodyText: true, attachmentCount: true },
        },
      },
    });
    const mail = messages.find((m) => m.puzzelEmailId === payload.emailId);
    if (!mail) throw new ActionFailedError('Die E-Mail fehlt hier. Bitte die E-Mails neu laden. Nicht weitergeleitet.');
    const { signedAs, page, since } = await this.readyToSend(client, ticket, action, (p) => p.forwardUrls.length > 0);
    const url = pickForwardUrl(page.forwardUrls, payload.emailId);
    if (!url) throw this.notOffered(ref, page, 'Puzzel bietet das Weiterleiten hier nicht eindeutig an. Nicht weitergeleitet. Bitte das Ticket in Puzzel öffnen und dort weiterleiten.');

    // From here on a draft exists in Puzzel.
    const draft = await client.openForwardDraft(ref, url);
    const others = [...draft.to, ...draft.cc, ...draft.bcc].filter((address) => !payload.to.includes(address));
    if (others.length) {
      throw new ActionFailedError(`Puzzel hat beim Weiterleiten schon andere Empfänger eingetragen (${others.join(', ')}). Nicht weitergeleitet. ${LEFTOVER_DRAFT}`);
    }
    const emailId = draft.sendUrl.split('/').pop() ?? '';
    const conversation = { mail, others: messages.filter((m) => m !== mail), complete: messagesComplete };
    const body = buildForwardSend(draft, conversation, payload, statusName(payload.newStatus), signedAs);
    const done = await this.sendDraft(client, ref, action, draft, body, { emailId, newStatus: payload.newStatus, signedAs, forwardedTo: payload.to.join(', ') }, LEFTOVER_DRAFT, since);
    await this.makeSureOfStatus(client, ref, payload.newStatus);
    return done;
  }

  /** The mail is out. Did Puzzel set the status with it? If not, set it now. */
  private async makeSureOfStatus(client: PuzzelHttpWriter, ref: string, status: ForwardPayload['newStatus']) {
    const target = statusName(status);
    let form: PuzzelTicketPage['form'];
    try {
      form = (await client.loadTicketPage(ref)).form;
    } catch (e) {
      // Puzzel accepted mail and status in one request; the next sync shows the status anyway.
      this.log.warn(`[Puzzel] Ticket ${ref}: Status nach dem Weiterleiten nicht nachgelesen (${safeErrorText(e)})`);
      return;
    }
    if (form.status === target) return;
    try {
      await this.writeAndConfirm(client, ref, buildKeyFormUpdate(form, { status: target }), (p) => p.form.status === target);
    } catch (e) {
      throw new ActionUnknownError(`Weitergeleitet, aber der Status ist noch nicht gesetzt (${safeErrorText(e)}). Bitte den Status von Hand ändern, nicht noch einmal weiterleiten.`);
    }
  }

  /** Send an open draft. Whatever Puzzel answers, unless it refuses: the timeline decides whether the mail went out. */
  private async sendDraft(
    client: PuzzelHttpWriter,
    ref: string,
    action: PuzzelAction,
    draft: PuzzelDraft,
    body: string,
    done: ActionResult & { emailId: string },
    leftover: string,
    since: number | null,
  ): Promise<ActionResult> {
    // For closeCutOff: from here on the mail may be out. It says nothing once the action is finished.
    try {
      await this.prisma.puzzelAction.update({ where: { id: action.id }, data: { result: { sending: true } } });
    } catch (e) {
      this.log.warn(`[Puzzel] Aktion ${action.id}: vor dem Senden angehalten: ${safeErrorText(e)}`);
      throw new ActionFailedError(`Die Datenbank hat nicht geantwortet. Nicht gesendet, bitte noch einmal versuchen. ${leftover}`);
    }
    try {
      await client.sendReply(draft, body);
    } catch (e) {
      if (writeSurelyNotDone(e)) {
        throw new ActionFailedError(`Puzzel hat das Senden abgelehnt (${safeErrorText(e)}). Nicht gesendet. ${leftover}`);
      }
      if (await this.findSent(client, ref, (x) => x.emailId === done.emailId)) {
        this.log.warn(`[Puzzel] Ticket ${ref}: Antwort auf das Senden unklar (${safeErrorText(e)}), E-Mail im Verlauf gefunden`);
        return { ...done, confirmedAfterError: true };
      }
      throw new ActionUnknownError(
        `Unklar, ob die E-Mail gesendet wurde (${safeErrorText(e)}). Bitte in Puzzel prüfen; sie wird nicht automatisch erneut gesendet.`,
      );
    }
    // Puzzel may answer 2xx with a script that only shows an error.
    if ((await this.findSent(client, ref, (x) => x.emailId === done.emailId || emailsNewerThan([x], since).length > 0)) === false) {
      throw new ActionUnknownError(
        'Puzzel hat die E-Mail angenommen, zeigt sie im Ticket aber nicht an. Bitte in Puzzel prüfen, ob sie raus ist; sie wird nicht automatisch erneut gesendet.',
      );
    }
    return done;
  }

  /** Does the ticket show the mail as sent? It may take Puzzel a moment. Null when the timeline could not be read. */
  private async findSent(client: PuzzelHttpWriter, ref: string, isIt: (mail: PuzzelTimelineEmail) => boolean): Promise<boolean | null> {
    let read = false;
    for (const wait of [0, ...this.waits.sentMail]) {
      if (wait) await sleep(wait);
      try {
        const mails = await client.readTimelineEmails(ref);
        if (mails.some((x) => x.direction === 'outbound' && isIt(x))) return true;
        read = true;
      } catch (e) {
        // Not again: with an expired session every try would be a new login.
        this.log.warn(`[Puzzel] Ticket ${ref}: Verlauf nach dem Senden nicht gelesen: ${safeErrorText(e)}`);
        break;
      }
    }
    return read ? false : null;
  }

  /** The reply's files with content, in the order the user attached them. */
  private async attachmentsFor(actionId: string, ids: string[]): Promise<AttachmentFile[]> {
    if (!ids.length) return [];
    const rows = await this.prisma.puzzelAttachment.findMany({
      where: { id: { in: ids }, actionId },
      select: { id: true, fileName: true, mimeType: true, data: true },
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const files = ids.map((id) => byId.get(id));
    if (files.some((f) => !f?.data)) throw new ActionFailedError('Ein Anhang ist nicht mehr verfügbar. Nicht gesendet.');
    return files.map((f) => ({ id: f!.id, fileName: f!.fileName, mimeType: f!.mimeType, data: Buffer.from(f!.data!) }));
  }

  /** Mirror a successful action in the Puzzel tables; the next sync confirms it. */
  private async applyLocally(action: PuzzelAction, ticket: TicketRef, result: ActionResult) {
    try {
      if (action.type === PuzzelActionType.ASSIGN) {
        await this.keepAssignee(ticket.id, result);
      } else {
        const status = appStatusFromName(String(result.status ?? result.newStatus ?? '').toLowerCase());
        if (status) await this.prisma.puzzelTicket.update({ where: { id: ticket.id }, data: { status } });
      }
    } catch (e) {
      this.log.warn(`[Puzzel] Aktion ${action.id}: lokale Aktualisierung fehlgeschlagen: ${safeErrorText(e)}`);
    }
    if (action.type === PuzzelActionType.REPLY) await this.loadMails(action, ticket);
  }

  private async loadMails(action: PuzzelAction, ticket: TicketRef) {
    await this.sync
      .loadTicketMessages(ticket.id)
      .catch((e) => this.log.warn(`[Puzzel] Aktion ${action.id}: E-Mails nicht geladen: ${safeErrorText(e)}`));
  }
}
