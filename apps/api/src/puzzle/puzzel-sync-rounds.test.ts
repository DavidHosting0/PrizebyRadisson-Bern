/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-sync-rounds.test.ts
 * (from apps/api). How many tickets a sync prepares at a time, what a failing
 * AI does to it, and that the lists are not held up by it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AiError } from '../ai/claude.service';
import { PuzzelSyncService } from './puzzel-sync.service';

const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));

/** The sync with stand-ins: the lists are empty, `count` tickets have a mail nobody has analysed. */
function setup(count: number, analyze: (id: string) => Promise<unknown>) {
  const created: string[] = [];
  const runs = new Map<string, Record<string, unknown>>();
  const asked: string[] = [];
  const prisma = {
    puzzelSyncRun: {
      create: async ({ data }: { data: object }) => {
        await tick();
        const run = { id: `run${created.length + 1}`, status: 'RUNNING', error: null, ...data };
        created.push(run.id);
        runs.set(run.id, run);
        return run;
      },
      update: async ({ where, data }: { where: { id: string }; data: object }) => Object.assign(runs.get(where.id)!, data),
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) => runs.get(where.id),
    },
    puzzelSettings: { findUnique: async () => ({ autoAnalyzeFrom: new Date(0) }) },
    puzzelTicket: {
      findMany: async () =>
        Array.from({ length: count }, (_, i) => ({ id: `t${i}`, reference: `41${i}`, openedAt: new Date(), createdAt: new Date(), messagesLoadedAt: new Date(), analysis: null })),
    },
    puzzelTicketMessage: { findMany: async ({ where }: { where: { ticketId: string } }) => [{ puzzelEmailId: Number(where.ticketId.slice(1)) + 1, direction: 'INBOUND', bodyText: 'Bitte Rechnung' }] },
  };
  const service = new PuzzelSyncService(
    prisma as never,
    { run: async () => ({ warnings: [] }) } as never,
    { isConfigured: async () => true } as never,
    {} as never,
    { supersedeInactive: async () => 0 } as never,
    { retryOpenTickets: async () => 0 } as never,
    { writeDue: async () => [] } as never,
  );
  Object.assign(service, {
    saveLists: async () => ({ ticketsSeen: count, ticketsUpdated: 0 }),
    loadChangedMessages: async () => 0,
    analyzeTicket: async (id: string) => {
      asked.push(id);
      return analyze(id);
    },
  });
  return { service, created, runs, asked };
}

test('a click and the schedule at the same moment start one sync', async () => {
  const { service, created } = setup(0, async () => undefined);
  const [a, b] = await Promise.all([service.startSync('manual', 'u1'), service.startSync('schedule')]);
  assert.equal(created.length, 1);
  assert.equal(a.alreadyRunning, false);
  assert.equal(b.alreadyRunning, true);
  assert.equal(b.run.id, a.run.id);
});

test('the lists are free again while tickets are still being prepared, a few at a time', async () => {
  let now = 0;
  let most = 0;
  const { service, runs, asked } = setup(12, async () => {
    most = Math.max(most, ++now);
    await tick(20);
    now--;
  });
  const { run } = await service.startSync('manual');
  await tick(15);
  assert.equal(service.isRunning, false);
  assert.equal(runs.get(run.id)!.status, 'SUCCEEDED');
  assert.ok(asked.length < 12);
  // A second sync now does not start a second round next to the first.
  await service.startSync('schedule');
  await tick(200);
  assert.equal(most, 4);
  assert.equal(new Set(asked.slice(0, 12)).size, 12);
});

test('an AI that refuses everything is asked once per slot and reported', async () => {
  const { service, runs, asked } = setup(30, async () => {
    throw new AiError('auth', 'Schlüssel abgelehnt');
  });
  const { run } = await service.startSync('manual');
  await tick(60);
  assert.ok(asked.length <= 4, String(asked.length));
  assert.equal(service.aiStopped, true);
  assert.match(String(runs.get(run.id)!.error), /Schlüssel abgelehnt/);
});

test('an AI that does not answer is not asked for all tickets', async () => {
  const { service, asked } = setup(30, async () => {
    await tick(2);
    throw new AiError('timeout', 'Keine Antwort');
  });
  await service.startSync('manual');
  await tick(80);
  assert.ok(asked.length <= 8, String(asked.length));
});

test('an unusable answer is not asked for again in the next sync', async () => {
  const { service, asked } = setup(6, async () => {
    throw new AiError('invalid_output', 'Unlesbar');
  });
  await service.startSync('manual');
  await tick(50);
  assert.equal(asked.length, 6);
  await service.startSync('schedule');
  await tick(50);
  assert.equal(asked.length, 6);
});
