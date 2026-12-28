import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { OpenBalance } from '@housekeeping/shared';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import type { EmmaService } from '../emma/emma.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { RoomGuestStayService } from '../room-management/room-guest-stay.service';
import { OpenBalanceService } from './open-balance.service';
import { buildReservationFolioBundle, encryptFolioBundle } from './reservation-folio-bundle';
import { buildSensitivePayload, encryptSensitivePayload } from './reservation-sensitive';
import { ReservationsService } from './reservations.service';

Logger.overrideLogger(false);
const cipher = new SecretCipherService({ get: () => 'test-key' } as unknown as ConfigService);

const open = (amount: number): OpenBalance => ({ amount, currency: 'CHF', byFolio: [{ folio: '01', amount }] });
const folioBundle = (due: string) =>
  buildReservationFolioBundle({
    reservation: { ReservationId: 'T1', Currency: 'CHF', Folios: { results: [{ Id: '01', AmountDue: due }] } },
    remarks: null,
    depositConcepts: [],
    fetchedAt: new Date(),
  });

type Row = {
  id: string;
  reservationId: string;
  openBalance?: number;
  openBalanceFetchedAt: Date | null;
  folioEnc?: string;
  folioFetchedAt?: Date | null;
};

const MAX_AGE = 15 * 60_000;

/** Keeps `rows` in memory. findMany answers the two questions the service asks. */
function setup(
  rows: Row[],
  answer: (ids: string[]) => Map<string, OpenBalance> | Promise<Map<string, OpenBalance>>,
  auditDone = true,
) {
  const asked: string[][] = [];
  const prisma = {
    shiftHandoverTemplateTask: { findMany: async () => [] },
    shiftHandoverState: { findUnique: async () => null },
    shiftHandoverLog: { findFirst: async () => (auditDone ? { id: 'log' } : null) },
    reservationSyncRun: { findMany: async () => [] },
    reservationSnapshot: {
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        where.folioFetchedAt
          ? rows.filter((r) => !r.openBalanceFetchedAt && r.folioFetchedAt)
          : rows
              .filter((r) => !r.openBalanceFetchedAt || r.openBalanceFetchedAt.getTime() < Date.now() - MAX_AGE)
              .sort((a, b) => (a.openBalanceFetchedAt?.getTime() ?? 0) - (b.openBalanceFetchedAt?.getTime() ?? 0)),
      findUnique: async ({ where }: { where: { id: string } }) => rows.find((r) => r.id === where.id),
      updateMany: async ({ where, data }: { where: Record<string, any>; data: Partial<Row> }) => {
        const row = rows.find((r) => r.reservationId === where.reservationId)!;
        const before: Date = where.OR[1].openBalanceFetchedAt.lt;
        if (row.openBalanceFetchedAt && row.openBalanceFetchedAt >= before) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
    },
  } as unknown as PrismaService;
  const emma = {
    fetchOpenBalancesFromEmma: async (ids: string[]) => {
      asked.push(ids);
      return answer(ids);
    },
  } as unknown as EmmaService;
  return { service: new OpenBalanceService(prisma, cipher, emma), asked };
}

const row = (n: number, over: Partial<Row> = {}): Row => ({
  id: `id-${n}`,
  reservationId: `T${n}`,
  openBalanceFetchedAt: null,
  ...over,
});

describe('open balances of the current guests', () => {
  it('reads missing and old amounts, not fresh ones', async () => {
    const rows = [
      row(1, { openBalanceFetchedAt: new Date(Date.now() - 60_000), openBalance: 5 }),
      row(2, { openBalanceFetchedAt: new Date(Date.now() - 20 * 60_000), openBalance: 5 }),
      row(3),
    ];
    const { service, asked } = setup(rows, (ids) => new Map(ids.map((id) => [id, open(9)])));
    assert.deepEqual(await service.refresh('H'), { asked: 2, stored: 2 });
    assert.deepEqual(asked, [['T3', 'T2']]);
    assert.deepEqual(rows.map((r) => r.openBalance), [5, 9, 9]);
  });

  it('keeps the last amount when EMMA does not answer, and does not ask for it every round', async () => {
    const rows = [row(1, { openBalance: 7, openBalanceFetchedAt: new Date(0) }), row(2)];
    const { service, asked } = setup(rows, () => new Map([['T2', open(3)]]));
    await service.refresh('H');
    await service.refresh('H');
    assert.equal(rows[0].openBalance, 7);
    assert.equal(asked.length, 1);
  });

  it('does not overwrite what the arrival check has stored in the meantime', async () => {
    const rows = [row(1)];
    const { service } = setup(rows, async (ids) => {
      await new Promise((r) => setTimeout(r, 5));
      Object.assign(rows[0], { openBalance: 0, openBalanceFetchedAt: new Date() });
      return new Map(ids.map((id) => [id, open(118.18)]));
    });
    assert.deepEqual(await service.refresh('H'), { asked: 1, stored: 0 });
    assert.equal(rows[0].openBalance, 0);
  });

  it('leaves EMMA alone while the night audit runs, and goes on when it is done', async () => {
    const answer = (ids: string[]) => new Map(ids.map((id) => [id, open(9)]));
    // 03:00 in Bern.
    mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-28T02:00:00.000Z') });
    try {
      assert.deepEqual(await setup([row(1)], answer, false).service.refresh('H'), { asked: 0, stored: 0 });
      assert.deepEqual(await setup([row(1)], answer, true).service.refresh('H'), { asked: 1, stored: 1 });
    } finally {
      mock.timers.reset();
    }
  });

  it('takes the amount from a stored folio even while EMMA is away', async () => {
    const readAt = new Date('2026-12-28T10:00:00.000Z');
    const rows = [row(1, { folioEnc: encryptFolioBundle(cipher, folioBundle('42.500000')), folioFetchedAt: readAt })];
    const { service } = setup(rows, () => Promise.reject(new Error('EMMA away')));
    await assert.rejects(service.refresh('H'), /EMMA away/);
    assert.equal(rows[0].openBalance, 42.5);
    assert.equal(rows[0].openBalanceFetchedAt, readAt);
  });
});

describe('open balance of one reservation', () => {
  it('is stored with the folio and untouched by the list sync, which has no amounts', async () => {
    const writes: Record<string, unknown>[] = [];
    // Encrypted anew every time, as in every sync: the same guest never looks the same.
    const sensitive = () =>
      encryptSensitivePayload(cipher, buildSensitivePayload({ ReservationId: 'T1' }, new Logger('t')));
    const upsert = {
      hotelId: 'CHBRNPR',
      reservationId: 'T1',
      arrivalDate: new Date('2026-12-28T00:00:00.000Z'),
      departureDate: new Date('2026-12-30T00:00:00.000Z'),
      roomId: '201',
      checkIn: false,
      checkOut: false,
      checkInQueue: false,
      nightsStay: 2,
      roomType: null,
      mealPlan: null,
      tier: null,
      numPax: 1,
      sensitiveEnc: sensitive(),
      syncedAt: new Date(),
    };
    const stored = { ...upsert, sensitiveEnc: sensitive(), id: 'id-1', inTodayArrivals: true, inCheckInDone: false, checkInBusinessDate: null };
    const prisma = {
      reservationSnapshot: {
        findMany: async () => [stored],
        findUnique: async () => stored,
        update: async ({ data }: { data: Record<string, unknown> }) => writes.push(data),
        updateMany: async () => ({ count: 0 }),
      },
      reservationSyncRun: { create: async () => ({ id: 'run' }), update: async () => ({}) },
    } as unknown as PrismaService;
    const emma = {
      broadcastIntegrationStatus: async () => undefined,
      fetchReservationFolioFromEmma: async () => ({ upsert, bundle: folioBundle('126.780000') }),
      fetchReservationRowsFromEmma: async () => ({
        rows: [upsert],
        membership: {
          checkInBusinessDateIso: '2026-12-28',
          arrivalsReservationIds: ['T1'],
          queueReservationIds: [],
          checkInsDoneReservationIds: [],
        },
        result: { hotelId: 'CHBRNPR', tabs: { arrivals: 1, queue: 0, checkInsDone: 0, inhouse: 0 }, inhouseList: 0, overview: null },
      }),
    } as unknown as EmmaService;
    const stays = { recordFromSync: async () => undefined } as unknown as RoomGuestStayService;
    const service = new ReservationsService(prisma, cipher, emma, stays);

    await service.fetchFolioFromEmma('T1');
    await service.syncFromEmma();

    const [folio, sync] = writes;
    assert.equal(writes.length, 2);
    assert.equal(folio.openBalance, 126.78);
    assert.equal(folio.openBalanceCurrency, 'CHF');
    assert.ok(folio.openBalanceFetchedAt instanceof Date);
    assert.ok(sync.sensitiveEnc);
    assert.deepEqual(Object.keys(sync).filter((k) => k.startsWith('openBalance')), []);
  });
});
