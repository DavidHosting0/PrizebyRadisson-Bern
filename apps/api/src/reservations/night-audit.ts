import { hotelLocalHour, isNightAuditWindow, NIGHT_AUDIT_END_HOUR } from '@housekeeping/shared';
import type { PrismaService } from '../prisma/prisma.service';

const HOUR_MS = 60 * 60_000;
/** A shorter gap is a hiccup, not the audit. */
const AUDIT_PAUSE_MS = 5 * 60_000;

/**
 * Has EMMA been switched to the new day? EMMA does not tell, so any of these counts:
 * - reception has ticked «Night Audit» on the checklist, or handed over the night shift
 * - EMMA was away for a while in the audit hours and is back
 * - it is 07:00
 * The first one also works while EMMA is away.
 */
export async function nightAuditDone(prisma: PrismaService, now = new Date()): Promise<boolean> {
  const hour = hotelLocalHour(now);
  if (hour >= NIGHT_AUDIT_END_HOUR) return true;
  // From about 20:00 on. What was ticked before that belongs to the night before.
  const thisNight = new Date(now.getTime() - (hour + 4) * HOUR_MS);

  const [tasks, checklist, handover, syncs] = await Promise.all([
    prisma.shiftHandoverTemplateTask.findMany({
      where: {
        shift: 'NIGHT',
        OR: [{ code: 'night_audit' }, { label: { contains: 'night audit', mode: 'insensitive' } }],
      },
      select: { id: true },
    }),
    prisma.shiftHandoverState.findUnique({ where: { id: 'singleton' }, select: { completions: true } }),
    prisma.shiftHandoverLog.findFirst({
      where: { fromShift: 'NIGHT', createdAt: { gte: thisNight } },
      select: { id: true },
    }),
    prisma.reservationSyncRun.findMany({
      where: { status: { in: ['ok', 'error'] }, startedAt: { gte: new Date(now.getTime() - 5 * HOUR_MS) } },
      orderBy: { startedAt: 'asc' },
      select: { status: true, startedAt: true },
    }),
  ]);
  if (handover) return true;

  const ticks = (checklist?.completions ?? {}) as Record<string, { completed?: boolean; completedAt?: string } | undefined>;
  if (tasks.some(({ id }) => ticks[id]?.completed && new Date(ticks[id].completedAt ?? 0) >= thisNight)) return true;

  let awaySince: Date | null = null;
  for (const sync of syncs) {
    if (!isNightAuditWindow(sync.startedAt)) continue;
    if (sync.status === 'error') awaySince ??= sync.startedAt;
    else if (awaySince && sync.startedAt.getTime() - awaySince.getTime() >= AUDIT_PAUSE_MS) return true;
    else awaySince = null;
  }
  return false;
}
