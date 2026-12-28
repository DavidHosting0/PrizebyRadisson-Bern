import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { RoomSuggestionLock } from '@prisma/client';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import type { PrismaService } from '../prisma/prisma.service';
import { RoomStatusService } from '../rooms/room-status.service';
import { buildSensitivePayload, dateOnlyFromIso, encryptSensitivePayload, todayIsoDate } from './reservation-sensitive';
import type { ReservationsService } from './reservations.service';
import { RoomHoldsService } from './room-holds.service';
import { RoomSuggestionService, groupKeys, sortLocks } from './room-suggestion.service';

/** All guests and bookings are invented. */
const HOTEL = 'CHBRNPR';
const cipher = new SecretCipherService({ get: () => 'test-key' } as unknown as ConfigService);
const today = todayIsoDate();
const day = (offset: number) => {
  const date = dateOnlyFromIso(today);
  date.setUTCDate(date.getUTCDate() + offset);
  return date;
};
const iso = (offset: number) => day(offset).toISOString().slice(0, 10);

type Row = Record<string, any>;

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, expected]) => {
    if (key === 'OR') return (expected as Row[]).some((item) => matches(row, item));
    if (key === 'hotelId_reservationId') return matches(row, expected as Row);
    const value = row[key] instanceof Date ? row[key].getTime() : (row[key] ?? null);
    const plain = (x: unknown) => (x instanceof Date ? x.getTime() : x);
    if (expected === null || typeof expected !== 'object' || expected instanceof Date) return value === plain(expected);
    const rule = expected as Row;
    if ('in' in rule && !rule.in.includes(value)) return false;
    if ('not' in rule && value === plain(rule.not)) return false;
    if ('gte' in rule && !(value >= (plain(rule.gte) as number))) return false;
    if ('lte' in rule && !(value <= (plain(rule.lte) as number))) return false;
    if ('gt' in rule && !(value > (plain(rule.gt) as number))) return false;
    if ('lt' in rule && !(value < (plain(rule.lt) as number))) return false;
    return true;
  });
}

/** Just enough of Prisma to run the service on arrays. */
function table(rows: Row[]) {
  let next = 0;
  const touch = (row: Row, data: Row) => Object.assign(row, data, { updatedAt: new Date() });
  return {
    rows,
    findMany: async ({ where }: Row = {}) => rows.filter((row) => matches(row, where)).map((row) => ({ ...row })),
    findUnique: async ({ where }: Row) => rows.find((row) => matches(row, where)) ?? null,
    aggregate: async ({ where }: Row = {}) => {
      const found = rows.filter((row) => matches(row, where));
      const newest = found.reduce<Date | null>((max, r) => (!max || r.updatedAt > max ? r.updatedAt : max), null);
      return { _count: found.length, _max: { updatedAt: newest, cleaningDeclaredAt: null } };
    },
    create: async ({ data }: Row) => {
      const row = { id: `new-${next++}`, createdAt: new Date(), updatedAt: new Date(), ...data };
      rows.push(row);
      return row;
    },
    createMany: async ({ data }: Row) => {
      for (const item of data) rows.push({ id: `new-${next++}`, updatedAt: new Date(), ...item });
    },
    update: async ({ where, data }: Row) => touch(rows.find((row) => matches(row, where))!, data),
    upsert: async ({ where, create, update }: Row) => {
      const row = rows.find((item) => matches(item, where));
      if (row) return touch(row, update);
      const made = { id: `new-${next++}`, updatedAt: new Date(), ...create };
      rows.push(made);
      return made;
    },
    deleteMany: async ({ where }: Row) => {
      for (let i = rows.length - 1; i >= 0; i--) if (matches(rows[i]!, where)) rows.splice(i, 1);
    },
  };
}

function snapshot(reservationId: string, partial: Row = {}, emma: Row = {}): Row {
  return {
    id: `id-${reservationId}`,
    hotelId: HOTEL,
    reservationId,
    roomId: null,
    arrivalDate: day(0),
    departureDate: day(1),
    nightsStay: 1,
    roomType: 'BSTD',
    tier: null,
    numPax: 2,
    checkIn: false,
    checkOut: false,
    checkInQueue: false,
    inTodayArrivals: true,
    inCheckInDone: false,
    detailFetchedAt: null,
    detailEnc: null,
    updatedAt: new Date(),
    sensitiveEnc: encryptSensitivePayload(
      cipher,
      buildSensitivePayload(
        { ReservationId: reservationId, MainGuestName: `Muster ${reservationId}`, ...emma },
        new Logger('test'),
      ),
    ),
    ...partial,
  };
}

function setup(snapshots: Row[], openRooms = ['624', '623', '524', '523']) {
  let syncs = 0;
  const reservationSnapshot = table(snapshots);
  const roomSuggestionLock = table([]);
  const roomHold = table([]);
  // Every room that is not listed is out of order, so the tests stay readable.
  const room = table(
    Array.from({ length: 24 }, (_, i) => [601 + i, 501 + i])
      .flat()
      .map((number) => ({
        roomNumber: String(number),
        outOfOrder: !openRooms.includes(String(number)),
        cleaningDeclaredAt: new Date(),
        metadata: { emma: { statusCode: 'IN' } },
        inspections: [{ passed: true, inspectedAt: new Date(Date.now() + 1_000) }],
        checklistStates: [],
        updatedAt: new Date(),
      })),
  );
  const prisma = {
    reservationSnapshot,
    roomSuggestionLock,
    roomHold,
    room,
    user: table([]),
    $transaction: async (steps: Promise<unknown>[]) => Promise.all(steps),
  } as unknown as PrismaService;
  const holds = new RoomHoldsService(prisma, cipher);
  const service = new RoomSuggestionService(
    prisma,
    cipher,
    new RoomStatusService(),
    { scheduleSyncOnView: () => void syncs++ } as unknown as ReservationsService,
    holds,
  );
  // Rooms of the other floors exist in the hotel but not in this table: take them away.
  const outside = (service as any).inventory.bind(service);
  (service as any).inventory = async (...args: unknown[]) =>
    (await outside(...args)).filter((item: Row) => /^[56]\d\d$/.test(item.roomNumber));
  return {
    service,
    holds,
    locks: roomSuggestionLock.rows,
    snapshot: (id: string) => snapshots.find((row) => row.reservationId === id)!,
    syncs: () => syncs,
  };
}

const roomOf = (items: Array<{ reservationId: string; suggestion: { roomNumber: string } | null }>, id: string) =>
  items.find((item) => item.reservationId === id)?.suggestion?.roomNumber;

describe('room suggestions: a guest keeps the room that was given out', () => {
  let hotel: ReturnType<typeof setup>;
  beforeEach(() => {
    hotel = setup([snapshot('A'), snapshot('B')]);
  });

  it('takes an assigned guest off the list at once and never offers the room again', async () => {
    const before = await hotel.service.list();
    const room = roomOf(before.items, 'A')!;
    await hotel.service.accept('A', room);
    const after = await hotel.service.list();
    assert.deepEqual(after.items.map((item) => item.reservationId), ['B']);
    assert.notEqual(roomOf(after.items, 'B'), room);
    assert.equal(hotel.snapshot('A').roomId, room);
  });

  it('keeps the room when a sync that started earlier still shows none', async () => {
    await hotel.service.accept('A', '624');
    Object.assign(hotel.snapshot('A'), { roomId: null, updatedAt: new Date() });
    const after = await hotel.service.list();
    assert.deepEqual(after.items.map((item) => item.reservationId), ['B']);
    assert.notEqual(roomOf(after.items, 'B'), '624');
  });

  it('lets EMMA win again when the room never arrives there', async () => {
    await hotel.service.accept('A', '624');
    Object.assign(hotel.snapshot('A'), { roomId: null });
    hotel.locks[0]!.updatedAt = new Date(Date.now() - 10 * 60_000);
    const after = await hotel.service.list();
    assert.equal(after.items.length, 2);
    assert.equal(hotel.locks.length, 0);
  });

  it('does not clear rooms on the word of an old extension', async () => {
    await hotel.service.accept('A', '624');
    const after = await hotel.service.noteEmmaUnassigned();
    assert.equal(hotel.snapshot('A').roomId, '624');
    assert.deepEqual(after.items.map((item) => item.reservationId), ['B']);
    assert.equal(hotel.syncs(), 1);
  });

  it('stores several rooms at once', async () => {
    const after = await hotel.service.acceptMany([
      { reservationId: '000A', roomNumber: '0624' },
      { reservationId: 'B', roomNumber: '623' },
      { reservationId: 'unknown', roomNumber: '524' },
    ]);
    assert.deepEqual(after.items, []);
    assert.equal(hotel.snapshot('A').roomId, '624');
    assert.equal(hotel.snapshot('B').roomId, '623');
    assert.equal(hotel.locks.length, 2);
  });
});

describe('room suggestions: rooms read from EMMA this moment', () => {
  it('takes over a room that a colleague gave out', async () => {
    const hotel = setup([snapshot('A'), snapshot('B')]);
    const after = await hotel.service.applyEmmaRooms([
      { reservationId: 'A', roomNumber: '0624' },
      { reservationId: 'B', roomNumber: null },
    ]);
    assert.equal(hotel.snapshot('A').roomId, '624');
    assert.deepEqual(after.items.map((item) => item.reservationId), ['B']);
    assert.notEqual(roomOf(after.items, 'B'), '624');
  });

  it('frees a room that was taken away in EMMA, but not one given out this second', async () => {
    const hotel = setup([snapshot('A', { roomId: '624' }), snapshot('B')]);
    await hotel.service.applyEmmaRooms([{ reservationId: 'A', roomNumber: null }]);
    assert.equal(hotel.snapshot('A').roomId, null);
    await hotel.service.accept('B', '624');
    await hotel.service.applyEmmaRooms([{ reservationId: 'B', roomNumber: null }]);
    assert.equal(hotel.snapshot('B').roomId, '624');
    hotel.locks.find((lock) => lock.reservationId === 'B')!.updatedAt = new Date(Date.now() - 60_000);
    await hotel.service.applyEmmaRooms([{ reservationId: 'B', roomNumber: null }]);
    assert.equal(hotel.snapshot('B').roomId, null);
  });
});

describe('room suggestions: who blocks a room', () => {
  it('ignores a cancelled arrival that is on no list any more', async () => {
    const hotel = setup([snapshot('A'), snapshot('gone', { roomId: '624', inTodayArrivals: false })], ['624']);
    assert.equal(roomOf((await hotel.service.list()).items, 'A'), '624');
  });

  it('leaves the room of a guest who stays', async () => {
    const hotel = setup(
      [snapshot('A'), snapshot('stay', { roomId: '624', checkIn: true, arrivalDate: day(-1), inTodayArrivals: false })],
      ['624', '523'],
    );
    // Departure tomorrow, so the room is taken tonight.
    assert.equal(roomOf((await hotel.service.list()).items, 'A'), '523');
  });

  it('shows the state of the room and who is still in it', async () => {
    const hotel = setup(
      [
        snapshot('A'),
        snapshot('leaves', {
          roomId: '624',
          checkIn: true,
          arrivalDate: day(-1),
          departureDate: day(0),
          inTodayArrivals: false,
        }),
      ],
      ['624'],
    );
    const suggestion = (await hotel.service.list()).items[0]?.suggestion;
    assert.equal(suggestion?.roomNumber, '624');
    assert.equal(suggestion?.stillOccupied, true);
    assert.equal(suggestion?.readyNow, false);
  });
});

describe('room suggestions: rooms and floors kept free', () => {
  const hold = (partial: Row = {}) => ({
    fromDate: iso(2),
    toDate: iso(4),
    floors: [6],
    roomNumbers: [],
    allowDepartureOnFirstDay: false,
    ...partial,
  });

  it('gives a held floor only to guests who leave before it starts', async () => {
    const hotel = setup([
      snapshot('short', { departureDate: day(1), nightsStay: 1 }),
      snapshot('until', { departureDate: day(2), nightsStay: 2 }),
      snapshot('over', { departureDate: day(6), nightsStay: 6 }),
    ]);
    const before = await hotel.service.list();
    assert.ok(roomOf(before.items, 'over')!.startsWith('6'));
    await hotel.holds.create(hold(), 'user');
    const after = await hotel.service.list();
    assert.ok(roomOf(after.items, 'short')!.startsWith('6'));
    assert.ok(roomOf(after.items, 'until')!.startsWith('5'));
    assert.ok(roomOf(after.items, 'over')!.startsWith('5'));
  });

  it('drops a room picked by hand once it is held', async () => {
    const hotel = setup([snapshot('A', { departureDate: day(3), nightsStay: 3 })]);
    const picked = await hotel.service.arrivingNow('A');
    assert.ok(picked.suggestion!.roomNumber.startsWith('6'));
    assert.equal(hotel.locks.length, 1);
    await hotel.holds.create(hold(), 'user');
    assert.ok(roomOf((await hotel.service.list()).items, 'A')!.startsWith('5'));
    assert.equal(hotel.locks.length, 0);
  });

  it('names the guests who already have one of the rooms', async () => {
    const hotel = setup([
      snapshot('stay', { roomId: '624', checkIn: true, arrivalDate: day(-2), departureDate: day(3), inTodayArrivals: false }),
      snapshot('leaves', { roomId: '623', checkIn: true, arrivalDate: day(-2), departureDate: day(1), inTodayArrivals: false }),
      snapshot('other', { roomId: '524', departureDate: day(5) }),
    ]);
    const { conflicts } = await hotel.holds.conflicts(hold());
    assert.deepEqual(
      conflicts.map((row) => [row.roomNumber, row.guestName, row.inHouse]),
      [['624', 'Muster stay', true]],
    );
  });

  it('refuses holds without rooms, turned around or over', async () => {
    const hotel = setup([]);
    await assert.rejects(hotel.holds.create(hold({ floors: [] }), 'user'));
    await assert.rejects(hotel.holds.create(hold({ toDate: iso(1) }), 'user'));
    await assert.rejects(hotel.holds.create(hold({ fromDate: iso(-5), toDate: iso(-1) }), 'user'));
    await assert.rejects(hotel.holds.create(hold({ fromDate: '2027-02-31' }), 'user'));
    const made = await hotel.holds.create(hold({ roomNumbers: ['601', '0502', '999'] }), 'user');
    assert.deepEqual([made.floors, made.roomNumbers], [[6], ['502']]);
  });
});

describe('room suggestion helpers in the service', () => {
  it('sorts stored locks', () => {
    const lock = (id: string, partial: Partial<RoomSuggestionLock>) =>
      ({ id, reservationId: id, roomNumber: '624', kind: 'accepted', updatedAt: new Date(1_000_000), ...partial }) as RoomSuggestionLock;
    const result = sortLocks(
      [
        { reservationId: 'fresh', roomId: null },
        { reservationId: 'moved', roomId: '0523' },
        { reservationId: 'pick', roomId: null },
        { reservationId: 'done', roomId: '522' },
      ],
      [
        lock('fresh', {}),
        lock('moved', {}),
        lock('pick', { kind: 'shift' }),
        lock('done', { kind: 'now' }),
        lock('left', { kind: 'now' }),
      ],
      1_060_000,
    );
    assert.deepEqual([...result.assigned], [['moved', '523'], ['done', '522'], ['fresh', '624']]);
    assert.deepEqual(result.picks.map((item) => item.id), ['pick']);
    assert.deepEqual(result.dropped, ['moved', 'done', 'left']);
  });

  it('finds reservations that belong together', () => {
    const row = (bookingFileId: string | null, groupId: string | null, mainGuestName: string) => ({
      bookingFileId,
      groupId,
      mainGuestName,
    });
    const keys = groupKeys(
      new Map([
        ['1', row('0000012', null, 'Ada Muster')],
        ['2', row('0000012', '7', 'Ben Muster')],
        ['3', row('0000000', '7', 'Cora Muster')],
        ['4', row('0000000', null, 'Dora Beispiel')],
        ['5', row(null, null, 'dora  beispiel')],
        ['6', row(null, null, 'WEB GUEST')],
        ['7', row(null, null, 'WEB GUEST')],
      ]),
    );
    assert.equal(keys.get('1'), keys.get('2'));
    assert.equal(keys.get('3'), 'group:7');
    assert.equal(keys.get('4'), keys.get('5'));
    assert.equal(keys.has('6'), false);
  });
});
