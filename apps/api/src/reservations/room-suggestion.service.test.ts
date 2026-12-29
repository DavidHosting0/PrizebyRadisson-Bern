import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import type { RoomSuggestionLock } from '@prisma/client';
import { groupKeys, sortLocks } from './room-suggestion.service';
import { day, iso, setup, snapshot, type Row } from './room-suggestion.test-helper';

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
