import { Injectable, Logger } from '@nestjs/common';
import {
  ActivityLogArea,
  ActivityLogImportance,
  ActivityLogKind,
  ActivityLogSource,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { sanitizeMetadata } from './sanitize-metadata';
import { actionLabel } from './activity-events';

export type ActivityActor = { id?: string | null; email?: string | null; name?: string | null };

/** One entry. Also used directly by services (e.g. automatic jobs with source SYSTEM). */
export type ActivityLogEntry = {
  action: string;
  area: ActivityLogArea;
  importance: ActivityLogImportance;
  kind?: ActivityLogKind;
  source?: ActivityLogSource;
  /** Sentence without the person: "hat Zimmer 214 als sauber gemeldet". */
  summary: string;
  targetLabel?: string;
  resourceType?: string;
  resourceId?: string;
  actor?: ActivityActor | null;
  method?: string;
  path?: string;
  statusCode?: number;
  success?: boolean;
  errorMessage?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  device?: string | null;
  sessionId?: string;
  durationMs?: number;
};

export type ActivityLogListOptions = {
  from?: Date;
  to?: Date;
  actorUserId?: string;
  area?: ActivityLogArea;
  /** Leave out one area (e.g. logins on the "Wichtiges heute" list). */
  excludeArea?: ActivityLogArea;
  importance?: ActivityLogImportance;
  kind?: ActivityLogKind;
  /** Default false: technical entries are hidden unless asked for. */
  includeTechnical?: boolean;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  success?: boolean;
  search?: string;
  cursor?: string;
  limit?: number;
};

/** Opening the same sensitive object again within this time is not logged again. */
const VIEW_DEDUPE_MS = 30 * 60 * 1000;
const VIEW_CACHE_MAX = 5000;

@Injectable()
export class ActivityLogService {
  private readonly log = new Logger(ActivityLogService.name);
  private readonly recentViews = new Map<string, number>();

  constructor(private readonly prisma: PrismaService) {}

  async record(entry: ActivityLogEntry): Promise<void> {
    try {
      const present = Object.entries(entry.details ?? {}).filter(([, v]) => v !== undefined);
      const details = present.length
        ? (sanitizeMetadata(Object.fromEntries(present)) as Record<string, unknown>)
        : undefined;
      const hasDetails = details !== undefined;
      const actorName =
        entry.actor?.name && entry.actor.name !== entry.actor.email ? entry.actor.name : entry.actor?.email ?? null;

      await this.prisma.activityLog.create({
        data: {
          action: entry.action,
          label: entry.summary,
          summary: entry.summary,
          area: entry.area,
          importance: entry.importance,
          kind: entry.kind ?? ActivityLogKind.CHANGE,
          source: entry.source ?? ActivityLogSource.USER,
          targetLabel: entry.targetLabel?.slice(0, 300) ?? null,
          actorUserId: entry.actor?.id || null,
          actorEmail: entry.actor?.email ?? null,
          actorName,
          method: (entry.method ?? 'SYSTEM').toUpperCase(),
          path: entry.path?.split('?')[0] ?? '',
          resourceType: entry.resourceType ?? null,
          resourceId: entry.resourceId ?? null,
          statusCode: entry.statusCode ?? null,
          success: entry.success ?? true,
          errorMessage: entry.errorMessage?.slice(0, 2000) ?? null,
          metadata: hasDetails ? (details as Prisma.InputJsonValue) : undefined,
          ipAddress: entry.ipAddress ?? null,
          userAgent: entry.userAgent?.slice(0, 500) ?? null,
          device: entry.device ?? null,
          sessionId: entry.sessionId ?? null,
          durationMs: entry.durationMs ?? null,
        },
      });
    } catch (err) {
      this.log.warn(`Failed to write activity log: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Opening sensitive data is logged at most once per person, action and object
   * every 30 minutes (pages reload data often; one line is enough).
   * Returns true when this view should be recorded.
   */
  async shouldRecordView(actorId: string | undefined, action: string, resourceId?: string): Promise<boolean> {
    if (!actorId) return false;
    const key = `${actorId}|${action}|${resourceId ?? ''}`;
    const now = Date.now();
    const last = this.recentViews.get(key);
    if (last && now - last < VIEW_DEDUPE_MS) return false;
    this.rememberView(key, now);

    try {
      const recent = await this.prisma.activityLog.findFirst({
        where: {
          actorUserId: actorId,
          action,
          resourceId: resourceId ?? null,
          createdAt: { gte: new Date(now - VIEW_DEDUPE_MS) },
        },
        select: { id: true },
      });
      return !recent;
    } catch {
      return true;
    }
  }

  private rememberView(key: string, at: number) {
    this.recentViews.set(key, at);
    if (this.recentViews.size <= VIEW_CACHE_MAX) return;
    const cutoff = at - VIEW_DEDUPE_MS;
    for (const [k, t] of this.recentViews) {
      if (t < cutoff) this.recentViews.delete(k);
    }
    if (this.recentViews.size > VIEW_CACHE_MAX) this.recentViews.clear();
  }

  async list(opts: ActivityLogListOptions) {
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
    const where = this.where(opts);
    if (opts.cursor) where.id = { lt: opts.cursor };

    const rows = await this.prisma.activityLog.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? items[items.length - 1]?.id : null;

    return { items, nextCursor, hasMore };
  }

  private where(opts: ActivityLogListOptions): Prisma.ActivityLogWhereInput {
    const where: Prisma.ActivityLogWhereInput = {};
    if (opts.from || opts.to) {
      where.createdAt = {};
      if (opts.from) where.createdAt.gte = opts.from;
      if (opts.to) where.createdAt.lte = opts.to;
    }
    if (opts.actorUserId) where.actorUserId = opts.actorUserId;
    if (opts.area) where.area = opts.area;
    else if (opts.excludeArea) where.AND = [{ OR: [{ area: null }, { area: { not: opts.excludeArea } }] }];
    if (opts.importance) where.importance = opts.importance;
    else if (!opts.includeTechnical) where.importance = { not: ActivityLogImportance.TECHNICAL };
    if (opts.kind) where.kind = opts.kind;
    if (opts.action) where.action = opts.action;
    if (opts.resourceType) where.resourceType = opts.resourceType;
    if (opts.resourceId) where.resourceId = opts.resourceId;
    if (opts.success !== undefined) where.success = opts.success;
    if (opts.search?.trim()) {
      const q = opts.search.trim();
      where.OR = [
        { summary: { contains: q, mode: 'insensitive' } },
        { label: { contains: q, mode: 'insensitive' } },
        { targetLabel: { contains: q, mode: 'insensitive' } },
        { actorEmail: { contains: q, mode: 'insensitive' } },
        { actorName: { contains: q, mode: 'insensitive' } },
        { action: { contains: q, mode: 'insensitive' } },
        { path: { contains: q, mode: 'insensitive' } },
        { resourceId: { contains: q, mode: 'insensitive' } },
        { errorMessage: { contains: q, mode: 'insensitive' } },
      ];
    }
    return where;
  }

  async getById(id: string) {
    return this.prisma.activityLog.findUnique({ where: { id } });
  }

  async summary(from: Date, to: Date) {
    const inRange = { createdAt: { gte: from, lte: to } };
    const visible = { ...inRange, importance: { not: ActivityLogImportance.TECHNICAL } };
    const [total, failed, logins, failedLogins, byArea, topActions] = await Promise.all([
      this.prisma.activityLog.count({ where: visible }),
      this.prisma.activityLog.count({ where: { ...visible, success: false } }),
      this.prisma.activityLog.count({ where: { ...inRange, action: 'auth.login', success: true } }),
      this.prisma.activityLog.count({ where: { ...inRange, action: 'auth.login', success: false } }),
      this.prisma.activityLog.groupBy({
        by: ['area'],
        where: visible,
        _count: { _all: true },
        orderBy: { _count: { area: 'desc' } },
      }),
      this.prisma.activityLog.groupBy({
        by: ['action'],
        where: visible,
        _count: { _all: true },
        orderBy: { _count: { action: 'desc' } },
        take: 15,
      }),
    ]);

    return {
      total,
      failed,
      logins,
      failedLogins,
      byArea: byArea.map((r) => ({ area: r.area, count: r._count._all })),
      topActions: topActions.map((r) => ({
        action: r.action,
        label: actionLabel(r.action),
        count: r._count._all,
      })),
    };
  }
}
