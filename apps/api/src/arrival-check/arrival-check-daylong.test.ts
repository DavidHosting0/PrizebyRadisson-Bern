import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ARRIVAL_CHECK_WATCH_MAX_AGE_MS,
  businessDateFromSyncOverview,
  businessDateIso,
  initialKnownIds,
  isArrivalCheckDaylongEnabled,
  pickNewBookings,
  watchEndReasonFor,
} from './arrival-check-daylong';
import { ArrivalCheckService } from './arrival-check.service';

const TODAY = '2026-12-12';
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('day-long arrival check rules', () => {
  it('reads the business date of a @db.Date and of a sync overview', () => {
    assert.equal(businessDateIso(day(TODAY)), TODAY);
    assert.equal(businessDateIso(null), null);
    assert.equal(businessDateFromSyncOverview({ checkInBusinessDateIso: '2026-12-13' }), '2026-12-13');
    assert.equal(businessDateFromSyncOverview({ checkInBusinessDateIso: '2026-12-13T00:00:00' }), '2026-12-13');
    assert.equal(businessDateFromSyncOverview({}), null);
    assert.equal(businessDateFromSyncOverview(null), null);
    assert.equal(businessDateFromSyncOverview([]), null);
  });

  it('can be switched off with ARRIVAL_CHECK_DAYLONG=false', () => {
    assert.equal(isArrivalCheckDaylongEnabled({}), true);
    assert.equal(isArrivalCheckDaylongEnabled({ ARRIVAL_CHECK_DAYLONG: 'false' }), false);
    assert.equal(isArrivalCheckDaylongEnabled({ ARRIVAL_CHECK_DAYLONG: ' FALSE ' }), false);
    assert.equal(isArrivalCheckDaylongEnabled({ ARRIVAL_CHECK_DAYLONG: 'true' }), true);
  });

  it('ends after the night audit, not before', () => {
    const startedAt = new Date('2026-12-12T06:00:00Z');
    const now = new Date('2026-12-12T20:00:00Z');
    assert.equal(
      watchEndReasonFor({ runBusinessDate: TODAY, latestBusinessDate: TODAY, startedAt, now }),
      null,
    );
    assert.equal(
      watchEndReasonFor({ runBusinessDate: TODAY, latestBusinessDate: null, startedAt, now }),
      null,
    );
    assert.equal(
      watchEndReasonFor({ runBusinessDate: TODAY, latestBusinessDate: '2026-12-13', startedAt, now }),
      'NIGHT_AUDIT',
    );
    // A sync for an earlier date (manual sync with a date) does not end it.
    assert.equal(
      watchEndReasonFor({ runBusinessDate: TODAY, latestBusinessDate: '2026-12-11', startedAt, now }),
      null,
    );
  });

  it('stops after a day and a half as a safety net', () => {
    const startedAt = new Date('2026-12-12T06:00:00Z');
    const late = new Date(startedAt.getTime() + ARRIVAL_CHECK_WATCH_MAX_AGE_MS + 1);
    assert.equal(
      watchEndReasonFor({ runBusinessDate: TODAY, latestBusinessDate: TODAY, startedAt, now: late }),
      'TIMEOUT',
    );
    assert.equal(
      watchEndReasonFor({ runBusinessDate: null, latestBusinessDate: TODAY, startedAt, now: startedAt }),
      'TIMEOUT',
    );
  });

  it('picks only new bookings of the business date', () => {
    const picked = pickNewBookings({
      arrivals: [
        { reservationId: '300', checkInBusinessDate: TODAY, arrivalCheckCompletedAt: null },
        { reservationId: '100', checkInBusinessDate: TODAY, arrivalCheckCompletedAt: null },
        { reservationId: '200', checkInBusinessDate: TODAY, arrivalCheckCompletedAt: null },
        { reservationId: '400', checkInBusinessDate: TODAY, arrivalCheckCompletedAt: new Date() },
        { reservationId: '500', checkInBusinessDate: '2026-12-13', arrivalCheckCompletedAt: null },
        { reservationId: '600', checkInBusinessDate: TODAY, arrivalCheckCompletedAt: null },
        { reservationId: ' ', checkInBusinessDate: TODAY, arrivalCheckCompletedAt: null },
      ],
      businessDate: TODAY,
      knownIds: ['200'],
      handledToday: ['600'],
    });
    assert.deepEqual(picked, ['100', '300']);
  });

  it('knows the whole arrivals list at start, selected or not', () => {
    assert.deepEqual(
      initialKnownIds({ currentArrivals: ['1', '2', '3'], selected: ['2'] }),
      ['1', '2', '3'],
    );
  });

  it('keeps bookings that came in after the earlier watch open when taking over', () => {
    // Earlier run knew 1–3 and added 4. Booking 5 arrived since and is still open.
    const known = initialKnownIds({
      currentArrivals: ['1', '2', '3', '4', '5'],
      selected: ['2'],
      takeOver: { knownIds: ['1', '2', '3'], itemIds: ['1', '4'] },
    });
    assert.deepEqual(known, ['1', '2', '3', '4']);
    assert.deepEqual(
      pickNewBookings({
        arrivals: ['1', '2', '3', '4', '5'].map((reservationId) => ({
          reservationId,
          checkInBusinessDate: TODAY,
          arrivalCheckCompletedAt: null,
        })),
        businessDate: TODAY,
        knownIds: known,
      }),
      ['5'],
    );
  });
});

// ---------------------------------------------------------------------------
// Scheduler tick against an in-memory database (no EMMA, no network).

type Run = {
  id: string;
  hotelId: string;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  watching: boolean;
  businessDate: Date | null;
  startedAt: Date;
  finishedAt: Date | null;
  watchKnownIds: string[];
  watchLastCheckAt: Date | null;
  watchEndedAt: Date | null;
  watchEndReason: string | null;
};
type Item = {
  id: string;
  runId: string;
  reservationId: string;
  hotelId: string;
  status: string;
  paymentStatus: string | null;
  autoAddedAt: Date | null;
};
type Snap = {
  reservationId: string;
  hotelId: string;
  inTodayArrivals: boolean;
  checkInBusinessDate: Date | null;
  arrivalCheckCompletedAt: Date | null;
};

function fakeDb(init: { runs: Run[]; items: Item[]; snaps: Snap[]; syncDate: string }) {
  const { runs, items, snaps } = init;
  let syncDate = init.syncDate;
  let seq = 0;
  const sameDay = (a: Date | null, b: Date | null) =>
    (a?.toISOString() ?? null) === (b?.toISOString() ?? null);
  const runMatches = (r: Run, w: Record<string, any> = {}) => {
    if (w.id !== undefined && r.id !== w.id) return false;
    if (w.hotelId !== undefined && r.hotelId !== w.hotelId) return false;
    if (w.watching !== undefined && r.watching !== w.watching) return false;
    if (w.status?.not && r.status === w.status.not) return false;
    if (w.items?.some?.status) {
      if (!items.some((i) => i.runId === r.id && i.status === w.items.some.status)) return false;
    }
    if (w.OR) {
      return w.OR.some((o: Record<string, any>) =>
        o.businessDate !== undefined
          ? sameDay(r.businessDate, o.businessDate)
          : r.startedAt >= o.startedAt.gte,
      );
    }
    return true;
  };
  const prisma = {
    arrivalCheckRun: {
      findMany: async ({ where }: any) => runs.filter((r) => runMatches(r, where)),
      findUnique: async ({ where }: any) => runs.find((r) => r.id === where.id) ?? null,
      update: async ({ where, data }: any) => {
        const r = runs.find((x) => x.id === where.id)!;
        Object.assign(r, data);
        return r;
      },
      updateMany: async ({ where, data }: any) => {
        const hit = runs.filter((r) => runMatches(r, where));
        hit.forEach((r) => Object.assign(r, data));
        return { count: hit.length };
      },
    },
    arrivalCheckRunItem: {
      findMany: async ({ where }: any) =>
        items.filter((i) => {
          if (where.runId !== undefined && i.runId !== where.runId) return false;
          if (where.status !== undefined && i.status !== where.status) return false;
          if (where.hotelId !== undefined && i.hotelId !== where.hotelId) return false;
          if (where.reservationId?.in && !where.reservationId.in.includes(i.reservationId)) return false;
          if (where.run) {
            const run = runs.find((r) => r.id === i.runId)!;
            if (!runMatches(run, where.run)) return false;
          }
          return true;
        }),
      createMany: async ({ data }: any) => {
        for (const d of data) {
          if (items.some((i) => i.runId === d.runId && i.reservationId === d.reservationId)) continue;
          items.push({ id: `item-${++seq}`, status: 'PENDING', paymentStatus: null, autoAddedAt: null, ...d });
        }
        return { count: data.length };
      },
    },
    reservationSnapshot: {
      findMany: async ({ where }: any) =>
        snaps.filter((s) => s.hotelId === where.hotelId && s.inTodayArrivals === where.inTodayArrivals),
      findUnique: async ({ where }: any) =>
        snaps.find((s) => s.reservationId === where.hotelId_reservationId.reservationId) ?? null,
    },
    reservationSyncRun: {
      findFirst: async () => ({ overview: { checkInBusinessDateIso: syncDate } }),
    },
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  };
  return { prisma, setSyncDate: (d: string) => (syncDate = d) };
}

function watchingRun(over: Partial<Run> = {}): Run {
  return {
    id: 'run-1',
    hotelId: 'H',
    status: 'COMPLETED',
    watching: true,
    businessDate: day(TODAY),
    startedAt: new Date('2026-12-12T07:00:00Z'),
    finishedAt: new Date('2026-12-12T07:10:00Z'),
    watchKnownIds: ['A', 'B', 'F'],
    watchLastCheckAt: null,
    watchEndedAt: null,
    watchEndReason: null,
    ...over,
  };
}

function arrival(reservationId: string, over: Partial<Snap> = {}): Snap {
  return {
    reservationId,
    hotelId: 'H',
    inTodayArrivals: true,
    checkInBusinessDate: day(TODAY),
    arrivalCheckCompletedAt: null,
    ...over,
  };
}

function serviceWith(prisma: unknown) {
  const service = new ArrivalCheckService(
    prisma as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  const executed: string[] = [];
  // EMMA work is out of scope here: record which runs would be processed.
  (service as unknown as { executeRun: (id: string) => Promise<unknown> }).executeRun = async (id) => {
    executed.push(id);
    return null;
  };
  return { service, executed };
}

describe('day-long arrival check scheduler', () => {
  const now = new Date('2026-12-12T15:00:00Z');

  it('adds a new booking, leaves known and failed ones alone, then processes it', async () => {
    const run = watchingRun();
    const items: Item[] = [
      { id: 'i-a', runId: 'run-1', reservationId: 'A', hotelId: 'H', status: 'COMPLETED', paymentStatus: null, autoAddedAt: null },
      { id: 'i-f', runId: 'run-1', reservationId: 'F', hotelId: 'H', status: 'FAILED', paymentStatus: null, autoAddedAt: null },
    ];
    const db = fakeDb({
      runs: [run],
      items,
      snaps: [arrival('A'), arrival('B'), arrival('F'), arrival('NEW')],
      syncDate: TODAY,
    });
    const { service, executed } = serviceWith(db.prisma);

    await service.runWatchTick(now);

    const added = items.filter((i) => i.autoAddedAt);
    assert.deepEqual(added.map((i) => i.reservationId), ['NEW']);
    assert.equal(added[0].status, 'PENDING');
    assert.equal(items.find((i) => i.reservationId === 'F')!.status, 'FAILED');
    assert.equal(run.status, 'RUNNING');
    assert.equal(run.finishedAt, null);
    assert.deepEqual(run.watchKnownIds, ['A', 'B', 'F', 'NEW']);
    assert.deepEqual(executed, ['run-1']);

    // Next tick: nothing new, NEW is known now and never added twice.
    items.find((i) => i.reservationId === 'NEW')!.status = 'FAILED';
    executed.length = 0;
    await service.runWatchTick(new Date(now.getTime() + 180_000));
    assert.equal(items.filter((i) => i.reservationId === 'NEW').length, 1);
    assert.deepEqual(executed, []);
  });

  it('does not take a booking another run already had today', async () => {
    const run = watchingRun();
    const other: Run = { ...watchingRun(), id: 'run-0', watching: false, watchKnownIds: [] };
    const items: Item[] = [
      { id: 'i-x', runId: 'run-0', reservationId: 'X', hotelId: 'H', status: 'NEEDS_MANUAL', paymentStatus: null, autoAddedAt: null },
    ];
    const db = fakeDb({ runs: [other, run], items, snaps: [arrival('X')], syncDate: TODAY });
    const { service, executed } = serviceWith(db.prisma);

    await service.runWatchTick(now);

    assert.equal(items.length, 1);
    assert.ok(run.watchKnownIds.includes('X'));
    assert.deepEqual(executed, []);
  });

  it('skips bookings already marked done and arrivals of another date', async () => {
    const run = watchingRun();
    const items: Item[] = [];
    const db = fakeDb({
      runs: [run],
      items,
      snaps: [
        arrival('DONE', { arrivalCheckCompletedAt: new Date() }),
        arrival('OLD', { checkInBusinessDate: day('2026-12-11') }),
      ],
      syncDate: TODAY,
    });
    const { service } = serviceWith(db.prisma);

    await service.runWatchTick(now);

    assert.equal(items.length, 0);
    assert.ok(run.watchLastCheckAt);
  });

  it('ends at the night audit and adds nothing', async () => {
    const run = watchingRun();
    const items: Item[] = [];
    const db = fakeDb({ runs: [run], items, snaps: [arrival('NEW')], syncDate: '2026-12-13' });
    const { service, executed } = serviceWith(db.prisma);

    await service.runWatchTick(now);

    assert.equal(run.watching, false);
    assert.equal(run.watchEndReason, 'NIGHT_AUDIT');
    assert.ok(run.watchEndedAt);
    assert.equal(items.length, 0);
    assert.deepEqual(executed, []);
  });

  it('does nothing when switched off', async () => {
    const run = watchingRun();
    const items: Item[] = [];
    const db = fakeDb({ runs: [run], items, snaps: [arrival('NEW')], syncDate: TODAY });
    const { service } = serviceWith(db.prisma);
    const before = process.env.ARRIVAL_CHECK_DAYLONG;
    process.env.ARRIVAL_CHECK_DAYLONG = 'false';
    try {
      await service.runWatchTick(now);
    } finally {
      if (before === undefined) delete process.env.ARRIVAL_CHECK_DAYLONG;
      else process.env.ARRIVAL_CHECK_DAYLONG = before;
    }
    assert.equal(items.length, 0);
    assert.equal(run.watching, true);
  });
});
