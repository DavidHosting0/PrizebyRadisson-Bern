import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PrismaService } from '../prisma/prisma.service';
import { nightAuditDone } from './night-audit';

/** Time of day in Bern on 28 December 2026 (UTC+1), or the evening before. */
const at = (time: string) => new Date(`2026-12-28T${time}:00.000+01:00`);
const EVENING = new Date('2026-12-27T21:00:00.000+01:00');

type Night = { ticked?: Date; handedOver?: Date; syncs?: [string, 'ok' | 'error'][] };

function done(now: Date, { ticked, handedOver, syncs = [] }: Night = {}) {
  const prisma = {
    shiftHandoverTemplateTask: { findMany: async () => [{ id: 'audit' }] },
    shiftHandoverState: {
      findUnique: async () => ({
        completions: {
          other: { completed: true, completedAt: at('01:00').toISOString() },
          ...(ticked ? { audit: { completed: true, completedAt: ticked.toISOString() } } : {}),
        },
      }),
    },
    shiftHandoverLog: {
      findFirst: async ({ where }: { where: { createdAt: { gte: Date } } }) =>
        handedOver && handedOver >= where.createdAt.gte ? { id: 'log' } : null,
    },
    reservationSyncRun: {
      findMany: async () => syncs.map(([time, status]) => ({ status, startedAt: at(time) })),
    },
  } as unknown as PrismaService;
  return nightAuditDone(prisma, now);
}

describe('night audit', () => {
  it('is not done after midnight just because of the hour', async () => {
    assert.equal(await done(at('00:30')), false);
    assert.equal(await done(at('04:30')), false);
    assert.equal(await done(at('07:00')), true);
  });

  it('is done as soon as reception has ticked it, also while EMMA is away', async () => {
    assert.equal(await done(at('02:40'), { ticked: at('02:35'), syncs: [['02:30', 'error'], ['02:33', 'error']] }), true);
  });

  it('is done when the night shift has been handed over', async () => {
    assert.equal(await done(at('06:40'), { handedOver: at('06:30') }), true);
  });

  it('does not count the tick or the handover of the night before', async () => {
    const lastNight = new Date(at('04:00').getTime() - 24 * 3600_000);
    assert.equal(await done(at('00:30'), { ticked: lastNight, handedOver: lastNight }), false);
  });

  it('is done when EMMA was away in the audit hours and is back', async () => {
    const syncs: Night['syncs'] = [['02:57', 'ok'], ['03:00', 'error'], ['03:03', 'error'], ['03:06', 'ok']];
    assert.equal(await done(at('03:07'), { syncs }), true);
    assert.equal(await done(at('03:05'), { syncs: syncs.slice(0, 3) }), false, 'still away');
  });

  it('is not fooled by one failed sync or an outage before the audit hours', async () => {
    assert.equal(await done(at('03:10'), { syncs: [['03:00', 'error'], ['03:03', 'ok'], ['03:06', 'ok']] }), false);
    assert.equal(await done(at('03:10'), { syncs: [['00:30', 'error'], ['00:50', 'error'], ['01:00', 'ok'], ['02:03', 'ok']] }), false);
  });

  it('counts the evening tick of an audit done around midnight', async () => {
    assert.equal(await done(at('00:20'), { ticked: EVENING }), true);
  });
});
