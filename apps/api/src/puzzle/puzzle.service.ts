import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PermissionCode, PuzzelActionType, PuzzelSyncRunStatus, PuzzelTicketCategory, PuzzelTicketStatus, type Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { PuzzelAiService } from './puzzel-ai.service';
import { PuzzelDraftService, withoutReservations } from './puzzel-draft.service';
import { hideReservationDetails, normalizeAnalysisDetails, reservationLookup } from './puzzel-guest-request';
import {
  hotelLabel,
  isHomeTeam,
  mayOpenTeamTicket,
  maySwitchHotel,
  visibleTeams,
  type HotelUser,
} from './puzzel-hotels';
import { openQuestions } from './puzzel-reply';
import { PuzzelReplyService } from './puzzel-reply.service';
import type { DecisionChange } from './puzzel-reservation-decision';
import { PuzzelReservationDecisionService } from './puzzel-reservation-decision.service';
import { PuzzelReservationSearchService, ReservationSearchUnavailableError } from './puzzel-reservation-search.service';
import { PuzzelSessionService } from './puzzel-session.service';
import { PuzzelSyncService } from './puzzel-sync.service';
import { PuzzelTicketFinderService } from './puzzel-ticket-finder.service';
import { RELATED_REASONS, listReservationStatus, relatedKeys, searchWords } from './puzzel-ticket-search';
import { PuzzelTicketHotelService } from './puzzel-ticket-hotel.service';
import { emailBody, type EmailBody } from './puzzel-email-body';
import { outboxOf, type Outbox } from './puzzel-outbox';
import { FORWARD_TO, isForForwarding, isForwardDue, isForwardable } from './puzzel-forward';
import { ACTIVE_TICKET_STATUSES, CLOSED_TICKET_STATUSES, analysisDue, readPuzzelConfig, safeErrorText, startOfDayIn } from './puzzel-sync-logic';

/** Formatted bodies kept between polls of an open ticket page. */
const BODY_CACHE_MAX = 500;

export type PuzzelTicketBucket = 'active' | 'closed' | 'other' | 'all';

/** What the person may see of a ticket beyond the ticket itself. */
export type TicketViewOptions = {
  /** May see which reservation the search found (permission RESERVATIONS_READ). */
  reservationDetails: boolean;
  /** May say which reservation is the right one. */
  decideReservations?: boolean;
};

/** Untrusted values from the page; checked by PuzzelReservationDecisionService. */
export type ReservationChange = { confirm: unknown } | { reject: unknown } | { undo: string };

export type PuzzelTicketListQuery = {
  bucket?: PuzzelTicketBucket;
  teamId?: string;
  category?: string;
  q?: string;
};

const BUCKET_STATUSES: Record<Exclude<PuzzelTicketBucket, 'all'>, PuzzelTicketStatus[]> = {
  active: ACTIVE_TICKET_STATUSES,
  closed: CLOSED_TICKET_STATUSES,
  other: [PuzzelTicketStatus.ERROR, PuzzelTicketStatus.UNKNOWN],
};

const LIST_LIMIT = 500;
/** Replies older than this are no longer reported as not sent. */
const OUTBOX_DAYS = 7;
/** No sync has worked for this many intervals: the list says so. */
const LATE_AFTER_INTERVALS = 4;
/** An answer the page can wait for before a proxy gives up on the request (nginx: 60 s). */
const ANSWER_WITHIN_MS = 40_000;
const RELATED_LIMIT = 30;

const may = (user: HotelUser, code: PermissionCode): boolean => (user.effectivePermissions ?? []).includes(code);

const OTHER_HOTEL = 'Dieses Ticket gehört zu einem anderen Hotel. Dafür fehlt dir die Berechtigung «Hotel wechseln».';

type BucketCounts = Record<Exclude<PuzzelTicketBucket, 'all'>, number>;

function bucketCounts(byStatus: Partial<Record<PuzzelTicketStatus, number>>): BucketCounts {
  const sum = (statuses: PuzzelTicketStatus[]) => statuses.reduce((n, s) => n + (byStatus[s] ?? 0), 0);
  return { active: sum(BUCKET_STATUSES.active), closed: sum(BUCKET_STATUSES.closed), other: sum(BUCKET_STATUSES.other) };
}

/** Read side for the Puzzel pages: tickets, details, status. */
@Injectable()
export class PuzzleService {
  private readonly log = new Logger(PuzzleService.name);
  private readonly config = readPuzzelConfig();
  private readonly bodyCache = new Map<string, EmailBody>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly session: PuzzelSessionService,
    private readonly sync: PuzzelSyncService,
    private readonly ai: PuzzelAiService,
    private readonly drafts: PuzzelDraftService,
    private readonly reservations: PuzzelReservationSearchService,
    private readonly replies: PuzzelReplyService,
    private readonly finder: PuzzelTicketFinderService,
    private readonly decisions: PuzzelReservationDecisionService,
    private readonly hotels: PuzzelTicketHotelService,
  ) {}

  async overview(user: HotelUser) {
    const canSwitch = maySwitchHotel(user);
    const mayManage = may(user, PermissionCode.SETTINGS_WRITE) || may(user, PermissionCode.SETTINGS_READ);
    const [teams, lastRuns, lastSuccess, counts, loginMeta, sessionState, aiConfigured] = await Promise.all([
      this.prisma.puzzelTeam.findMany({ orderBy: { name: 'asc' } }),
      // No error text: the list is open to people who may not see more than that it failed.
      this.prisma.puzzelSyncRun.findMany({
        orderBy: { startedAt: 'desc' },
        take: 1,
        select: { id: true, trigger: true, status: true, startedAt: true, finishedAt: true, ticketsSeen: true, ticketsUpdated: true, messagesLoaded: true, ...(mayManage ? { error: true } : {}) },
      }),
      this.prisma.puzzelSyncRun.findFirst({
        where: { status: PuzzelSyncRunStatus.SUCCEEDED },
        orderBy: { startedAt: 'desc' },
        select: { finishedAt: true },
      }),
      this.prisma.puzzelTicket.groupBy({
        by: ['teamId', 'status'],
        where: { team: { syncEnabled: true } },
        _count: { _all: true },
      }),
      this.settings.getPuzzelLoginMeta(),
      this.session.getState(),
      this.ai.isConfigured(),
    ]);
    // One hotel per switched-on team this user may see; the page switches between them.
    const visible = visibleTeams(teams, this.config.defaultTeamName, canSwitch);
    const hotels = visible.map((t) => {
      const byStatus: Partial<Record<PuzzelTicketStatus, number>> = {};
      for (const c of counts) if (c.teamId === t.id) byStatus[c.status] = c._count._all;
      return {
        teamId: t.id,
        puzzelId: t.puzzelId,
        label: hotelLabel(t.name),
        home: isHomeTeam(t.name, this.config.defaultTeamName),
        counts: bucketCounts(byStatus),
      };
    });
    const total = (b: keyof BucketCounts) => hotels.reduce((n, h) => n + h.counts[b], 0);
    return {
      teams: teams.map((t) => ({ id: t.id, puzzelId: t.puzzelId, name: t.name, syncEnabled: t.syncEnabled })),
      /** All hotels this user sees together. */
      counts: { active: total('active'), closed: total('closed'), other: total('other') },
      hotels,
      canSwitchHotel: canSwitch,
      lastRun: lastRuns[0] ?? null,
      lastSuccessAt: lastSuccess?.finishedAt ?? null,
      /** The list is not kept current: switched off, or no sync has worked for a while. */
      stale: !this.config.autoSync
        ? ('off' as const)
        : lastSuccess?.finishedAt && Date.now() - lastSuccess.finishedAt.getTime() > LATE_AFTER_INTERVALS * this.config.syncMinutes * 60_000
          ? ('late' as const)
          : null,
      syncRunning: this.sync.isRunning,
      login: loginMeta,
      session: sessionState,
      aiConfigured,
      /** The AI refuses every request (key, credit, limit): no new replies until an admin has looked. */
      aiStopped: this.sync.aiStopped,
      settings: {
        autoSync: this.config.autoSync,
        syncMinutes: this.config.syncMinutes,
        timeZone: this.config.timeZone,
        closedDays: this.config.closedDays,
      },
    };
  }

  /** The replies of the last days: on their way, sent today, or not sent. */
  async outbox(user: HotelUser): Promise<Outbox> {
    const teamId = { in: await this.visibleTeamIds(user) };
    const newest = await this.prisma.puzzelAction.findMany({
      where: { type: PuzzelActionType.REPLY, createdAt: { gte: new Date(Date.now() - OUTBOX_DAYS * 24 * 3600_000) }, ticket: { teamId } },
      orderBy: { createdAt: 'desc' },
      distinct: ['ticketId'],
      select: {
        status: true,
        payload: true,
        error: true,
        createdAt: true,
        finishedAt: true,
        ticket: {
          select: {
            id: true,
            reference: true,
            subject: true,
            status: true,
            messages: { where: { direction: 'OUTBOUND' }, orderBy: { puzzelEmailId: 'desc' }, take: 1, select: { sentAt: true } },
          },
        },
      },
    });
    return outboxOf(newest, startOfDayIn(this.config.timeZone, new Date()));
  }

  /** The hotels (teams) whose tickets this user sees, home hotel first. */
  private async visibleTeamIds(user: HotelUser): Promise<string[]> {
    const teams = await this.prisma.puzzelTeam.findMany({
      where: { syncEnabled: true },
      select: { id: true, name: true, syncEnabled: true },
    });
    return visibleTeams(teams, this.config.defaultTeamName, maySwitchHotel(user)).map((t) => t.id);
  }

  /**
   * One hotel's tickets: the team chosen with teamId, or else the first hotel
   * this user sees (Bern). A hotel the user may not see is refused.
   * A search needs every word; the reservation that was found counts only for
   * people who may see reservations.
   */
  async listTickets(query: PuzzelTicketListQuery, user: HotelUser) {
    const visibleIds = await this.visibleTeamIds(user);
    if (query.teamId && !visibleIds.includes(query.teamId)) {
      throw new ForbiddenException('Dieses Hotel ist für dich in Puzzel nicht freigeschaltet');
    }
    const teamIds = query.teamId ? [query.teamId] : visibleIds.slice(0, 1);
    const bucket = query.bucket ?? 'active';
    const statuses = bucket === 'all' ? null : (BUCKET_STATUSES[bucket] ?? BUCKET_STATUSES.active);
    const where: Prisma.PuzzelTicketWhereInput = { teamId: { in: teamIds }, ...(statuses ? { status: { in: statuses } } : {}) };
    if (query.category && (Object.values(PuzzelTicketCategory) as string[]).includes(query.category)) {
      where.analysis = { category: query.category as PuzzelTicketCategory };
    }
    const words = searchWords(query.q ?? '');
    if (words.length) {
      const withReservation = may(user, PermissionCode.RESERVATIONS_READ);
      where.id = { in: await this.finder.search(words, { teamIds, statuses, withReservation, limit: LIST_LIMIT }) };
    }
    const rows = await this.prisma.puzzelTicket.findMany({
      where,
      orderBy: [{ lastActivityAt: { sort: 'desc', nulls: 'last' } }, { reference: 'desc' }],
      take: LIST_LIMIT,
      select: {
        id: true,
        reference: true,
        subject: true,
        status: true,
        priority: true,
        channel: true,
        fromText: true,
        assignedName: true,
        tags: true,
        unread: true,
        slaOverdue: true,
        respondBy: true,
        resolveBy: true,
        openedAt: true,
        lastActivityAt: true,
        lastInboundAt: true,
        messagesLoadedAt: true,
        team: { select: { id: true, name: true } },
        analysis: { select: { category: true, summary: true, details: true, updatedAt: true } },
        _count: { select: { messages: true } },
      },
    });
    const drafts = await this.drafts.statesFor(rows.map((r) => r.id));
    const forwards = await this.forwardsDue(rows);
    // The summary retells the emails, so it is for people who may open them.
    const mayOpen = may(user, PermissionCode.PUZZEL_TICKETS_READ);
    return rows.map((r) => {
      const details = r.analysis ? normalizeAnalysisDetails(r.analysis.details) : null;
      return {
        ...r,
        // Only what the list shows. What the guest wrote and which reservation was found needs more rights
        // than the list does; both come with the ticket itself (getTicket).
        analysis:
          r.analysis && details
            ? {
                ...r.analysis,
                summary: mayOpen ? r.analysis.summary : null,
                details: { topics: details.topics, urgency: details.urgency },
                reservationStatus: listReservationStatus(details.reservationSearch),
                /** Not about an invoice: to be forwarded, not answered. */
                forward: forwards.has(r.id),
              }
            : null,
        draftState: drafts.get(r.id) ?? null,
      };
    });
  }

  /** Which tickets of the list are to be forwarded. Only those that may be need their mails and actions. */
  private async forwardsDue(rows: { id: string; status: PuzzelTicketStatus; analysis: { category: PuzzelTicketCategory; details: Prisma.JsonValue } | null }[]): Promise<Set<string>> {
    const maybe = rows.flatMap((r) => {
      const details = r.analysis && ACTIVE_TICKET_STATUSES.includes(r.status) ? normalizeAnalysisDetails(r.analysis.details) : null;
      return r.analysis && details && isForForwarding(r.analysis.category, details) ? [{ id: r.id, category: r.analysis.category, details }] : [];
    });
    if (!maybe.length) return new Set();
    const where = { ticketId: { in: maybe.map((m) => m.id) } };
    const [mails, actions] = await Promise.all([
      this.prisma.puzzelTicketMessage.findMany({ where, select: { ticketId: true, puzzelEmailId: true, direction: true, sentAt: true } }),
      this.prisma.puzzelAction.findMany({ where, select: { ticketId: true, status: true, payload: true } }),
    ]);
    const of = <T extends { ticketId: string }>(all: T[], id: string) => all.filter((x) => x.ticketId === id);
    return new Set(maybe.filter((m) => isForwardDue(m.category, m.details, of(mails, m.id), of(actions, m.id))).map((m) => m.id));
  }

  /**
   * Other tickets of the same guest, sender or reservation, in the hotels this
   * user sees. "Same reservation found" is told only to people who may see
   * reservations, and only within a hotel: two hotels can have the same number.
   */
  async relatedTickets(id: string, user: HotelUser, view: TicketViewOptions) {
    const ticket = await this.prisma.puzzelTicket.findUnique({
      where: { id },
      select: {
        teamId: true,
        messages: { where: { direction: 'INBOUND' }, select: { fromAddress: true } },
        analysis: { select: { details: true } },
      },
    });
    if (!ticket) throw new NotFoundException('Puzzel-Ticket nicht gefunden');
    const keys = relatedKeys(
      ticket.analysis ? normalizeAnalysisDetails(ticket.analysis.details) : null,
      ticket.messages.map((m) => m.fromAddress),
    );
    if (!view.reservationDetails) keys.reservationIds = [];
    const reasons = await this.finder.relatedReasons(keys);
    reasons.delete(id);
    if (!reasons.size) return [];
    const rows = await this.prisma.puzzelTicket.findMany({
      where: { id: { in: [...reasons.keys()] }, teamId: { in: await this.visibleTeamIds(user) } },
      orderBy: [{ lastActivityAt: { sort: 'desc', nulls: 'last' } }, { reference: 'desc' }],
      select: { id: true, reference: true, subject: true, status: true, openedAt: true, lastActivityAt: true, team: { select: { id: true, name: true } } },
    });
    for (const r of rows) if (r.team?.id !== ticket.teamId) reasons.set(r.id, reasons.get(r.id)!.filter((x) => x !== 'reservation'));
    const strongest = (r: { id: string }) => RELATED_REASONS.indexOf(reasons.get(r.id)![0]);
    return rows
      .filter((r) => reasons.get(r.id)!.length > 0)
      .sort((a, b) => strongest(a) - strongest(b))
      .slice(0, RELATED_LIMIT)
      .map(({ team, ...r }) => ({
        ...r,
        /** Set only when it is another hotel's ticket. */
        hotel: team && team.id !== ticket.teamId ? hotelLabel(team.name) : null,
        reasons: reasons.get(r.id)!,
      }));
  }

  // --- Hotel access: another hotel's tickets need the hotel switch ---

  private assertTeamAccess(teamName: string | null | undefined, user: HotelUser) {
    if (!mayOpenTeamTicket(teamName, this.config.defaultTeamName, maySwitchHotel(user))) {
      throw new ForbiddenException(OTHER_HOTEL);
    }
  }

  async assertTicketAccess(ticketId: string, user: HotelUser) {
    const ticket = await this.prisma.puzzelTicket.findUnique({
      where: { id: ticketId },
      select: { team: { select: { name: true } } },
    });
    if (!ticket) throw new NotFoundException('Puzzel-Ticket nicht gefunden');
    this.assertTeamAccess(ticket.team?.name, user);
  }

  async assertMessageAccess(messageId: string, user: HotelUser) {
    const msg = await this.prisma.puzzelTicketMessage.findUnique({
      where: { id: messageId },
      select: { ticket: { select: { team: { select: { name: true } } } } },
    });
    if (!msg) throw new NotFoundException('E-Mail nicht gefunden');
    this.assertTeamAccess(msg.ticket.team?.name, user);
  }

  async assertAttachmentAccess(attachmentId: string, user: HotelUser) {
    const row = await this.prisma.puzzelAttachment.findUnique({
      where: { id: attachmentId },
      select: { ticket: { select: { team: { select: { name: true } } } } },
    });
    if (!row) throw new NotFoundException('Anhang nicht gefunden');
    this.assertTeamAccess(row.ticket.team?.name, user);
  }

  async getTicket(id: string, view: TicketViewOptions) {
    const ticket = await this.prisma.puzzelTicket.findUnique({
      where: { id },
      include: {
        team: { select: { id: true, name: true } },
        messages: { orderBy: { puzzelEmailId: 'asc' } },
        analysis: true,
      },
    });
    if (!ticket) throw new NotFoundException('Puzzel-Ticket nicht gefunden');
    const details = ticket.analysis ? normalizeAnalysisDetails(ticket.analysis.details) : null;
    const draft = await this.drafts.view(id, ticket.analysis?.messagesHash ?? null);
    const actions = await this.listActions(id);
    const forwards = !!ticket.analysis && !!details && isForwardDue(ticket.analysis.category, details, ticket.messages, actions);
    // What is forwarded gets no reply, so none is waited for.
    const waitsForEmma = !forwards && (await this.replies.waitsForEmma(ticket));
    const forwardable = ACTIVE_TICKET_STATUSES.includes(ticket.status) && isForwardable(ticket.messages, actions);
    return {
      ...ticket,
      analysis: ticket.analysis && details
        ? {
            ...ticket.analysis,
            details: {
              ...details,
              // Only for writing the reply; it names reservations.
              platformInvoices: undefined,
              invoiceGaps: undefined,
              // Changes with the search: what is found need not be asked for.
              // Nor what EMMA may still find.
              missingInfo: waitsForEmma && !draft ? details.missingInfo : openQuestions(details),
              // How to find each reservation, best first (the page lists them; EMMA will use them).
              requests: details.requests.map((r) => ({ ...r, lookup: reservationLookup(r.reservation) })),
              reservationSearch:
                details.reservationSearch && !view.reservationDetails
                  ? hideReservationDetails(details.reservationSearch)
                  : details.reservationSearch,
            },
          }
        : null,
      // Which reservations the invoices came from: only for people who may see reservations.
      draft: draft && !view.reservationDetails ? withoutReservations(draft) : draft,
      /** The reservations are searched in the EMMA of the ticket's hotel; without a sign-in for it there is no search. */
      reservationSearch: {
        available: !!(await this.hotels.ofTeam(ticket.team)),
        /** The hotel's EMMA sign-in was stopped: nothing comes by itself until an admin has tested it. */
        waitsForAdmin: await this.hotels.waitsForAdmin(ticket.team),
        detailsHidden: !view.reservationDetails,
        canDecide: view.decideReservations ?? false,
        /** After the reservation is confirmed, its invoices are fetched and attached. */
        fetchesInvoices: await this.drafts.invoicesComeAlone(id),
        /** What people decided about the ticket's reservations. */
        ...(view.reservationDetails ? await this.decisions.view(id) : { confirmed: [], rejected: [] }),
      },
      /** No analysis yet, not for these emails, or its reply is missing: the page asks for it when it opens the ticket. */
      analysisDue: analysisDue(ticket.analysis, ticket.messages) || (await this.replies.isDue(id)),
      /** The AI is reading it right now, for this person or another one. */
      analysisRunning: this.sync.isAnalyzing(id),
      /** EMMA has not said yet whether it knows the reservations; the reply is written after that. */
      waitsForEmma,
      // The raw HTML stays on the server; the page gets it only for "show original".
      messages: ticket.messages.map(({ bodyHtml, ...m }) => ({ ...m, body: this.formattedBody(m.id, m.updatedAt, bodyHtml, m.bodyText) })),
      actions,
      /** Forward the ticket with its conversation and resolve it. suggested: it is not for billing. Null when it cannot be forwarded (again). */
      forward: forwardable ? { to: FORWARD_TO, suggested: forwards } : null,
      ticketUrl: `${this.config.baseUrl}/tickets/${encodeURIComponent(ticket.reference)}`,
      /** Puzzel shows newer activity than the stored emails. */
      messagesStale: ticket.messagesFingerprint !== ticket.listFingerprint,
    };
  }

  private formattedBody(id: string, updatedAt: Date, html: string | null, text: string): EmailBody {
    const key = `${id}:${updatedAt.getTime()}`;
    const hit = this.bodyCache.get(key);
    if (hit) return hit;
    const body = emailBody(html, text);
    if (this.bodyCache.size >= BODY_CACHE_MAX) this.bodyCache.delete(this.bodyCache.keys().next().value as string);
    this.bodyCache.set(key, body);
    return body;
  }

  /** Reload the emails of one ticket from Puzzel (read-only). */
  async refreshTicket(id: string, view: TicketViewOptions) {
    const exists = await this.prisma.puzzelTicket.count({ where: { id } });
    if (!exists) throw new NotFoundException('Puzzel-Ticket nicht gefunden');
    await this.sync.loadTicketMessages(id);
    return this.getTicket(id, view);
  }

  /**
   * Search the ticket's reservations again (read-only) and return the ticket.
   * If the prepared reply asks for details that are known now, it is written again.
   */
  async searchReservations(id: string, view: TicketViewOptions) {
    const exists = await this.prisma.puzzelTicket.count({ where: { id } });
    if (!exists) throw new NotFoundException('Puzzel-Ticket nicht gefunden');
    try {
      await this.reservations.searchTicket(id);
    } catch (e) {
      if (e instanceof ReservationSearchUnavailableError) throw new BadRequestException(e.message);
      throw e;
    }
    // The search result counts even when the AI cannot write now; the sync catches up.
    await this.replies.update(id).catch((e) => this.log.warn(`[Puzzel] Antwort nach der Suche nicht vorbereitet: ${safeErrorText(e)}`));
    return this.getTicket(id, view);
  }

  /**
   * A person says which reservation the ticket is about, that one is wrong, or
   * takes that back. Then everything that follows from it: the search result,
   * the reply if it still asks for the details, and the invoices. Returns the
   * ticket. Nothing is written to Puzzel or EMMA, and nothing is sent.
   */
  async decideReservation(id: string, userId: string, change: ReservationChange, view: TicketViewOptions) {
    let decided: DecisionChange;
    if ('confirm' in change) decided = await this.decisions.confirm(id, userId, change.confirm);
    else if ('reject' in change) decided = await this.decisions.reject(id, userId, change.reject);
    else decided = await this.decisions.undo(id, change.undo);
    await this.reservations.searchTicket(id, { decided });
    const invoices = this.drafts.invoiceReader(id);
    await this.replies.update(id, { invoices }).catch((e) => this.log.warn(`[Puzzel] Antwort nach der Bestätigung nicht vorbereitet: ${safeErrorText(e)}`));
    await this.drafts.reservationsDecided(id, invoices);
    return this.getTicket(id, view);
  }

  /** Run the invoice step of the prepared reply again. */
  async retryInvoice(id: string) {
    const invoices = this.drafts.invoiceReader(id);
    // The hotel system may answer only now: the reply has to fit to who sends the invoice.
    const rewritten = await this.replies.update(id, { invoices }).catch((e) => {
      this.log.warn(`[Puzzel] Antwort vor dem Holen der Rechnung nicht geprüft: ${safeErrorText(e)}`);
      return false;
    });
    // A new draft has already run the step; what it found must be seen before a second try.
    return (rewritten && (await this.drafts.view(id, null))) || this.drafts.retryInvoice(id, invoices);
  }

  searchQuality() {
    return this.decisions.quality();
  }

  async analyzeTicket(id: string, opts: { forceDraft?: boolean } = {}) {
    const exists = await this.prisma.puzzelTicket.count({ where: { id } });
    if (!exists) throw new NotFoundException('Puzzel-Ticket nicht gefunden');
    return this.sync.analyzeTicket(id, opts);
  }

  /**
   * Analyse an opened ticket only if it has no fitting analysis yet. When it
   * takes long (AI, search in EMMA, reply), the answer comes before it is done
   * and the page asks again: a proxy in between would cut the request off.
   */
  async ensureAnalysis(id: string): Promise<{ analyzed: boolean; running?: true }> {
    const exists = await this.prisma.puzzelTicket.count({ where: { id } });
    if (!exists) throw new NotFoundException('Puzzel-Ticket nicht gefunden');
    const job = this.sync.ensureAnalysis(id);
    let timer: NodeJS.Timeout | undefined;
    const slow = new Promise<{ analyzed: true; running: true }>((resolve) => {
      timer = setTimeout(() => resolve({ analyzed: true, running: true }), ANSWER_WITHIN_MS);
    });
    try {
      return await Promise.race([job, slow]);
    } finally {
      clearTimeout(timer);
      job.catch((e) => this.log.warn(`[Puzzel] Ticket ${id}: Auswertung beim Öffnen fehlgeschlagen: ${safeErrorText(e)}`));
    }
  }

  /** Original HTML of one email, for the sandboxed "show original" view. */
  async messageHtml(id: string) {
    const msg = await this.prisma.puzzelTicketMessage.findUnique({
      where: { id },
      select: { id: true, bodyHtml: true },
    });
    if (!msg) throw new NotFoundException('E-Mail nicht gefunden');
    return { id: msg.id, html: msg.bodyHtml ?? '' };
  }

  /** The ticket's latest actions, with the name of the app user who asked for each. */
  async listActions(ticketId: string) {
    const actions = await this.prisma.puzzelAction.findMany({
      where: { ticketId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    const ids = [...new Set(actions.map((a) => a.requestedByUserId))];
    const users = ids.length
      ? await this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })
      : [];
    const names = new Map(users.map((u) => [u.id, u.name]));
    return actions.map((a) => ({ ...a, requestedByName: names.get(a.requestedByUserId) ?? null }));
  }

  listRuns() {
    return this.prisma.puzzelSyncRun.findMany({ orderBy: { startedAt: 'desc' }, take: 20 });
  }

  async setTeamSync(id: string, syncEnabled: boolean) {
    const team = await this.prisma.puzzelTeam.findUnique({ where: { id } });
    if (!team) throw new NotFoundException('Puzzel-Team nicht gefunden');
    return this.prisma.puzzelTeam.update({ where: { id }, data: { syncEnabled } });
  }
}
