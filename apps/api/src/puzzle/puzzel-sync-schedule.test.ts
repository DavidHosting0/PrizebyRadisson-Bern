/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-sync-schedule.test.ts
 * (from apps/api). When the scheduled Puzzel sync starts; Puzzel itself is never called.
 */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { PuzzelSyncService } from './puzzel-sync.service';

const MIN = 60_000;
const realNow = Date.now;
let now = Date.UTC(2026, 11, 13, 9, 0, 20);

afterEach(() => {
  Date.now = realNow;
  delete process.env.PUZZEL_AUTO_SYNC;
  delete process.env.PUZZEL_SYNC_MINUTES;
});

function makeService(opts: { hasPassword?: boolean; pausedWithoutSession?: boolean } = {}) {
  Date.now = () => now;
  let created = 0;
  const prisma = {
    puzzelSyncRun: {
      create: async () => ({ id: `run${++created}` }),
      findUniqueOrThrow: async () => ({ id: `run${created}` }),
    },
  };
  const settings = {
    getPuzzelLoginMeta: async () => ({ email: 'team@example.com', hasPassword: opts.hasPassword ?? true }),
  };
  const session = {
    getState: async () =>
      opts.pausedWithoutSession
        ? { loginPausedUntil: new Date(now + 10 * MIN), hasSession: false }
        : { loginPausedUntil: null, hasSession: true },
  };
  const svc = new PuzzelSyncService(prisma as never, session as never, {} as never, settings as never, {} as never, {} as never, {} as never);
  // The run itself is not under test: finish at once.
  (svc as unknown as { execute: () => Promise<void> }).execute = async () => undefined;
  return { svc, starts: () => created };
}

/** Let the finished run clear its "running" flag. */
const settle = () => new Promise((r) => setImmediate(r));

test('scheduled sync starts right after a restart, then every PUZZEL_SYNC_MINUTES (default 5)', async () => {
  const { svc, starts } = makeService();
  await svc.runScheduled();
  await settle();
  assert.equal(starts(), 1);

  for (const minutes of [1, 2, 3, 4]) {
    now += MIN;
    await svc.runScheduled();
    await settle();
    assert.equal(starts(), 1, `no second start after ${minutes} min`);
  }
  now += MIN;
  await svc.runScheduled();
  await settle();
  assert.equal(starts(), 2);
});

test('a manual sync pushes the next scheduled one back', async () => {
  const { svc, starts } = makeService();
  await svc.startSync('manual', 'user1');
  await settle();
  now += 3 * MIN;
  await svc.runScheduled();
  await settle();
  assert.equal(starts(), 1);
  now += 2 * MIN;
  await svc.runScheduled();
  await settle();
  assert.equal(starts(), 2);
});

test('PUZZEL_SYNC_MINUTES changes the interval', async () => {
  process.env.PUZZEL_SYNC_MINUTES = '15';
  const { svc, starts } = makeService();
  await svc.runScheduled();
  await settle();
  now += 10 * MIN;
  await svc.runScheduled();
  await settle();
  assert.equal(starts(), 1);
  now += 5 * MIN;
  await svc.runScheduled();
  await settle();
  assert.equal(starts(), 2);
});

test('no scheduled sync when switched off, without a password, or while the login is paused', async () => {
  process.env.PUZZEL_AUTO_SYNC = 'false';
  const off = makeService();
  await off.svc.runScheduled();
  assert.equal(off.starts(), 0);
  delete process.env.PUZZEL_AUTO_SYNC;

  const noPassword = makeService({ hasPassword: false });
  await noPassword.svc.runScheduled();
  assert.equal(noPassword.starts(), 0);

  const paused = makeService({ pausedWithoutSession: true });
  await paused.svc.runScheduled();
  assert.equal(paused.starts(), 0);
});
