import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  PuzzelSyncRunStatus,
  PuzzelTicketStatus,
  type PuzzelSyncRun,
  type PuzzelTeam,
  type PuzzelTicketAnalysis,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { PuzzelAiNotConfiguredError, PuzzelAiService, aiInputOf } from './puzzel-ai.service';
import { AiError } from '../ai/claude.service';
import { PuzzelDraftService } from './puzzel-draft.service';
import { normalizeAnalysisDetails, type AnalysisDetails } from './puzzel-guest-request';
import { awaitsEmma } from './puzzel-reply';
import { PuzzelReplyService, isGeneralAiFailure } from './puzzel-reply.service';
import { PuzzelReservationSearchService } from './puzzel-reservation-search.service';
import type { PuzzelHttpReader } from './puzzel-http-client';
import {
  PUZZEL_ACTIVE_STATUS_NAMES,
  PUZZEL_CLOSED_STATUS_NAMES,
  statusIdsFor,
  type PuzzelListRow,
  type PuzzelOption,
} from './puzzel-http-parse';
import {
  PuzzelCredentialsMissingError,
  PuzzelLoginPausedError,
  PuzzelSessionService,
} from './puzzel-session.service';
import {
  ACTIVE_TICKET_STATUSES,
  analysisDue,
  hasRequestsShape,
  isAutoAnalyzed,
  latestMail,
  messageDataFromEmail,
  messagesHash,
  parsePuzzelTime,
  readPuzzelConfig,
  safeErrorText,
  ticketDataFromRow,
  workThrough,
} from './puzzel-sync-logic';

type TeamLists = { team: PuzzelTeam; active: PuzzelListRow[]; closed: PuzzelListRow[] };

type CollectedLists = {
  teams: PuzzelTeam[];
  perTeam: TeamLists[];
  /** Tickets shown as active here but missing from the lists: their current row, or null if not found. */
  lookups: Map<string, PuzzelListRow | null>;
  warnings: string[];
};

/** Tickets looked up one by one per run when they vanished from the lists. */
const MAX_LOOKUPS = 50;
/** Tickets prepared at the same time: each one mostly waits for the AI and for EMMA. */
const ANALYSES_AT_ONCE = 4;
/** After this long a round starts no further ticket: the next one begins with the newest mails again. */
const PREPARE_FOR_MS = 5 * 60_000;
/** An AI answer that cannot be used is not asked for again at once: every try costs. */
const RETRY_ANALYSIS_MS = 60 * 60_000;
/** The AI is probably down when this many tickets in a row get no answer. */
const MAX_FAILED_IN_ROW = 4;

const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

function isSessionProblem(e: unknown): boolean {
  return e instanceof PuzzelLoginPausedError || e instanceof PuzzelCredentialsMissingError;
}

/**
 * Pulls tickets and emails from Puzzel into the Puzzel tables and keeps the
 * AI analyses current. Only reads from Puzzel (the list query is a POST that
 * Puzzel stores as the account's search; it is restored afterwards).
 */
@Injectable()
export class PuzzelSyncService implements OnModuleInit {
  private readonly log = new Logger(PuzzelSyncService.name);
  private readonly config = readPuzzelConfig();
  private running: { run: Promise<PuzzelSyncRun> } | null = null;
  /** Tickets whose last analysis failed: not again before then, unless there is a new mail or a person asks. */
  private readonly failedAnalyses = new Map<string, { hash: string; notBefore: number }>();
  /** Start of the last sync (manual or scheduled), so the schedule counts from there. */
  private lastStartedAt = 0;
  /** Analyses in progress per ticket, so two people opening a ticket cost one AI call. */
  private readonly analyzing = new Map<string, Promise<PuzzelTicketAnalysis>>();
  /** The same for a missing search or reply of an analysed ticket. */
  private readonly catchingUp = new Map<string, Promise<void>>();
  /** The round of analyses, searches and replies that is going on; next: the sync that asks for another one. */
  private preparing: { next: { runId: string; notes: string[] } | null } | null = null;
  /** The last round ended because the AI takes no requests at all (key, credit, limit). */
  private aiRefused = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly session: PuzzelSessionService,
    private readonly ai: PuzzelAiService,
    private readonly settings: SettingsService,
    private readonly drafts: PuzzelDraftService,
    private readonly reservations: PuzzelReservationSearchService,
    private readonly replies: PuzzelReplyService,
  ) {}

  /** A run still marked RUNNING after a restart can never finish. */
  async onModuleInit() {
    try {
      // Up to 2026-12 an error could carry the browser's log, and with it the headers of the request.
      await this.prisma.puzzelSyncRun.updateMany({
        where: { error: { contains: 'Call log:' } },
        data: { error: 'Verbindung zu Puzzel fehlgeschlagen (Einzelheiten entfernt).' },
      });
      await this.prisma.puzzelSyncRun.updateMany({
        where: { status: PuzzelSyncRunStatus.RUNNING },
        data: {
          status: PuzzelSyncRunStatus.FAILED,
          finishedAt: new Date(),
          error: 'Abgebrochen: Die API wurde neu gestartet.',
        },
      });
    } catch (e) {
      this.log.warn(`[Puzzel] Alte Sync-Läufe konnten nicht geschlossen werden: ${safeErrorText(e)}`);
    }
  }

  get isRunning(): boolean {
    return this.running !== null;
  }

  /** Start a sync in the background. Returns the running one if a sync is already in progress. */
  async startSync(
    trigger: 'schedule' | 'manual',
    userId?: string,
  ): Promise<{ run: PuzzelSyncRun; alreadyRunning: boolean }> {
    if (this.running) {
      const { id } = await this.running.run;
      return { run: await this.prisma.puzzelSyncRun.findUniqueOrThrow({ where: { id } }), alreadyRunning: true };
    }
    // Taken before the first wait, so a click and the schedule cannot both start one.
    const mine = { run: this.prisma.puzzelSyncRun.create({ data: { trigger, triggeredByUserId: userId ?? null } }).then((r) => r) };
    this.running = mine;
    this.lastStartedAt = Date.now();
    const done = () => {
      if (this.running === mine) this.running = null;
    };
    let run: PuzzelSyncRun;
    try {
      run = await mine.run;
    } catch (e) {
      done();
      throw e;
    }
    void this.execute(run.id).finally(done);
    return { run, alreadyRunning: false };
  }

  /** Is the AI reading this ticket right now? */
  isAnalyzing(ticketId: string): boolean {
    return this.analyzing.has(ticketId) || this.catchingUp.has(ticketId);
  }

  get aiStopped(): boolean {
    return this.aiRefused;
  }

  /**
   * Cron entry, called every minute: starts a sync once PUZZEL_SYNC_MINUTES have passed since
   * the last start, only with stored credentials, auto sync on, and no login pause without a session.
   */
  async runScheduled() {
    if (!this.config.autoSync || this.running) return;
    // 30 s slack: the cron fires on the minute, the last start was a little after it.
    if (Date.now() - this.lastStartedAt < this.config.syncMinutes * 60_000 - 30_000) return;
    const meta = await this.settings.getPuzzelLoginMeta();
    if (!meta.email || !meta.hasPassword) return;
    const state = await this.session.getState();
    if (state.loginPausedUntil && !state.hasSession) return;
    await this.startSync('schedule');
  }

  private async execute(runId: string) {
    const now = new Date();
    const warnings: string[] = [];
    let ticketsSeen = 0;
    let ticketsUpdated = 0;
    let messagesLoaded = 0;
    try {
      const collected = await this.session.run((reader) => this.readLists(reader, now));
      warnings.push(...collected.warnings);
      ({ ticketsSeen, ticketsUpdated } = await this.saveLists(collected, now));
      await this.prisma.puzzelSyncRun.update({ where: { id: runId }, data: { ticketsSeen, ticketsUpdated } });

      messagesLoaded = await this.loadChangedMessages(warnings);
      await this.drafts.supersedeInactive();

      await this.prisma.puzzelSyncRun.update({
        where: { id: runId },
        data: {
          status: PuzzelSyncRunStatus.SUCCEEDED,
          finishedAt: new Date(),
          ticketsSeen,
          ticketsUpdated,
          messagesLoaded,
          error: warnings.length ? `Hinweise: ${warnings.join(' | ')}`.slice(0, 2000) : null,
        },
      });
      this.log.log(
        `[Puzzel] Sync fertig: ${ticketsSeen} Tickets gelesen, ${ticketsUpdated} neu oder geändert, ${messagesLoaded} E-Mails geladen`,
      );
      // Not waited for: the AI needs minutes for many tickets, and the lists are read again meanwhile.
      void this.prepare(runId, warnings);
    } catch (e) {
      this.log.warn(`[Puzzel] Sync fehlgeschlagen: ${safeErrorText(e)}`);
      await this.prisma.puzzelSyncRun
        .update({
          where: { id: runId },
          data: {
            status: PuzzelSyncRunStatus.FAILED,
            finishedAt: new Date(),
            ticketsSeen,
            ticketsUpdated,
            messagesLoaded,
            error: safeErrorText(e, 1000),
          },
        })
        .catch(() => undefined);
    }
  }

  /**
   * After a sync: analyses, searches in EMMA and replies for the tickets that
   * need them. One round at a time; a sync that ends meanwhile gets the next one.
   */
  private async prepare(runId: string, notes: string[]): Promise<void> {
    if (this.preparing) {
      this.preparing.next = { runId, notes };
      return;
    }
    const mine: NonNullable<PuzzelSyncService['preparing']> = { next: null };
    this.preparing = mine;
    const warnings: string[] = [];
    try {
      await this.analyzeChangedTickets(warnings);
      await this.reservations.retryOpenTickets();
      if (this.config.analysisBudget > 0) warnings.push(...(await this.replies.writeDue()));
    } catch (e) {
      warnings.push(`Vorbereiten abgebrochen (${safeErrorText(e, 120)}).`);
    } finally {
      this.preparing = null;
    }
    if (warnings.length) {
      this.log.warn(`[Puzzel] ${warnings.length} Hinweise beim Vorbereiten, z. B.: ${warnings[0]}`);
      await this.prisma.puzzelSyncRun
        .update({ where: { id: runId }, data: { error: `Hinweise: ${[...notes, ...warnings].join(' | ')}`.slice(0, 2000) } })
        .catch(() => undefined);
    }
    if (mine.next) void this.prepare(mine.next.runId, mine.next.notes);
  }

  // -------------------------------------------------------------------------
  // Lists
  // -------------------------------------------------------------------------

  private readLists(reader: PuzzelHttpReader, now: Date): Promise<CollectedLists> {
    return reader.listSession(async ({ page, query }) => {
      const warnings: string[] = [];
      const teams = await this.upsertTeams(page.teams);
      const enabled = teams.filter((t) => t.syncEnabled);
      if (!enabled.length) warnings.push('Kein Puzzel-Team für den Sync eingeschaltet (Admin → Puzzel).');
      const activeIds = statusIdsFor(page, PUZZEL_ACTIVE_STATUS_NAMES);
      const closedIds = statusIdsFor(page, PUZZEL_CLOSED_STATUS_NAMES);
      const cutoff = new Date(now.getTime() - this.config.closedDays * 24 * 3600_000);
      const isOld = (row: PuzzelListRow) => {
        const t = parsePuzzelTime(row.lastActivity, this.config.timeZone);
        return t !== null && t < cutoff;
      };

      const perTeam: TeamLists[] = [];
      for (const team of enabled) {
        const active = await query({ teamIds: [String(team.puzzelId)], statusIds: activeIds, maxRows: 3000 });
        if (active.truncated) warnings.push(`${team.name}: mehr als 3000 aktive Tickets, Rest übersprungen.`);
        let closed: PuzzelListRow[] = [];
        if (this.config.closedDays > 0) {
          try {
            const res = await query({
              teamIds: [String(team.puzzelId)],
              statusIds: closedIds,
              order: { key: 'last_activity', dir: 'desc' },
              maxRows: 1000,
              stopAfterPage: (rows) => rows.length > 0 && rows.every(isOld),
            });
            closed = res.rows.filter((r) => !isOld(r));
          } catch (e) {
            warnings.push(`${team.name}: erledigte Tickets nicht gelesen (${safeErrorText(e, 120)}).`);
          }
        }
        perTeam.push({ team, active: active.rows, closed });
      }

      // Tickets we still show as active but that are in neither list (resolved long ago, moved, merged …)
      const seen = new Set(perTeam.flatMap((p) => [...p.active, ...p.closed].map((r) => r.ref)));
      const stillActive = await this.prisma.puzzelTicket.findMany({
        where: { status: { in: ACTIVE_TICKET_STATUSES }, teamId: { in: enabled.map((t) => t.id) } },
        select: { reference: true },
      });
      const missing = stillActive.map((t) => t.reference).filter((ref) => !seen.has(ref));
      if (missing.length > MAX_LOOKUPS) {
        warnings.push(`${missing.length} Tickets fehlen in den Listen; ${MAX_LOOKUPS} werden pro Lauf nachgeschlagen.`);
      }
      const allStatusIds = page.statuses.map((s) => s.id);
      const lookups = new Map<string, PuzzelListRow | null>();
      for (const ref of missing.slice(0, MAX_LOOKUPS)) {
        try {
          const res = await query({ teamIds: [], statusIds: allStatusIds, q: ref, maxRows: 25 });
          lookups.set(ref, res.rows.find((r) => r.ref === ref) ?? null);
        } catch (e) {
          warnings.push(`Ticket ${ref} nicht nachgeschlagen (${safeErrorText(e, 120)}).`);
        }
      }
      return { teams, perTeam, lookups, warnings };
    });
  }

  /**
   * Keep the team list in step with Puzzel. Until a sync has succeeded once and
   * while no team is on, the default team is switched on (also when this is
   * repeated after a re-login).
   */
  private async upsertTeams(options: PuzzelOption[]): Promise<PuzzelTeam[]> {
    const [succeededRuns, enabledTeams] = await Promise.all([
      this.prisma.puzzelSyncRun.count({ where: { status: PuzzelSyncRunStatus.SUCCEEDED } }),
      this.prisma.puzzelTeam.count({ where: { syncEnabled: true } }),
    ]);
    for (const o of options) {
      if (!/^\d+$/.test(o.id)) continue;
      const puzzelId = Number(o.id);
      await this.prisma.puzzelTeam.upsert({
        where: { puzzelId },
        create: { puzzelId, name: o.name },
        update: { name: o.name },
      });
    }
    if (succeededRuns === 0 && enabledTeams === 0) {
      const def = options.find((o) => norm(o.name) === norm(this.config.defaultTeamName));
      if (def && /^\d+$/.test(def.id)) {
        await this.prisma.puzzelTeam.update({ where: { puzzelId: Number(def.id) }, data: { syncEnabled: true } });
        this.log.log(`[Puzzel] Erster Sync: Team "${def.name}" eingeschaltet`);
      }
    }
    return this.prisma.puzzelTeam.findMany({ orderBy: { name: 'asc' } });
  }

  private async saveLists(collected: CollectedLists, now: Date) {
    let ticketsSeen = 0;
    let ticketsUpdated = 0;
    const tz = this.config.timeZone;
    const save = async (row: PuzzelListRow, teamId: string | null) => {
      const data = ticketDataFromRow(row, { teamId, timeZone: tz, now });
      if (!data) return;
      ticketsSeen++;
      const existing = await this.prisma.puzzelTicket.findUnique({
        where: { reference: data.reference },
        select: { id: true, listFingerprint: true, teamId: true },
      });
      if (!existing) {
        await this.prisma.puzzelTicket.create({ data });
        ticketsUpdated++;
      } else {
        // Before the ticket is changed: when this fails, the next sync does it again.
        if (teamId && existing.teamId !== teamId) await this.drafts.forgetReservations([existing.id]);
        // Changed from here while the lists were read: they may still show the state before that. The next sync has the new one.
        const saved = await this.prisma.puzzelTicket.updateMany({
          where: { id: existing.id, actions: { none: { OR: [{ finishedAt: { gte: now } }, { status: 'RUNNING' }] } } },
          data,
        });
        if (saved.count && existing.listFingerprint !== data.listFingerprint) ticketsUpdated++;
      }
    };

    for (const { team, active, closed } of collected.perTeam) {
      for (const row of [...active, ...closed]) await save(row, team.id);
    }
    const teamByName = new Map(collected.teams.map((t) => [norm(t.name), t.id]));
    for (const [ref, row] of collected.lookups) {
      if (row) {
        await save(row, teamByName.get(norm(row.team)) ?? null);
      } else {
        await this.prisma.puzzelTicket.update({
          where: { reference: ref },
          data: { status: PuzzelTicketStatus.UNKNOWN },
        });
        ticketsUpdated++;
      }
    }
    return { ticketsSeen, ticketsUpdated };
  }

  // -------------------------------------------------------------------------
  // Emails
  // -------------------------------------------------------------------------

  /** Load the newest timeline page of one ticket. Returns the number of emails saved. */
  async loadTicketMessages(ticketId: string): Promise<number> {
    const ticket = await this.prisma.puzzelTicket.findUniqueOrThrow({
      where: { id: ticketId },
      select: {
        id: true,
        reference: true,
        listFingerprint: true,
        messages: { orderBy: { puzzelEmailId: 'desc' }, take: 1, select: { puzzelEmailId: true } },
      },
    });
    const newestKnown = ticket.messages[0]?.puzzelEmailId;
    const timeline = await this.session.run((reader) => reader.readTicketTimeline(ticket.reference));
    const mails: NonNullable<ReturnType<typeof messageDataFromEmail>>[] = [];
    for (const email of timeline.emails) {
      const data = messageDataFromEmail(email, { ticketId: ticket.id, timeZone: this.config.timeZone });
      if (!data) continue;
      await this.prisma.puzzelTicketMessage.upsert({
        where: { puzzelEmailId: data.puzzelEmailId },
        create: data,
        update: data,
      });
      mails.push(data);
    }
    // The hotel has answered since: no AI is asked for that, but the prepared reply is no longer needed.
    const latest = latestMail(mails);
    if (newestKnown !== undefined && latest?.direction === 'OUTBOUND' && latest.puzzelEmailId > newestKnown) {
      await this.drafts.closeAnswered(ticket.id);
    }
    await this.prisma.puzzelTicket.update({
      where: { id: ticket.id },
      data: {
        messagesFingerprint: ticket.listFingerprint,
        messagesLoadedAt: new Date(),
        messagesComplete: timeline.complete,
      },
    });
    return mails.length;
  }

  private async loadChangedMessages(warnings: string[]): Promise<number> {
    const tickets = await this.prisma.puzzelTicket.findMany({
      where: { status: { in: ACTIVE_TICKET_STATUSES }, team: { syncEnabled: true } },
      select: { id: true, reference: true, listFingerprint: true, messagesFingerprint: true },
      orderBy: { lastActivityAt: { sort: 'desc', nulls: 'last' } },
    });
    const todo = tickets.filter((t) => t.messagesFingerprint !== t.listFingerprint);
    if (todo.length > this.config.messageBudget) {
      warnings.push(`${todo.length} Tickets mit neuen E-Mails; ${this.config.messageBudget} werden pro Lauf geladen.`);
    }
    let loaded = 0;
    for (const t of todo.slice(0, this.config.messageBudget)) {
      try {
        loaded += await this.loadTicketMessages(t.id);
      } catch (e) {
        if (isSessionProblem(e)) throw e;
        warnings.push(`Ticket ${t.reference}: E-Mails nicht geladen (${safeErrorText(e, 120)}).`);
      }
    }
    return loaded;
  }

  // -------------------------------------------------------------------------
  // AI
  // -------------------------------------------------------------------------

  /**
   * Analyse one ticket now (also used for "analyse again") and bring its
   * prepared reply up to date. forceDraft: a person asked for a new draft.
   */
  async analyzeTicket(ticketId: string, opts: { forceDraft?: boolean } = {}): Promise<PuzzelTicketAnalysis> {
    const running = this.analyzing.get(ticketId);
    if (running) {
      if (!opts.forceDraft) return running;
      await running.catch(() => undefined);
    }
    const job = this.runAnalysis(ticketId, opts).finally(() => {
      if (this.analyzing.get(ticketId) === job) this.analyzing.delete(ticketId);
    });
    this.analyzing.set(ticketId, job);
    return job;
  }

  /**
   * When someone opens a ticket: analyse it if there is no analysis yet or it
   * no longer fits the emails, or write a reply that is still missing.
   * Returns whether the AI was asked.
   */
  async ensureAnalysis(ticketId: string): Promise<{ analyzed: boolean }> {
    const ticket = await this.prisma.puzzelTicket.findUniqueOrThrow({
      where: { id: ticketId },
      select: {
        analysis: { select: { messagesHash: true, details: true } },
        messages: { select: { puzzelEmailId: true, direction: true, bodyText: true } },
      },
    });
    if (this.analyzing.has(ticketId) || analysisDue(ticket.analysis, ticket.messages)) {
      await this.analyzeTicket(ticketId);
      return { analyzed: true };
    }
    let job = this.catchingUp.get(ticketId);
    if (!job) {
      if (!(await this.replies.isDue(ticketId))) return { analyzed: false };
      job = this.catchUp(ticketId, normalizeAnalysisDetails(ticket.analysis?.details)).finally(() => this.catchingUp.delete(ticketId));
      this.catchingUp.set(ticketId, job);
    }
    await job;
    return { analyzed: true };
  }

  private async catchUp(ticketId: string, details: AnalysisDetails): Promise<void> {
    // Not searched yet, or EMMA did not answer then: maybe it does now.
    if (!details.reservationSearch || awaitsEmma(details)) await this.reservations.searchAfterAnalysis(ticketId);
    await this.replies.update(ticketId);
  }

  /** Tickets opened in Puzzel from this time on are analysed by the sync itself. */
  private async autoAnalyzeFrom(): Promise<Date> {
    const select = { autoAnalyzeFrom: true } as const;
    const row =
      (await this.prisma.puzzelSettings.findUnique({ where: { id: 'default' }, select })) ??
      (await this.prisma.puzzelSettings
        .create({ data: { id: 'default' }, select })
        .catch(() => this.prisma.puzzelSettings.findUniqueOrThrow({ where: { id: 'default' }, select })));
    return row.autoAnalyzeFrom;
  }

  private async runAnalysis(ticketId: string, opts: { forceDraft?: boolean }): Promise<PuzzelTicketAnalysis> {
    const ticket = await this.prisma.puzzelTicket.findUniqueOrThrow({
      where: { id: ticketId },
      include: { team: true, messages: { orderBy: { puzzelEmailId: 'asc' } } },
    });
    if (!ticket.messages.length) {
      throw new Error('Für dieses Ticket sind noch keine E-Mails geladen.');
    }
    const hotel = await this.settings.get();
    const result = await this.ai.analyze(aiInputOf(ticket, { homeTeam: this.config.defaultTeamName, homeHotel: hotel.name }));
    const data = {
      messagesHash: messagesHash(ticket.messages),
      category: result.category,
      summary: result.summary,
      // Written after the search, by PuzzelReplyService.
      suggestedReply: null,
      details: result.details,
      model: result.model,
    };
    const analysis = await this.prisma.puzzelTicketAnalysis.upsert({
      where: { ticketId },
      create: { ticketId, ...data },
      update: data,
    });
    // Find the reservations first: the reply then does not ask for what the hotel already has.
    await this.reservations.searchAfterAnalysis(ticketId);
    try {
      await this.replies.update(ticketId, { force: opts.forceDraft });
    } catch (e) {
      this.log.warn(`[Puzzel] Ticket ${ticket.reference}: Antwort nicht vorbereitet: ${safeErrorText(e)}`);
      // The analysis is saved, a later sync catches up on the reply (writeDue). Tell when the AI is the reason.
      if (opts.forceDraft || e instanceof AiError || e instanceof PuzzelAiNotConfiguredError) throw e;
    }
    return analysis;
  }

  /**
   * Analyses changed active tickets that were opened in Puzzel since
   * autoAnalyzeFrom. Older tickets are analysed only when someone opens them.
   */
  private async analyzeChangedTickets(warnings: string[]): Promise<number> {
    if (this.config.analysisBudget === 0 || !(await this.ai.isConfigured())) return 0;
    const from = await this.autoAnalyzeFrom();
    const candidates = await this.prisma.puzzelTicket.findMany({
      where: {
        status: { in: ACTIVE_TICKET_STATUSES },
        team: { syncEnabled: true },
        messagesLoadedAt: { not: null },
        OR: [{ openedAt: { gte: from } }, { openedAt: null, createdAt: { gte: from } }],
      },
      select: {
        id: true,
        reference: true,
        openedAt: true,
        createdAt: true,
        messagesLoadedAt: true,
        analysis: { select: { updatedAt: true, messagesHash: true, details: true } },
      },
      orderBy: { lastActivityAt: { sort: 'desc', nulls: 'last' } },
    });
    const maybeStale = candidates.filter(
      (t) =>
        isAutoAnalyzed(t, from) &&
        (!t.analysis ||
        (t.messagesLoadedAt && t.messagesLoadedAt > t.analysis.updatedAt) ||
        // Made before prepared replies: analyse again to get requests and a reply kind.
        !hasRequestsShape(t.analysis.details)),
    );
    let asked = 0;
    let done = 0;
    let failedInRow = 0;
    let refused = false;
    const until = Date.now() + PREPARE_FOR_MS;
    await workThrough(maybeStale, ANALYSES_AT_ONCE, async (t) => {
      const messages = await this.prisma.puzzelTicketMessage.findMany({
        where: { ticketId: t.id },
        select: { puzzelEmailId: true, direction: true, bodyText: true },
      });
      if (!messages.length) return;
      if (!analysisDue(t.analysis, messages)) {
        await this.prisma.puzzelTicketAnalysis.update({ where: { ticketId: t.id }, data: { updatedAt: new Date() } });
        return;
      }
      const hash = messagesHash(messages);
      const failed = this.failedAnalyses.get(t.id);
      if (failed && failed.hash === hash && failed.notBefore > Date.now()) return;
      // A failed try costs as much as one that works, so it counts too.
      if (asked >= this.config.analysisBudget || Date.now() > until) return false;
      asked++;
      try {
        await this.analyzeTicket(t.id);
        this.failedAnalyses.delete(t.id);
        done++;
        failedInRow = 0;
      } catch (e) {
        warnings.push(`Ticket ${t.reference}: KI-Analyse oder Antwort fehlgeschlagen (${safeErrorText(e, 120)}).`);
        // No key, key rejected or limit reached: the next tickets would fail the same way.
        if (isGeneralAiFailure(e)) {
          refused = true;
          return false;
        }
        // The AI answered, but not with something usable: the same mails would give the same again.
        if (e instanceof AiError && e.kind !== 'api' && e.kind !== 'timeout') this.failedAnalyses.set(t.id, { hash, notBefore: Date.now() + RETRY_ANALYSIS_MS });
        else if (++failedInRow >= MAX_FAILED_IN_ROW) return false;
      }
    });
    this.aiRefused = refused;
    return done;
  }
}
