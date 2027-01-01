import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  emmaRoomState,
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
    own: {},
    settled: 0,
    leaveAlone: new Set(),
    figures: { inspected: input.rooms.length, unfinished: 1 },
    hour: 12,
    ...input,
  }).map((step) => `${step.reservationId} ${step.from ?? '-'}>${step.to} ${step.problem ?? 'first'}`);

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
  it('gives out only rooms that stay: the ones planned for the end of the day', () => {
    const rooms = [room('603', { status: 'DIRTY' }), room('604'), room('503'), room('504'), room('505')];
    const guests = [guest('a'), guest('b')];
    const [only, ...more] = steps({ guests, rooms, figures: { inspected: 20, unfinished: 5 } });
    assert.equal(more.length, 0);
    assert.match(only!, /->604 first$/);
    // The other one waits for 603, even with room left in the share.
    const [first, second] = only!.startsWith('a') ? ['a', 'b'] : ['b', 'a'];
    const own = { [first]: '604' };
    assert.deepEqual(steps({ guests, rooms, own, figures: { inspected: 20, unfinished: 5 } }), []);
    const done = rooms.map((row) => ({ ...row, status: 'INSPECTED' as const }));
    assert.deepEqual(steps({ guests, rooms: done, own, figures: { inspected: 20, unfinished: 5 } }), [`${second} ->603 first`]);
  });

  it('never moves a guest because a better room gets ready', () => {
    const guests = [guest('a', { vipDesc: 'VIP 1', nights: 5 }), guest('b')];
    const rooms = ['203', '204', '503', '603', '604', '605'].map((number) => room(number));
    for (const hour of [10, 14, 17, 18, 22]) {
      for (const unfinished of [0, 3]) {
        const figures = { inspected: 40, unfinished };
        assert.deepEqual(steps({ guests, rooms, own: { a: '203', b: '603' }, hour, figures }), []);
      }
    }
  });

  it('counts rooms that no longer change', () => {
    const rooms = ['603', '604', '605', '606', '607'].map((number) => room(number));
    assert.deepEqual(steps({ guests: [guest('a')], rooms, settled: 1 }), []);
    assert.equal(steps({ guests: [guest('a')], rooms }).length, 1);
  });

  it('gives everybody a finished room in the evening', () => {
    const rooms = [room('603', { status: 'DIRTY' }), room('604', { status: 'DIRTY' }), room('503'), room('504')];
    const guests = [guest('a'), guest('b')];
    assert.deepEqual(steps({ guests, rooms }), []);
    assert.deepEqual(steps({ guests, rooms, hour: 18 }).map((step) => step.split('>')[1]).sort(), ['503 first', '504 first']);
  });

  it('fills the high floors instead of using the whole house', () => {
    // Every floor has finished rooms and one that is still being cleaned. There are guests for all of them.
    const numbers = [0, 1, 2, 3, 4, 5, 6].flatMap((floor) => [21, 22, 23, 24].map((n) => (floor ? floor * 100 + n - 16 : n)));
    const rooms = numbers.map((n) => room(String(n), n % 100 === 24 || n % 100 === 8 ? { status: 'DIRTY' } : {}));
    const guests = numbers.map((n) => guest(`g${n}`));
    const figures = { inspected: 21, unfinished: 7 };
    const given = steps({ guests, rooms, figures });
    assert.equal(given.length, 5);
    assert.deepEqual(new Set(given.map((step) => step.split('>')[1]![0])), new Set(['5', '6']));

    // Only the low floors are finished so far: those rooms are given to nobody yet.
    const early = rooms.map((row) => (Number(row.roomNumber) > 300 ? { ...row, status: 'DIRTY' as const } : row));
    assert.deepEqual(steps({ guests, rooms: early, figures: { inspected: 9, unfinished: 19 } }), []);
  });

  it('gives another finished room when the guest cannot use the first one', () => {
    const own = { a: '503' };
    const rooms = [room('504'), room('603', { status: 'DIRTY' })];
    assert.deepEqual(steps({ guests: [guest('a')], rooms: [...rooms, room('503', { status: 'OUT_OF_ORDER' })], own }), [
      'a 503>504 out_of_order',
    ]);
    assert.deepEqual(steps({ guests: [guest('a')], rooms: [...rooms, room('503', { occupiedNow: true })], own }), [
      'a 503>504 occupied',
    ]);
    const blockedRoomsByGuest = { a: ['503'] };
    assert.deepEqual(steps({ guests: [guest('a')], rooms: [...rooms, room('503')], own, blockedRoomsByGuest }), [
      'a 503>504 blocked',
    ]);
    // Nothing else is ready: better to keep the room than to have none.
    assert.deepEqual(steps({ guests: [guest('a')], rooms: [room('503', { status: 'OUT_OF_ORDER' })], own }), []);
  });

  it('leaves a guest in a room that is dirty again, as long as it can still be cleaned', () => {
    for (const status of ['DIRTY', 'IN_PROGRESS', 'CLEAN'] as const) {
      const input = { guests: [guest('a')], rooms: [room('503', { status }), room('504')], own: { a: '503' } };
      for (const hour of [11, 17]) assert.deepEqual(steps({ ...input, hour }), []);
      assert.deepEqual(steps({ ...input, hour: 18 }), status === 'CLEAN' ? [] : ['a 503>504 unfinished']);
    }
  });

  it('makes room for a guest a person has given the same room', () => {
    const guests = [guest('a'), guest('b', { assignedRoom: '603' })];
    assert.deepEqual(steps({ guests, rooms: [room('603'), room('604')], own: { a: '603' } }), ['a 603>604 taken']);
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

  describe('booked corner or 7th floor', () => {
    const corner = (id: string, partial: Partial<RoomSuggestGuest> = {}) => guest(id, { roomType: 'PCMFCR----', ...partial });
    const view = (id: string) => guest(id, { roomType: 'PCMFVP----' });

    it('waits for a corner room instead of taking another finished one', () => {
      const rooms = [room('24'), room('604'), room('30', { status: 'DIRTY' })];
      for (const hour of [12, 20]) assert.deepEqual(steps({ guests: [corner('c')], rooms, hour }), []);
      const done = [room('24'), room('604'), room('30')];
      assert.deepEqual(steps({ guests: [corner('c')], rooms: done }), ['c ->30 first']);
    });

    it('waits for the 7th floor as well', () => {
      const rooms = [room('604'), room('610'), room('702', { status: 'DIRTY' })];
      for (const hour of [12, 20]) assert.deepEqual(steps({ guests: [view('v')], rooms, hour }), []);
    });

    it('stays when nobody else leaves the house and no such room is left', () => {
      const rooms = [room('604'), room('605'), room('702')];
      assert.deepEqual(steps({ guests: [corner('c')], rooms, hour: 20 }), []);
    });

    it('never leaves a corner room for a normal one', () => {
      const own = { c: '30' };
      const rooms = [room('30', { status: 'OUT_OF_ORDER' }), room('24'), room('604'), room('609', { status: 'DIRTY' })];
      for (const hour of [12, 20]) assert.deepEqual(steps({ guests: [corner('c')], rooms, own, hour }), []);
      assert.deepEqual(steps({ guests: [corner('c')], rooms: [...rooms, room('29')], own }), ['c 30>29 out_of_order']);
    });

    it('brings a guest from a normal room into a corner room', () => {
      const own = { c: '604' };
      const rooms = [room('604'), room('30', { status: 'DIRTY' })];
      assert.deepEqual(steps({ guests: [corner('c')], rooms, own }), []);
      assert.deepEqual(steps({ guests: [corner('c')], rooms: [room('604'), room('30')], own }), ['c 604>30 category']);
    });

    it('gives a normal room when a person has picked it', () => {
      const rooms = [room('604'), room('30')];
      assert.deepEqual(steps({ guests: [corner('c')], rooms, heldRooms: { c: '604' } }), ['c ->604 first']);
    });

    it('does not take a normal room away from a guest who can use it', () => {
      const rooms = [room('604'), room('30', { status: 'DIRTY' }), room('504', { status: 'DIRTY' })];
      const guests = [corner('c', { vipDesc: 'VIP' }), guest('a')];
      assert.deepEqual(steps({ guests, rooms, hour: 20 }), ['a ->604 first']);
    });

    it('gives corner rooms to others only when everything is finished and no normal room is left', () => {
      const rooms = [room('609'), room('610')];
      assert.deepEqual(steps({ guests: [guest('a')], rooms }), []);
      assert.deepEqual(steps({ guests: [guest('a')], rooms, hour: 20 }), ['a ->610 first']);
      assert.deepEqual(steps({ guests: [guest('a')], rooms: [...rooms, room('24')], hour: 20 }), ['a ->24 first']);
      // The corner booking comes first, also when it can only get one of the two.
      assert.deepEqual(steps({ guests: [guest('a'), corner('c')], rooms: [room('610')], hour: 20 }), ['c ->610 first']);
    });
  });
});
