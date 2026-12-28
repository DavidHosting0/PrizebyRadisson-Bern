import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { buildSensitivePayload, encryptSensitivePayload } from '../reservations/reservation-sensitive';
import { FrontOfficeBackupService } from './front-office-backup.service';

const cipher = new SecretCipherService({ get: () => 'test-key' } as unknown as ConfigService);
const NOON = new Date('2026-12-28T11:00:00.000Z');

/** Invented guests. */
function snapshot(n: number, over: Record<string, unknown> = {}) {
  const { name = `Testgast ${n}`, ...rest } = over;
  return {
    id: `id-${n}`,
    reservationId: `090000000${n}`,
    roomId: String(200 + n),
    arrivalDate: new Date('2026-12-28T00:00:00.000Z'),
    departureDate: new Date('2026-12-30T00:00:00.000Z'),
    checkIn: false,
    checkOut: false,
    checkInQueue: false,
    inTodayArrivals: true,
    sensitiveEnc: encryptSensitivePayload(cipher, buildSensitivePayload({ MainGuestName: name }, new Logger('t'))),
    openBalance: null,
    openBalanceCurrency: null,
    openBalanceByFolio: null,
    openBalanceFetchedAt: null,
    syncedAt: NOON,
    ...rest,
  };
}

async function overview(
  current: ReturnType<typeof snapshot>[],
  opts: { now?: Date; late?: ReturnType<typeof snapshot>[]; auditTicked?: boolean } = {},
) {
  const now = opts.now ?? NOON;
  const lateQueries: Record<string, any>[] = [];
  const prisma = {
    room: { findMany: async () => [] },
    reservationSnapshot: {
      findMany: async (args: Record<string, any>) => {
        if (!args.where.arrivalDate) return current;
        lateQueries.push(args.where);
        return opts.late ?? [];
      },
    },
    reservationSyncRun: {
      findFirst: async () => ({ status: 'ok', startedAt: NOON, finishedAt: NOON }),
      findMany: async () => [],
    },
    shiftHandoverTemplateTask: { findMany: async () => [{ id: 'audit' }] },
    shiftHandoverState: {
      findUnique: async () => ({
        completions: opts.auditTicked ? { audit: { completed: true, completedAt: now.toISOString() } } : {},
      }),
    },
    shiftHandoverLog: { findFirst: async () => null },
  };
  const service = new FrontOfficeBackupService(
    prisma as never,
    cipher,
    {} as never,
    { getState: async () => ({ active: true }) } as never,
    { getEmmaRoomStatusSyncMeta: async () => ({}) } as never,
  );
  mock.timers.enable({ apis: ['Date'], now });
  try {
    return { report: await service.getOverview({ role: 'ADMIN' } as never), lateQueries };
  } finally {
    mock.timers.reset();
  }
}

describe('backup report', () => {
  it('shows the open amount for arrivals and for guests in the house', async () => {
    const paid = { openBalance: 0, openBalanceCurrency: 'CHF', openBalanceFetchedAt: NOON };
    const { report } = await overview([
      snapshot(1, { ...paid, openBalance: 8.6, openBalanceByFolio: [{ folio: '01', amount: 8.6 }] }),
      snapshot(2, { ...paid, checkIn: true, inTodayArrivals: false, openBalance: '1234.5' }),
      snapshot(3, paid),
    ]);
    assert.deepEqual(report.pendingCheckIn.map((r) => [r.balance, r.balanceOpen]), [
      ['8.60 CHF', true],
      ['0.00 CHF', false],
    ]);
    assert.deepEqual(report.pendingCheckIn[0].balanceFolios, []);
    assert.match(report.checkedIn[0].balance ?? '', /^1.234\.50 CHF$/);
    assert.equal(report.checkedIn[0].balanceFetchedAt, NOON.toISOString());
  });

  it('separates what the guest pays from what the company or portal pays', async () => {
    const byFolio = [
      { folio: '01', amount: 8.6 },
      { folio: '02', amount: 118.18 },
      { folio: '03', amount: 0 },
    ];
    const { report } = await overview([snapshot(1, { openBalance: 126.78, openBalanceByFolio: byFolio, openBalanceFetchedAt: NOON })]);
    assert.deepEqual(report.pendingCheckIn[0].balanceFolios, [
      { folio: '01', amount: '8.60' },
      { folio: '02', amount: '118.18' },
    ]);
  });

  it('gives no age for an amount it does not know', async () => {
    const [row] = (await overview([snapshot(1)])).report.pendingCheckIn;
    assert.equal(row.balance, null);
    assert.equal(row.balanceFetchedAt, null);
  });

  it('lists guests without a name at the end instead of mixing up the order', async () => {
    const { report } = await overview([
      snapshot(1, { name: 'Zorn' }),
      snapshot(2, { name: null }),
      snapshot(3, { name: 'Abel' }),
      snapshot(4, { sensitiveEnc: 'not readable' }),
      snapshot(5, { name: 'Meier' }),
    ]);
    assert.deepEqual(
      report.pendingCheckIn.map((r) => r.mainGuestName ?? r.reservationId),
      ['Abel', 'Meier', 'Zorn', '0900000002', '0900000004'],
    );
  });

  it('keeps the late arrivals of yesterday, on top, until the night audit is done', async () => {
    const late = [snapshot(8, { inTodayArrivals: false, arrivalDate: new Date('2026-12-27T00:00:00.000Z') })];
    // 03:00 in Bern.
    const now = new Date('2026-12-28T02:00:00.000Z');
    const night = await overview([snapshot(1)], { now, late });
    assert.deepEqual(night.report.pendingCheckIn.map((r) => r.arrivalDate), ['2026-12-27', '2026-12-28']);
    const [where] = night.lateQueries;
    assert.equal(where.arrivalDate.toISOString(), '2026-12-27T00:00:00.000Z');
    assert.equal(where.checkIn, false);
    assert.equal(where.syncedAt.gte, NOON);

    const audited = await overview([snapshot(1)], { now, late, auditTicked: true });
    assert.deepEqual(audited.report.pendingCheckIn.map((r) => r.arrivalDate), ['2026-12-28']);

    const morning = await overview([snapshot(1)], { now: new Date('2026-12-28T06:00:00.000Z'), late });
    assert.equal(morning.report.pendingCheckIn.length, 1);
    assert.equal(morning.lateQueries.length, 0);
  });
});
