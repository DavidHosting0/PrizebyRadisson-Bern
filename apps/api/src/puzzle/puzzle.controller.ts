import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PermissionCode, PuzzelActionType } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import {
  ActionInputError,
  parseDedupeKey,
  parseReplyPayload,
  parseStatusPayload,
} from './puzzel-actions-logic';
import { PuzzelActionsService } from './puzzel-actions.service';
import { MAX_ATTACHMENT_BYTES } from './puzzel-attachments';
import { PuzzelDraftService, withoutReservations, type DraftView } from './puzzel-draft.service';
import { REPLY_NOT_KEPT } from './puzzel-reply.service';
import { parseForwardRequest } from './puzzel-forward';
import { PuzzelSessionService } from './puzzel-session.service';
import { PuzzelSyncService } from './puzzel-sync.service';
import { safeErrorText } from './puzzel-sync-logic';
import { PuzzleService, type PuzzelTicketBucket, type ReservationChange, type TicketViewOptions } from './puzzle.service';

const BUCKETS: PuzzelTicketBucket[] = ['active', 'closed', 'other', 'all'];

type ActionBody = Record<string, unknown> | undefined;

/** Deciding about a reservation: handle tickets, and see reservations. */
const DECIDE_RESERVATION = [PermissionCode.PUZZEL_TICKETS_READ, PermissionCode.PUZZEL_TICKETS_WRITE, PermissionCode.RESERVATIONS_READ];

const viewFor = (user: AuthenticatedUser): TicketViewOptions => ({
  reservationDetails: user.effectivePermissions.includes(PermissionCode.RESERVATIONS_READ),
  decideReservations: DECIDE_RESERVATION.every((p) => user.effectivePermissions.includes(p)),
});

/** The draft as this person may see it, like in GET tickets/:id. */
const draftFor = (user: AuthenticatedUser, draft: DraftView | null) => (draft && !viewFor(user).reservationDetails ? withoutReservations(draft) : draft);

/** Turn an invalid action request into a 400 with its German message. */
function checked<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ActionInputError) throw new BadRequestException(e.message);
    throw e;
  }
}

@Controller('puzzle')
export class PuzzleController {
  constructor(
    private readonly puzzle: PuzzleService,
    private readonly sync: PuzzelSyncService,
    private readonly session: PuzzelSessionService,
    private readonly actions: PuzzelActionsService,
    private readonly drafts: PuzzelDraftService,
  ) {}

  @Get('overview')
  @RequirePermissions(PermissionCode.PUZZEL_ACCESS)
  async overview(@CurrentUser() user: AuthenticatedUser) {
    const [overview, permissions] = await Promise.all([this.puzzle.overview(user), this.actions.permissionsFor(user)]);
    return { ...overview, permissions };
  }

  /** Replies on their way, sent today, and not sent; the page shows it above the list. */
  @Get('outbox')
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ)
  outbox(@CurrentUser() user: AuthenticatedUser) {
    return this.puzzle.outbox(user);
  }

  @Get('tickets')
  @RequirePermissions(PermissionCode.PUZZEL_ACCESS)
  tickets(
    @Query('bucket') bucket: string | undefined,
    @Query('teamId') teamId: string | undefined,
    @Query('category') category: string | undefined,
    @Query('q') q: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const b = BUCKETS.includes(bucket as PuzzelTicketBucket) ? (bucket as PuzzelTicketBucket) : 'active';
    return this.puzzle.listTickets({ bucket: b, teamId: teamId || undefined, category, q: q?.slice(0, 200) }, user);
  }

  @Get('tickets/:id')
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ)
  async ticket(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertTicketAccess(id, user);
    const [ticket, permissions] = await Promise.all([this.puzzle.getTicket(id, viewFor(user)), this.actions.permissionsFor(user)]);
    return { ...ticket, permissions };
  }

  /** Other tickets of the same guest, sender or reservation (stored tickets only, nothing is read from Puzzel). */
  @Get('tickets/:id/related')
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ)
  async relatedTickets(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertTicketAccess(id, user);
    return this.puzzle.relatedTickets(id, user, viewFor(user));
  }

  // --- Actions in Puzzel (queued; the result shows in the ticket's action list) ---

  @Post('tickets/:id/assign-to-me')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_WRITE)
  async assign(@Param('id') id: string, @Body() body: ActionBody, @CurrentUser() user: AuthenticatedUser) {
    const key = checked(() => parseDedupeKey(body?.dedupeKey));
    await this.puzzle.assertTicketAccess(id, user);
    return this.actions.request(id, user, PuzzelActionType.ASSIGN, {}, key);
  }

  @Post('tickets/:id/status')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_WRITE)
  async setStatus(@Param('id') id: string, @Body() body: ActionBody, @CurrentUser() user: AuthenticatedUser) {
    const key = checked(() => parseDedupeKey(body?.dedupeKey));
    const payload = checked(() => parseStatusPayload(body ?? {}));
    await this.puzzle.assertTicketAccess(id, user);
    return this.actions.request(id, user, PuzzelActionType.STATUS, payload, key);
  }

  @Post('tickets/:id/reply')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_WRITE)
  async reply(@Param('id') id: string, @Body() body: ActionBody, @CurrentUser() user: AuthenticatedUser) {
    const key = checked(() => parseDedupeKey(body?.dedupeKey));
    const payload = checked(() => parseReplyPayload(body ?? {}));
    await this.puzzle.assertTicketAccess(id, user);
    return this.actions.request(id, user, PuzzelActionType.REPLY, payload, key);
  }

  /** Forward the ticket with its conversation to the hotel's general mailbox and resolve it. Only on a person's click; where it goes is fixed (FORWARD_TO). */
  @Post('tickets/:id/forward')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_WRITE)
  async forward(@Param('id') id: string, @Body() body: ActionBody, @CurrentUser() user: AuthenticatedUser) {
    const key = checked(() => parseDedupeKey(body?.dedupeKey));
    const seen = checked(() => parseForwardRequest(body ?? {}));
    await this.puzzle.assertTicketAccess(id, user);
    return this.actions.requestForward(id, user, seen, key);
  }

  /**
   * A file for a reply on this ticket (multipart field "file"); sent with the
   * reply's attachmentIds. ?draft=1: it belongs to the prepared reply.
   */
  @Post('tickets/:id/attachments')
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_WRITE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_ATTACHMENT_BYTES, files: 1, fields: 0 } }))
  async uploadAttachment(
    @Param('id') id: string,
    @Query('draft') draft: string | undefined,
    @UploadedFile() file: { originalname?: string; size?: number; buffer?: Buffer } | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.puzzle.assertTicketAccess(id, user);
    return this.actions.uploadAttachment(id, user, file, draft === '1');
  }

  // --- Prepared reply (stays in PrizeBern; sending is the reply above with its draftId) ---

  @Patch('tickets/:id/draft')
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_WRITE)
  async updateDraft(@Param('id') id: string, @Body() body: ActionBody, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertTicketAccess(id, user);
    return draftFor(user, await this.drafts.updateText(id, user.id, body?.text));
  }

  @Post('tickets/:id/draft/discard')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_WRITE)
  async discardDraft(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertTicketAccess(id, user);
    return draftFor(user, await this.drafts.discard(id, user.id));
  }

  /** Analyse the ticket again and write a new draft, also over changes made by staff. */
  @Post('tickets/:id/draft/regenerate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_WRITE)
  async regenerateDraft(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertTicketAccess(id, user);
    const analysis = await this.puzzle.analyzeTicket(id, { forceDraft: true });
    const draft = await this.drafts.view(id, analysis.messagesHash);
    // Never an empty answer: the page could not read it.
    if (!draft) throw new ConflictException(REPLY_NOT_KEPT);
    return draftFor(user, draft);
  }

  /** Run the invoice step again (after a failure, or once EMMA is connected). */
  @Post('tickets/:id/draft/invoice')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_WRITE)
  async retryDraftInvoice(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertTicketAccess(id, user);
    return draftFor(user, await this.puzzle.retryInvoice(id));
  }

  @Delete('attachments/:id')
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_WRITE)
  async deleteAttachment(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertAttachmentAccess(id, user);
    return this.actions.deleteAttachment(id, user);
  }

  @Get('tickets/:id/actions')
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ)
  async ticketActions(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertTicketAccess(id, user);
    return this.puzzle.listActions(id);
  }

  @Get('action-settings')
  @RequirePermissions(PermissionCode.SETTINGS_WRITE)
  actionSettings() {
    return this.actions.getSettings();
  }

  @Patch('action-settings')
  @RequirePermissions(PermissionCode.SETTINGS_WRITE)
  updateActionSettings(@Body() body: ActionBody, @CurrentUser() user: AuthenticatedUser) {
    // Who may act is the PUZZEL_TICKETS_WRITE permission (Admin → Roles); here only the switch.
    const enabled = body?.actionsEnabled;
    if (enabled !== undefined && typeof enabled !== 'boolean') throw new BadRequestException('actionsEnabled muss true/false sein');
    return this.actions.updateSettings({ actionsEnabled: enabled as boolean | undefined }, user.id);
  }

  /** Reload this ticket's emails from Puzzel (read-only). */
  @Post('tickets/:id/refresh')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ)
  async refresh(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertTicketAccess(id, user);
    // Same shape as GET tickets/:id: the page replaces its ticket with this answer.
    const [ticket, permissions] = await Promise.all([this.puzzle.refreshTicket(id, viewFor(user)), this.actions.permissionsFor(user)]);
    return { ...ticket, permissions };
  }

  /** Look for the ticket's reservations again in the stored EMMA reservations (read-only). Same answer as GET tickets/:id. */
  @Post('tickets/:id/reservation-search')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ)
  async searchReservations(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertTicketAccess(id, user);
    const [ticket, permissions] = await Promise.all([this.puzzle.searchReservations(id, viewFor(user)), this.actions.permissionsFor(user)]);
    return { ...ticket, permissions };
  }

  // --- Which reservation it is, said by a person (stays in PrizeBern). Same answer as GET tickets/:id. ---

  /** "This is the right one", for one or more requests of the mail: { reservations: [{ requestIndex, reservationId }] }. Prepares the reply and its invoices. */
  @Post('tickets/:id/reservation/confirm')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(...DECIDE_RESERVATION)
  confirmReservation(@Param('id') id: string, @Body() body: ActionBody, @CurrentUser() user: AuthenticatedUser) {
    return this.decideReservation(id, user, { confirm: body?.reservations });
  }

  /** "Not this one": { requestIndex, reservationId }. The search looks for another one. */
  @Post('tickets/:id/reservation/reject')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(...DECIDE_RESERVATION)
  rejectReservation(@Param('id') id: string, @Body() body: ActionBody, @CurrentUser() user: AuthenticatedUser) {
    return this.decideReservation(id, user, { reject: body });
  }

  /** Take back what was said about a reservation. */
  @Delete('tickets/:id/reservation/:reservationId')
  @RequirePermissions(...DECIDE_RESERVATION)
  undoReservation(@Param('id') id: string, @Param('reservationId') reservationId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.decideReservation(id, user, { undo: reservationId });
  }

  private async decideReservation(id: string, user: AuthenticatedUser, change: ReservationChange) {
    await this.puzzle.assertTicketAccess(id, user);
    const [ticket, permissions] = await Promise.all([this.puzzle.decideReservation(id, user.id, change, viewFor(user)), this.actions.permissionsFor(user)]);
    return { ...ticket, permissions };
  }

  /**
   * Analyse the ticket now. ?ifDue=1 (the page, when a ticket is opened): only
   * if there is no analysis yet or it no longer fits the emails.
   */
  @Post('tickets/:id/analysis')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ)
  async analyze(@Param('id') id: string, @Query('ifDue') ifDue: string | undefined, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertTicketAccess(id, user);
    return ifDue === '1' ? this.puzzle.ensureAnalysis(id) : this.puzzle.analyzeTicket(id);
  }

  @Get('messages/:id/html')
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ)
  async messageHtml(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertMessageAccess(id, user);
    return this.puzzle.messageHtml(id);
  }

  @Post('sync')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions(PermissionCode.SETTINGS_WRITE)
  startSync(@CurrentUser() user: AuthenticatedUser) {
    return this.sync.startSync('manual', user?.id);
  }

  @Get('sync-runs')
  @RequirePermissions(PermissionCode.SETTINGS_READ)
  syncRuns() {
    return this.puzzle.listRuns();
  }

  /** How often the reservation search was right, judged by what people confirmed. Numbers only. */
  @Get('search-quality')
  @RequirePermissions(PermissionCode.SETTINGS_READ)
  searchQuality() {
    return this.puzzle.searchQuality();
  }

  @Patch('teams/:id')
  @RequirePermissions(PermissionCode.SETTINGS_WRITE)
  setTeam(@Param('id') id: string, @Body() body: { syncEnabled?: unknown }) {
    if (typeof body?.syncEnabled !== 'boolean') throw new BadRequestException('syncEnabled (true/false) fehlt');
    return this.puzzle.setTeamSync(id, body.syncEnabled);
  }

  /** Log in with the stored credentials now, also during a pause after failed logins. */
  @Post('connection/test')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.SETTINGS_WRITE)
  async testConnection() {
    try {
      return { ok: true, session: await this.session.testConnection() };
    } catch (e) {
      return { ok: false, error: safeErrorText(e), session: await this.session.getState() };
    }
  }
}
