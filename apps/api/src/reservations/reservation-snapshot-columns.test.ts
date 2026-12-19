import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import type { EmmaService } from '../emma/emma.service';
import type { ReservationUpsertRow } from '../emma/emma-reservation-sync';
import type { PrismaService } from '../prisma/prisma.service';
import { RoomGuestStayService } from '../room-management/room-guest-stay.service';
import { buildSensitivePayload, encryptSensitivePayload } from './reservation-sensitive';
import { ReservationsService } from './reservations.service';

/**
 * detailEnc and folioEnc can be MBs per reservation. Reading them for many reservations at once
 * took the API over its memory limit (PM2 then restarts it), so lists must leave them out.
 */
const cipher = new SecretCipherService({ get: () => 'test-key' } as unknown as ConfigService);

type Call = { method: string; args: Record<string, any> };

function snapshot(i: number) {
  const reservationId = `T${i}`;
  return {
    id: `id-${i}`,
    hotelId: 'CHBRNPR',
    reservationId,
    arrivalDate: new Date('2026-12-18T00:00:00.000Z'),
    departureDate: new Date('2026-12-20T00:00:00.000Z'),
    roomId: String(100 + i),
    checkIn: true,
    checkOut: false,
    checkInQueue: false,
    nightsStay: 2,
    roomType: null,
    mealPlan: null,
    tier: null,
    numPax: 1,
    sensitiveEnc: encryptSensitivePayload(
      cipher,
      buildSensitivePayload({ ReservationId: reservationId }, new Logger('test')),
    ),
    syncedAt: new Date('2026-12-19T10:00:00.000Z'),
    inTodayArrivals: false,
    inCheckInDone: false,
    checkInBusinessDate: null,
  };
}

/** Records the calls on reservationSnapshot and answers from `rows`. */
function fakePrisma(rows: ReturnType<typeof snapshot>[], staysFor: string[] = []) {
  const calls: Call[] = [];
  const createdStays: string[] = [];
  const snapshots = {
    findMany: async (args: Record<string, any>) => {
      calls.push({ method: 'findMany', args });
      const ids: string[] | undefined = args.where?.id?.in;
      return ids ? rows.filter((r) => ids.includes(r.id)) : rows;
    },
    create: async (args: Record<string, any>) => calls.push({ method: 'create', args }),
    update: async (args: Record<string, any>) => calls.push({ method: 'update', args }),
    updateMany: async () => ({ count: 0 }),
  };
  const prisma = {
    reservationSnapshot: snapshots,
    reservationSyncRun: { create: async () => ({ id: 'run' }), update: async () => ({}) },
    room: { findFirst: async () => null },
    roomGuestStay: {
      findMany: async () => staysFor.map((reservationId) => ({ reservationId })),
      findFirst: async () => null,
      create: async ({ data }: { data: { reservationId: string } }) => createdStays.push(data.reservationId),
      updateMany: async () => ({ count: 0 }),
    },
  } as unknown as PrismaService;
  return { prisma, calls, createdStays };
}

function assertNoLargeColumns(call: Call) {
  assert.ok(call.args.select, `${call.method} without select returns every column`);
  assert.equal(call.args.select.detailEnc, undefined);
  assert.equal(call.args.select.folioEnc, undefined);
}

describe('large reservation columns', () => {
  it('the EMMA sync neither reads nor gets them back', async () => {
    const stored = [snapshot(1)];
    const { prisma, calls } = fakePrisma(stored);
    const toRow = ({ id, inTodayArrivals, inCheckInDone, checkInBusinessDate, ...row }: ReturnType<typeof snapshot>) =>
      row as ReservationUpsertRow;
    const emma = {
      broadcastIntegrationStatus: async () => undefined,
      fetchReservationRowsFromEmma: async () => ({
        rows: [toRow(stored[0]), toRow(snapshot(2))],
        membership: {
          checkInBusinessDateIso: '2026-12-19',
          arrivalsReservationIds: [],
          queueReservationIds: [],
          checkInsDoneReservationIds: [],
        },
        result: { hotelId: 'CHBRNPR', tabs: { arrivals: 0, queue: 0, checkInsDone: 0, inhouse: 2 }, inhouseList: 2, overview: null },
      }),
    } as unknown as EmmaService;
    const service = new ReservationsService(prisma, cipher, emma, new RoomGuestStayService(prisma, cipher));

    const result = await service.syncFromEmma();

    assert.equal(result.upserted, 2);
    assert.deepEqual(calls.map((c) => c.method).sort(), ['create', 'findMany', 'update']);
    calls.forEach(assertNoLargeColumns);
  });

  it('the start-up backfill reads only reservations without a guest stay, in steps', async () => {
    const rows = Array.from({ length: 450 }, (_, i) => snapshot(i));
    const { prisma, calls, createdStays } = fakePrisma(rows, ['T0', 'T1']);

    assert.equal(await new RoomGuestStayService(prisma, cipher).backfillFromSnapshots(), 448);

    calls.forEach(assertNoLargeColumns);
    const steps = calls.slice(1).map((c) => c.args.where.id.in.length);
    assert.deepEqual(steps, [200, 200, 48]);
    assert.equal(new Set(createdStays).size, 448);
    assert.ok(!createdStays.includes('T0'));
  });

  it('the start-up backfill reads no rows when every reservation has a guest stay', async () => {
    const rows = [snapshot(0), snapshot(1)];
    const { prisma, calls } = fakePrisma(rows, ['T0', 'T1']);
    assert.equal(await new RoomGuestStayService(prisma, cipher).backfillFromSnapshots(), 0);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].args.select, { id: true, reservationId: true });
  });

  it('every findMany on ReservationSnapshot names its columns', () => {
    const root = path.join(__dirname, '..');
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(
      (f) => f.endsWith('.ts') && !f.endsWith('.test.ts'),
    );
    const open: string[] = [];
    let found = 0;
    for (const file of files) {
      const text = readFileSync(path.join(root, file), 'utf8');
      for (const match of text.matchAll(/reservationSnapshot\s*\.findMany\(/g)) {
        found++;
        let depth = 1;
        let end = match.index + match[0].length;
        while (depth > 0 && end < text.length) {
          if (text[end] === '(') depth++;
          else if (text[end] === ')') depth--;
          end++;
        }
        if (!/\bselect\b/.test(text.slice(match.index, end))) {
          open.push(`${file}:${text.slice(0, match.index).split('\n').length}`);
        }
      }
    }
    assert.ok(found > 5);
    assert.deepEqual(open, []);
  });
});
