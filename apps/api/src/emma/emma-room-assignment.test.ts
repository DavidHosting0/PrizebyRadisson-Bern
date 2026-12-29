import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assignEmmaGuestRoom, readEmmaRoomsNow, roomAssignmentRefusal } from './emma-room-assignment';
import { fakeEmmaRooms, withEmma, type FakeReservation } from './emma-rooms.test-helper';

const DAY = '2026-06-15';
const A = '0990000001';
const B = '0990000002';

/** Asks EMMA for a room for guest A and says what came out. */
async function assign(
  reservations: FakeReservation[],
  from: string | null,
  to: string,
  prepare: (emma: ReturnType<typeof fakeEmmaRooms>) => void = () => undefined,
) {
  const emma = fakeEmmaRooms(reservations);
  prepare(emma);
  const result = await withEmma(emma, () =>
    assignEmmaGuestRoom(emma.session, { reservationId: A, dayIso: DAY, from, to }, async () => undefined),
  );
  return { result, emma };
}

describe('a room written to EMMA by the server', () => {
  it('gives the first room in the spelling EMMA wants', async () => {
    const { result, emma } = await assign([{ id: A }], null, '604');
    assert.deepEqual(result, { outcome: 'assigned' });
    assert.deepEqual(emma.writes, [{ id: A, room: '0604' }]);
  });

  it('changes the room the server gave before', async () => {
    const { result, emma } = await assign([{ id: A, room: '0412' }], '412', '604');
    assert.deepEqual(result, { outcome: 'assigned' });
    assert.equal(emma.byId(A).room, '0604');
  });

  const never: Array<[string, FakeReservation, string | null, string]> = [
    ['a guest in the queue who has a room', { id: A, room: '0412', queue: true }, '412', 'waiting'],
    ['a guest in the queue without a room', { id: A, queue: true }, null, 'waiting'],
    ['a guest who is checked in', { id: A, room: '0412', checkIn: true }, '412', 'checked_in'],
    ['a room given by a person', { id: A, room: '0501' }, '412', 'changed'],
    ['a room given by a person to an open guest', { id: A, room: '0501' }, null, 'changed'],
    ['a room a person took away', { id: A }, '412', 'changed'],
    ['a cancelled booking', { id: A, status: '06' }, null, 'closed'],
    ['a room marked as "do not move"', { id: A, room: '0412', noMove: true }, '412', 'no_move'],
    ['an answer without the queue', { id: A, room: '0412', without: ['CheckInQueue'] }, '412', 'unclear'],
    ['an answer without the check-in', { id: A, room: '0412', without: ['CheckIn'] }, '412', 'unclear'],
    ['an answer without the room', { id: A, without: ['RoomId'] }, null, 'unclear'],
  ];
  for (const [what, row, from, why] of never) {
    it(`leaves ${what} alone`, async () => {
      const { result, emma } = await assign([row], from, '604');
      assert.equal(result.outcome, 'blocked');
      assert.equal(result.outcome === 'blocked' && result.why, why);
      assert.deepEqual(emma.writes, []);
    });
  }

  it('gives no room that somebody else has by now', async () => {
    for (const other of [{ room: '0604' }, { room: '0604', queue: true }, { room: '0604', checkIn: true }]) {
      const { result, emma } = await assign([{ id: A }, { id: B, ...other }], null, '604');
      assert.deepEqual(result, { outcome: 'blocked', why: 'room_taken', room: null });
      assert.deepEqual(emma.writes, []);
    }
  });

  it('writes nothing while the queue cannot be read', async () => {
    const { result, emma } = await assign([{ id: A }], null, '604', (fake) => (fake.queueStatus = 500));
    assert.deepEqual(result, { outcome: 'blocked', why: 'unclear', room: null });
    assert.deepEqual(emma.writes, []);
  });

  it('asks for everything when EMMA does not know one of the fields', async () => {
    const { result } = await assign([{ id: A }], null, '604', (fake) => (fake.unknownField = true));
    // The answer then has every field, NoMove included.
    assert.deepEqual(result, { outcome: 'assigned' });
  });

  it('tells when EMMA refuses or keeps the old room', async () => {
    const error = await assign([{ id: A, room: '0412' }], '412', '604', (fake) => (fake.onWrite = () => ({ error: 'Room is locked' })));
    assert.deepEqual(error.result, { outcome: 'refused', message: 'Room is locked', room: '412' });
    const quiet = await assign([{ id: A }], null, '604', (fake) => (fake.onWrite = () => ({ sapMessage: 'No' })));
    assert.deepEqual(quiet.result, { outcome: 'refused', message: 'No', room: null });
    const silent = await assign([{ id: A, room: '0412' }], '412', '604', (fake) => (fake.onWrite = () => 'silent'));
    assert.equal(silent.result.outcome, 'refused');
  });

  it('reads who has which room', async () => {
    const emma = fakeEmmaRooms([
      { id: A },
      { id: B, room: '0412' },
      { id: '0990000003', room: '0501', queue: true },
      { id: '0990000004', room: '0502', checkIn: true },
      { id: '0990000005', room: '0503', checkIn: true, checkOut: true },
    ]);
    const now = await withEmma(emma, () => readEmmaRoomsNow(emma.session, DAY));
    assert.deepEqual([...now.arrivals.values()].map((row) => [row.reservationId, row.room]), [[A, null], [B, '412']]);
    assert.deepEqual([...now.otherRooms!].sort(), ['501', '502']);
  });

  it('takes an empty answer for a refusal', () => {
    assert.equal(roomAssignmentRefusal(''), 'no answer');
  });
});
