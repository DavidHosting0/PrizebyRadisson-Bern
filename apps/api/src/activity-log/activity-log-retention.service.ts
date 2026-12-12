import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ActivityLogImportance } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** How long entries are kept (decided 2026-12-12). */
export const ACTIVITY_RETENTION: Record<ActivityLogImportance, { days?: number; months?: number }> = {
  TECHNICAL: { days: 14 },
  NORMAL: { months: 3 },
  IMPORTANT: { months: 12 },
};

const BATCH = 5000;
const MAX_BATCHES = 400;

export function retentionCutoff(importance: ActivityLogImportance, now = new Date()): Date {
  const rule = ACTIVITY_RETENTION[importance];
  const cutoff = new Date(now);
  if (rule.days) cutoff.setUTCDate(cutoff.getUTCDate() - rule.days);
  if (rule.months) cutoff.setUTCMonth(cutoff.getUTCMonth() - rule.months);
  return cutoff;
}

/** Deletes old activity log entries every night, in small batches. */
@Injectable()
export class ActivityLogRetentionService {
  private readonly log = new Logger(ActivityLogRetentionService.name);
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  @Cron('20 3 * * *', { timeZone: 'Europe/Zurich' })
  async purgeNightly(): Promise<void> {
    if (process.env.ACTIVITY_LOG_RETENTION_DISABLED === 'true') return;
    await this.purge();
  }

  async purge(now = new Date()): Promise<Record<ActivityLogImportance, number>> {
    const result = { TECHNICAL: 0, NORMAL: 0, IMPORTANT: 0 } as Record<ActivityLogImportance, number>;
    if (this.running) return result;
    this.running = true;
    try {
      for (const importance of Object.keys(ACTIVITY_RETENTION) as ActivityLogImportance[]) {
        const cutoff = retentionCutoff(importance, now);
        for (let i = 0; i < MAX_BATCHES; i++) {
          const deleted = await this.prisma.$executeRaw`
            DELETE FROM "ActivityLog"
            WHERE "id" IN (
              SELECT "id" FROM "ActivityLog"
              WHERE "importance" = ${importance}::"ActivityLogImportance"
                AND "createdAt" < ${cutoff}
              LIMIT ${BATCH}
            )`;
          result[importance] += deleted;
          if (deleted < BATCH) break;
        }
      }
      const total = result.TECHNICAL + result.NORMAL + result.IMPORTANT;
      if (total > 0) {
        this.log.log(
          `Activity log cleanup: ${result.TECHNICAL} technical, ${result.NORMAL} normal, ${result.IMPORTANT} important entries removed`,
        );
      }
    } catch (err) {
      this.log.warn(`Activity log cleanup failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.running = false;
    }
    return result;
  }
}
