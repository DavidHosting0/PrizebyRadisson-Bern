import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  emmaRoomState,
  planRoomMoves,
  roomAutoFigures,
  roomAutoHours,
  roomAutoSteps,
  roomAutoTarget,
  roomWriteBlock,
  type RoomAutoInput,
  type RoomSuggestGuest,
  type RoomSuggestRoom,
} from '@housekeeping/shared';

/** All guests and bookings are invented. */
function guest(reservationId: string, partial: Partial<RoomSuggestGuest> = {}): RoomSuggestGuest {
  return {
    reservationId,
    guestName: `Muster ${reservationId}`,
    roomType: 'BSTD----1K',
    nights: 1,
    numPax: 2,
    vipDesc: null,
    tier: null,
    country: null,
    previousStays: 0,
    assignedRoom: null,
    ...partial,
  };
}
const room = (roomNumber: string, partial: Partial<RoomSuggestRoom> = {}): RoomSuggestRoom => ({
  roomNumber,
  status: 'INSPECTED',
  ...partial,
});
const steps = (input: Partial<RoomAutoInput> & Pick<RoomAutoInput, 'guests' | 'rooms'>) =>
  roomAutoSteps({
    movable: {},
    settled: 0,
    leaveAlone: new Set(),
    figures: { inspected: input.rooms.length, unfinished: 1 },
    hour: 12,
    ...input,
  }).map((step) => `${step.reservationId} ${step.from ?? '-'}>${step.to} ${step.why}`);

describe('may a room be written', () => {
  const row = { ReservationId: '1', RoomId: '', Status: '03', CheckIn: false, CheckOut: false, CheckInQueue: false };
  const state = (partial: Record<string, unknown>) => emmaRoomState({ ...row, ...partial });

  it('reads the ways SAP says yes and no', () => {
    assert.equal(state({ CheckIn: 'X' })?.checkedIn, true);
    assert.equal(state({ CheckInQueue: 'true' })?.waiting, true);
    assert.equal(state({ CheckInQueue: '' })?.waiting, false);
    assert.equal(state({ CheckIn: null }), null);
    assert.equal(state({ CheckInQueue: 'maybe' }), null);
    assert.equal(state({ RoomId: '0000' })?.room, null);
    assert.equal(state({ RoomId: '0412' })?.room, '412');
    assert.equal(state({ CheckOut: true })?.closed, true);
  });

  it('never changes a room of a waiting or checked-in guest, whoever asks', () => {
    for (const by of ['person', 'list', 'server'] as const) {
      assert.equal(roomWriteBlock(state({ RoomId: '0412', CheckInQueue: true }), by, '412'), 'waiting');
      assert.equal(roomWriteBlock(state({ RoomId: '0412', CheckIn: true }), by, '412'), 'checked_in');
      assert.equal(roomWriteBlock(state({ CheckIn: true }), by), 'checked_in');
      assert.equal(roomWriteBlock(null, by, '412'), 'unclear');
    }
  });

  it('gives a waiting guest the first room only when a person asks for this one guest', () => {
    const waiting = state({ CheckInQueue: true });
    assert.equal(roomWriteBlock(waiting, 'person'), null);
    assert.equal(roomWriteBlock(waiting, 'list'), 'waiting');
    assert.equal(roomWriteBlock(waiting, 'server'), 'waiting');
  });

  it('lets only the server replace a room, and only its own', () => {
    const has = state({ RoomId: '0412' });
    assert.equal(roomWriteBlock(has, 'person'), 'has_room');
    assert.equal(roomWriteBlock(has, 'list'), 'has_room');
    assert.equal(roomWriteBlock(has, 'server', '412'), null);
    assert.equal(roomWriteBlock(has, 'server', '413'), 'changed');
    assert.equal(roomWriteBlock(has, 'server'), 'changed');
    assert.equal(roomWriteBlock(state({ RoomId: '0412', NoMove: 'X' }), 'server', '412'), 'no_move');
  });
});

describe('how many rooms the server gives out', () => {
  it('counts what is ready and what is still to do', () => {
    const rooms = [
      room('503'),
      room('504', { status: 'CLEAN' }),
      room('505', { status: 'DIRTY' }),
      room('506', { status: 'DIRTY' }),
      room('507', { status: 'OUT_OF_ORDER' }),
      room('508', { occupiedNow: true }),
      room('511', { status: 'DIRTY', occupiedNow: true, departsToday: true }),
      room('512'),
    ];
    assert.deepEqual(roomAutoFigures(rooms, new Set(['512']), new Set(['506'])), { inspected: 1, unfinished: 3 });
  });

  it('takes a fifth, rounded up, then everybody', () => {
    assert.equal(roomAutoTarget({ inspected: 20, unfinished: 5 }, 10), 4);
    assert.equal(roomAutoTarget({ inspected: 21, unfinished: 5 }, 10), 5);
    assert.equal(roomAutoTarget({ inspected: 0, unfinished: 5 }, 10), 0);
    assert.equal(roomAutoTarget({ inspected: 20, unfinished: 0 }, 10), Infinity);
    assert.equal(roomAutoTarget({ inspected: 20, unfinished: 5 }, 18), Infinity);
  });

  it('works from 10 to 23 in Bern, in summer and in winter', () => {
    assert.equal(roomAutoHours(new Date('2026-06-15T07:59:00Z')).open, false);
    assert.equal(roomAutoHours(new Date('2026-06-15T08:00:00Z')).open, true);
    assert.equal(roomAutoHours(new Date('2026-12-15T08:59:00Z')).open, false);
    assert.equal(roomAutoHours(new Date('2026-12-15T21:59:00Z')).open, true);
    assert.equal(roomAutoHours(new Date('2026-12-15T22:00:00Z')).open, false);
  });
});

describe('what the server does next', () => {
  it('starts with guests whose best room is already finished', () => {
    const rooms = [room('603', { status: 'DIRTY' }), room('604'), room('503'), room('504'), room('505')];
    const [only, ...more] = steps({ guests: [guest('a'), guest('b')], rooms });
    assert.equal(more.length, 0);
    assert.match(only!, /->604 first$/);
  });

  it('counts rooms that no longer change', () => {
    const rooms = ['503', '504', '505', '506', '507'].map((number) => room(number));
    assert.deepEqual(steps({ guests: [guest('a')], rooms, settled: 1 }), []);
  });

  it('moves a guest up when it is worth a floor, not within the floor', () => {
    const rooms = [room('503'), room('504'), room('603')];
    const movable = { a: { room: '503', moves: 0 } };
    assert.deepEqual(steps({ guests: [guest('a')], rooms, movable }), ['a 503>603 better']);
    assert.deepEqual(steps({ guests: [guest('a')], rooms: rooms.slice(0, 2), movable }), []);
    assert.deepEqual(steps({ guests: [guest('a')], rooms, movable: { a: { room: '503', moves: 5 } } }), []);
  });

  it('waits by day for a better room that is still being cleaned, but not in the evening', () => {
    const input = {
      guests: [guest('A', { nights: 4 }), guest('B')],
      rooms: [
        room('604', { status: 'DIRTY' }),
        room('504'),
        room('204'),
        // Guests who stay, so no floor is opened for A or B.
        ...['605', '505', '205'].map((number) => room(number, { status: 'DIRTY', occupiedNow: true })),
      ],
      movable: { A: { room: '204', moves: 0 } },
    };
    assert.deepEqual(steps(input), ['B ->504 first']);
    assert.deepEqual(steps({ ...input, hour: 18 }), ['A 204>504 better', 'B ->204 first']);
  });

  it('moves the only guest of a floor down to fill another one', () => {
    // Seven rooms of the 5th floor are taken by others, one guest is alone on the 6th.
    const others = ['503', '504', '505', '506', '507', '508', '511'].map((number, i) =>
      guest(`x${i}`, { assignedRoom: number }),
    );
    const rooms = [...others.map((row) => room(row.assignedRoom!)), room('512'), room('603')];
    const movable = { a: { room: '603', moves: 0 } };
    assert.deepEqual(steps({ guests: [...others, guest('a')], rooms, movable }), ['a 603>512 better']);
    // With somebody else on the 6th the guest stays.
    const company = guest('y', { assignedRoom: '604' });
    assert.deepEqual(
      steps({ guests: [...others, company, guest('a')], rooms: [...rooms, room('604')], movable }),
      [],
    );
  });

  it('lets a guest take the room another one leaves', () => {
    const input = {
      guests: [guest('vip', { vipDesc: 'VIP 1' }), guest('a')],
      rooms: [room('503'), room('604'), room('605')],
      movable: { vip: { room: '503', moves: 0 }, a: { room: '604', moves: 0 } },
    };
    const rooms = new Map<string, string>([['vip', '503'], ['a', '604']]);
    for (const step of roomAutoSteps({
      ...input,
      settled: 0,
      leaveAlone: new Set(),
      figures: { inspected: 3, unfinished: 1 },
      hour: 12,
    })) {
      assert.ok(![...rooms].some(([other, number]) => other !== step.reservationId && number === step.to));
      rooms.set(step.reservationId, step.to);
    }
    assert.ok([...rooms.values()].every((number) => number.startsWith('6')));
  });

  it('gives another finished room when the first one cannot be used', () => {
    const movable = { a: { room: '503', moves: 5 } };
    for (const status of ['DIRTY', 'OUT_OF_ORDER', 'IN_PROGRESS'] as const) {
      const rooms = [room('503', { status }), room('504'), room('603', { status: 'DIRTY' })];
      assert.deepEqual(steps({ guests: [guest('a')], rooms, movable }), ['a 503>504 unusable']);
    }
    // Nothing else is ready: better to keep the room than to have none.
    assert.deepEqual(steps({ guests: [guest('a')], rooms: [room('503', { status: 'DIRTY' })], movable }), []);
  });

  it('makes room for a guest a person has given the same room', () => {
    const guests = [guest('a'), guest('b', { assignedRoom: '603' })];
    const movable = { a: { room: '603', moves: 0 } };
    assert.deepEqual(steps({ guests, rooms: [room('603'), room('604')], movable }), ['a 603>604 unusable']);
  });

  it('gives exactly the room a person picked, once it is inspected', () => {
    const guests = [guest('a')];
    const heldRooms = { a: '503' };
    assert.deepEqual(steps({ guests, rooms: [room('503'), room('603')], heldRooms }), ['a ->503 first']);
    assert.deepEqual(
      steps({ guests, rooms: [room('503', { status: 'CLEAN' }), room('603')], heldRooms }).filter((step) => step.startsWith('a')),
      [],
    );
  });

  it('leaves out waiting guests, web bookings without a name and everybody a person looks after', () => {
    const guests = [guest('w', { waiting: true }), guest('p', { guestName: 'WEB GUEST' }), guest('l')];
    const rooms = ['603', '604', '605', '606', '607'].map((number) => room(number));
    assert.deepEqual(steps({ guests, rooms, leaveAlone: new Set(['l']), hour: 20 }), []);
  });

  it('knows no gain in staying', () => {
    const { moves } = planRoomMoves({ mode: 'plan', guests: [guest('a')], rooms: [room('603')] }, { a: '603' });
    assert.deepEqual(moves, []);
  });
});
