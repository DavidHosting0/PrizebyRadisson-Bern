import { Injectable, NotFoundException } from '@nestjs/common';
import { PuzzelSyncRunStatus, PuzzelTicketCategory, PuzzelTicketStatus, type Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { PuzzelAiService } from './puzzel-ai.service';
import { PuzzelDraftService } from './puzzel-draft.service';
import { normalizeAnalysisDetails, reservationLookup } from './puzzel-guest-request';
import { PuzzelSessionService } from './puzzel-session.service';
import { PuzzelSyncService } from './puzzel-sync.service';
import { emailBody, type EmailBody } from './puzzel-email-body';
import { ACTIVE_TICKET_STATUSES, CLOSED_TICKET_STATUSES, analysisDue, readPuzzelConfig } from './puzzel-sync-logic';

/** Formatted bodies kept between polls of an open ticket page. */
const BODY_CACHE_MAX = 500;

export type PuzzelTicketBucket = 'active' | 'closed' | 'other' | 'all';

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

/** Read side for the Puzzel pages: tickets, details, status. */
@Injectable()
export class PuzzleService {
  private readonly config = readPuzzelConfig();
  private readonly bodyCache = new Map<string, EmailBody>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly session: PuzzelSessionService,
    private readonly sync: PuzzelSyncService,
    private readonly ai: PuzzelAiService,
    private readonly drafts: PuzzelDraftService,
  ) {}

  async overview() {
    const [teams, lastRuns, lastSuccess, counts, loginMeta, sessionState, aiConfigured] = await Promise.all([
      this.prisma.puzzelTeam.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.puzzelSyncRun.findMany({ orderBy: { startedAt: 'desc' }, take: 1 }),
      this.prisma.puzzelSyncRun.findFirst({
        where: { status: PuzzelSyncRunStatus.SUCCEEDED },
        orderBy: { startedAt: 'desc' },
        select: { finishedAt: true },
      }),
      this.prisma.puzzelTicket.groupBy({
        by: ['status'],
        where: { team: { syncEnabled: true } },
        _count: { _all: true },
      }),
      this.settings.getPuzzelLoginMeta(),
      this.session.getState(),
      this.ai.isConfigured(),
    ]);
    const byStatus = Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Record<string, number>;
    const sum = (statuses: PuzzelTicketStatus[]) => statuses.reduce((n, s) => n + (byStatus[s] ?? 0), 0);
    return {
      teams: teams.map((t) => ({ id: t.id, puzzelId: t.puzzelId, name: t.name, syncEnabled: t.syncEnabled })),
      counts: {
        active: sum(BUCKET_STATUSES.active),
        closed: sum(BUCKET_STATUSES.closed),
        other: sum(BUCKET_STATUSES.other),
      },
      lastRun: lastRuns[0] ?? null,
      lastSuccessAt: lastSuccess?.finishedAt ?? null,
      syncRunning: this.sync.isRunning,
      login: loginMeta,
      session: sessionState,
      aiConfigured,
      settings: {
        autoSync: this.config.autoSync,
        syncMinutes: this.config.syncMinutes,
        timeZone: this.config.timeZone,
        closedDays: this.config.closedDays,
      },
    };
  }

  async listTickets(query: PuzzelTicketListQuery) {
    const where: Prisma.PuzzelTicketWhereInput = query.teamId
      ? { teamId: query.teamId }
      : { team: { syncEnabled: true } };
    const bucket = query.bucket ?? 'active';
    if (bucket !== 'all') where.status = { in: BUCKET_STATUSES[bucket] ?? BUCKET_STATUSES.active };
    if (query.category && (Object.values(PuzzelTicketCategory) as string[]).includes(query.category)) {
      where.analysis = { category: query.category as PuzzelTicketCategory };
    }
    const q = query.q?.trim();
    if (q) {
      where.OR = [
        { reference: { contains: q } },
        { subject: { contains: q, mode: 'insensitive' } },
        { fromText: { contains: q, mode: 'insensitive' } },
        { assignedName: { contains: q, mode: 'insensitive' } },
        { messages: { some: { bodyText: { contains: q, mode: 'insensitive' } } } },
      ];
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
    return rows.map((r) => ({
      ...r,
      analysis: r.analysis ? { ...r.analysis, details: normalizeAnalysisDetails(r.analysis.details) } : null,
      draftState: drafts.get(r.id) ?? null,
    }));
  }

  async getTicket(id: string) {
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
    return {
      ...ticket,
      analysis: ticket.analysis && details
        ? {
            ...ticket.analysis,
            details: {
              ...details,
              // How to find each reservation, best first (the page lists them; EMMA will use them).
              requests: details.requests.map((r) => ({ ...r, lookup: reservationLookup(r.reservation) })),
            },
          }
        : null,
      draft: await this.drafts.view(id, ticket.analysis?.messagesHash ?? null),
      /** No analysis yet, or not for these emails: the page asks for one when it opens the ticket. */
      analysisDue: analysisDue(ticket.analysis, ticket.messages),
      // The raw HTML stays on the server; the page gets it only for "show original".
      messages: ticket.messages.map(({ bodyHtml, ...m }) => ({ ...m, body: this.formattedBody(m.id, m.updatedAt, bodyHtml, m.bodyText) })),
      actions: await this.listActions(id),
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
  async refreshTicket(id: string) {
    const exists = await this.prisma.puzzelTicket.count({ where: { id } });
    if (!exists) throw new NotFoundException('Puzzel-Ticket nicht gefunden');
    await this.sync.loadTicketMessages(id);
    return this.getTicket(id);
  }

  async analyzeTicket(id: string, opts: { forceDraft?: boolean } = {}) {
    const exists = await this.prisma.puzzelTicket.count({ where: { id } });
    if (!exists) throw new NotFoundException('Puzzel-Ticket nicht gefunden');
    return this.sync.analyzeTicket(id, opts);
  }

  /** Analyse an opened ticket only if it has no fitting analysis yet. */
  async ensureAnalysis(id: string) {
    const exists = await this.prisma.puzzelTicket.count({ where: { id } });
    if (!exists) throw new NotFoundException('Puzzel-Ticket nicht gefunden');
    return this.sync.ensureAnalysis(id);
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
