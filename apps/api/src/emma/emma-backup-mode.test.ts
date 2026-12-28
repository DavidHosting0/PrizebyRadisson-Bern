import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PrismaService } from '../prisma/prisma.service';
import { EmmaBackupModeService } from './emma-backup-mode.service';
import type { EmmaIntegrationAlertService } from './emma-integration-alert.service';

type Run = { startedAt: Date; finishedAt: Date | null; status: 'ok' | 'error' | 'running' };

type FindFirstArgs = {
  where?: { status?: string; startedAt?: { gt: Date } };
  orderBy: { startedAt: 'asc' | 'desc' };
};

/** A sync run that takes 20 seconds, or one that has not finished yet. */
function run(startedAt: string, status: Run['status']): Run {
  const start = new Date(startedAt);
  return {
    startedAt: start,
    finishedAt: status === 'running' ? null : new Date(start.getTime() + 20_000),
    status,
  };
}

/** One failed run every three minutes, like the scheduled sync during an outage. */
function failedRuns(from: string, until: string): Run[] {
  const runs: Run[] = [];
  for (let t = Date.parse(from); t <= Date.parse(until); t += 3 * 60_000) {
    runs.push(run(new Date(t).toISOString(), 'error'));
  }
  return runs;
}

function backupMode(runs: Run[]) {
  const prisma = {
    hotelSettings: { findFirst: async () => ({ id: 'settings', settings: {} }) },
    reservationSyncRun: {
      findFirst: async ({ where, orderBy }: FindFirstArgs) => {
        const after = where?.startedAt?.gt;
        const found = runs
          .filter((r) => !where?.status || r.status === where.status)
          .filter((r) => !after || r.startedAt > after)
          .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
        return (orderBy.startedAt === 'asc' ? found[0] : found[found.length - 1]) ?? null;
      },
    },
  } as unknown as PrismaService;
  const alert = {
    getState: async () => ({ active: false, since: null, pendingCount: 0, lastError: null }),
  } as unknown as EmmaIntegrationAlertService;
  return new EmmaBackupModeService(prisma, alert);
}

// June: Zurich is two hours ahead of UTC, so the night audit window is 00:00–04:59 UTC.
describe('EMMA backup mode during the night audit', () => {
  const lastOk = run('2026-06-15T00:57:00.000Z', 'ok');

  it('starts once the reservation sync has been failing for more than 30 minutes', async () => {
    const service = backupMode([
      lastOk,
      ...failedRuns('2026-06-15T01:00:00.000Z', '2026-06-15T01:30:00.000Z'),
    ]);
    const state = await service.getState(new Date('2026-06-15T01:31:00.000Z'));
    assert.equal(state.active, true);
    assert.deepEqual(state.reasons, ['reservation_sync']);
    assert.equal(state.since, '2026-06-15T01:00:00.000Z');
    assert.equal(state.nightAuditGrace, undefined);
  });

  it('waits while the outage is shorter than 30 minutes', async () => {
    const service = backupMode([
      lastOk,
      ...failedRuns('2026-06-15T01:00:00.000Z', '2026-06-15T01:27:00.000Z'),
    ]);
    const state = await service.getState(new Date('2026-06-15T01:29:00.000Z'));
    assert.equal(state.active, false);
    assert.deepEqual(state.reasons, []);
    assert.equal(state.since, null);
    assert.equal(state.nightAuditGrace, true);
  });

  it('stays on when an outage from the evening reaches the night audit', async () => {
    const service = backupMode([
      run('2026-06-14T21:57:00.000Z', 'ok'),
      ...failedRuns('2026-06-14T22:00:00.000Z', '2026-06-15T00:00:00.000Z'),
    ]);
    const state = await service.getState(new Date('2026-06-15T00:01:00.000Z'));
    assert.equal(state.active, true);
    assert.equal(state.since, '2026-06-14T22:00:00.000Z');
  });

  it('counts the 30 minutes anew when the sync worked in between', async () => {
    const service = backupMode([
      ...failedRuns('2026-06-15T00:30:00.000Z', '2026-06-15T01:00:00.000Z'),
      run('2026-06-15T01:03:00.000Z', 'ok'),
      ...failedRuns('2026-06-15T01:06:00.000Z', '2026-06-15T01:15:00.000Z'),
    ]);
    const state = await service.getState(new Date('2026-06-15T01:16:00.000Z'));
    assert.equal(state.active, false);
    assert.equal(state.nightAuditGrace, true);
  });
});

describe('EMMA backup mode during the day', () => {
  const lastOk = run('2026-06-15T09:57:00.000Z', 'ok');

  it('starts with the first failed sync', async () => {
    const service = backupMode([lastOk, run('2026-06-15T10:00:00.000Z', 'error')]);
    const state = await service.getState(new Date('2026-06-15T10:01:00.000Z'));
    assert.equal(state.active, true);
    assert.deepEqual(state.reasons, ['reservation_sync']);
    assert.equal(state.since, '2026-06-15T10:00:00.000Z');
  });

  it('keeps the start of the outage and stays on while the next sync is running', async () => {
    const service = backupMode([
      lastOk,
      ...failedRuns('2026-06-15T10:00:00.000Z', '2026-06-15T10:09:00.000Z'),
      run('2026-06-15T10:12:00.000Z', 'running'),
    ]);
    const state = await service.getState(new Date('2026-06-15T10:12:05.000Z'));
    assert.equal(state.active, true);
    assert.equal(state.since, '2026-06-15T10:00:00.000Z');
  });

  it('ends as soon as a sync works again', async () => {
    const service = backupMode([
      ...failedRuns('2026-06-15T10:00:00.000Z', '2026-06-15T10:09:00.000Z'),
      run('2026-06-15T10:12:00.000Z', 'ok'),
    ]);
    const state = await service.getState(new Date('2026-06-15T10:12:30.000Z'));
    assert.equal(state.active, false);
    assert.equal(state.since, null);
  });

  it('stays off while the sync works, or before the first one has finished', async () => {
    const now = new Date('2026-06-15T10:00:05.000Z');
    const running = run('2026-06-15T10:00:00.000Z', 'running');
    assert.equal((await backupMode([lastOk, running]).getState(now)).active, false);
    assert.equal((await backupMode([running]).getState(now)).active, false);
    assert.equal((await backupMode([]).getState(now)).active, false);
  });
});
