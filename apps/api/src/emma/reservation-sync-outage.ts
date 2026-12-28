import type { PrismaService } from '../prisma/prisma.service';

/**
 * Start of the current reservation sync outage: the first failed run since the last one that
 * worked, or null while the sync works. Runs that have not finished yet do not count.
 */
export async function reservationSyncFailingSince(
  prisma: Pick<PrismaService, 'reservationSyncRun'>,
): Promise<Date | null> {
  const lastOk = await prisma.reservationSyncRun.findFirst({
    where: { status: 'ok' },
    orderBy: { startedAt: 'desc' },
    select: { startedAt: true },
  });
  const firstFailed = await prisma.reservationSyncRun.findFirst({
    where: {
      status: 'error',
      ...(lastOk ? { startedAt: { gt: lastOk.startedAt } } : {}),
    },
    orderBy: { startedAt: 'asc' },
    select: { startedAt: true },
  });
  return firstFailed?.startedAt ?? null;
}
