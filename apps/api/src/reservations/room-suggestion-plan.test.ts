import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  allHotelRoomNumbers,
  floorFromRoomNumber,
  minCostAssignment,
  suggestAdjacentRoom,
  suggestAllRooms,
  suggestRoomForReservation,
  type RoomSuggestGuest,
  type RoomSuggestRoom,
} from '@housekeeping/shared';

/** All guests and bookings are invented. */
function guest(reservationId: string, partial: Partial<RoomSuggestGuest> = {}): RoomSuggestGuest {
  return {
    reservationId,
    guestName: `Guest ${reservationId}`,
    roomType: 'BSTD------',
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

function room(roomNumber: string, partial: Partial<RoomSuggestRoom> = {}): RoomSuggestRoom {
  return { roomNumber, status: 'INSPECTED', ...partial };
}

function guests(count: number, partial: Partial<RoomSuggestGuest> = {}, prefix = 'g'): RoomSuggestGuest[] {
  return Array.from({ length: count }, (_, index) => guest(`${prefix}${index}`, partial));
}

const hotel = (partial: (roomNumber: string, floor: number) => Partial<RoomSuggestRoom> = () => ({})) =>
  allHotelRoomNumbers().map((number) => room(number, partial(number, floorFromRoomNumber(number)!)));

const plan = (input: Partial<Parameters<typeof suggestAllRooms>[0]>) =>
  suggestAllRooms({ mode: 'plan', guests: [], rooms: [], ...input });

const floorsOf = (rows: Array<{ floor: number | null }>) =>
  [...new Set(rows.map((row) => row.floor))].sort((a, b) => (b ?? 0) - (a ?? 0));

describe('minCostAssignment', () => {
  it('finds the cheapest combination', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let round = 0; round < 200; round++) {
      const rows = 1 + Math.floor(random() * 5);
      const columns = rows + Math.floor(random() * 3);
      const cost = Array.from({ length: rows }, () =>
        Array.from({ length: columns }, () => Math.floor(random() * 50)),
      );
      const bruteForce = (row: number, used: Set<number>): number => {
        if (row === rows) return 0;
        let best = Infinity;
        for (let column = 0; column < columns; column++) {
          if (used.has(column)) continue;
          best = Math.min(best, cost[row]![column]! + bruteForce(row + 1, new Set([...used, column])));
        }
        return best;
      };
      const result = minCostAssignment(cost);
      assert.equal(new Set(result).size, rows);
      assert.equal(
        result.reduce((sum, column, row) => sum + cost[row]![column]!, 0),
        bruteForce(0, new Set()),
      );
    }
  });
});

describe('room plan: floors', () => {
  it('puts everybody on the top floor while there is room', () => {
    const rows = plan({ guests: guests(12), rooms: hotel() });
    assert.equal(rows.length, 12);
    assert.deepEqual(floorsOf(rows), [6]);
    assert.ok(rows.every((row) => row.reasons.includes('high_floor')));
  });

  it('fills one floor before it starts the next one', () => {
    // Floor 6 has 19 rooms for couples (24 less 613, 601 and the two corner rooms, 609 and 610).
    const rows = plan({ guests: guests(30), rooms: hotel() });
    const perFloor = new Map<number | null, number>();
    for (const row of rows) perFloor.set(row.floor, (perFloor.get(row.floor) ?? 0) + 1);
    assert.equal(rows.length, 30);
    assert.deepEqual([...perFloor.keys()].sort(), [5, 6]);
    assert.equal(perFloor.get(6), 20);
  });

  it('gives repeat and premium guests high rooms too', () => {
    const rows = plan({
      guests: [
        ...guests(4),
        guest('repeat', { previousStays: 3 }),
        guest('premium', { tier: 'Premium' }),
        guest('vip', { vipDesc: 'VIP' }),
      ],
      rooms: ['624', '524', '424', '324', '224', '124', '24'].map((number) => room(number)),
    });
    const by = (id: string) => rows.find((row) => row.reservationId === id)?.roomNumber;
    assert.equal(by('vip'), '624');
    assert.equal(by('repeat'), '524');
    assert.equal(by('premium'), '424');
  });

  it('keeps stays of the same length on the same floor, the long ones higher up', () => {
    const rooms = [601, 602, 603, 604, 605, 606, 502, 503, 504, 505, 506, 507]
      .filter((number) => number !== 601)
      .map((number) => room(String(number)));
    const rows = plan({ guests: [...guests(5, { nights: 1 }, 's'), ...guests(5, { nights: 4 }, 'l')], rooms });
    assert.ok(rows.filter((row) => row.reservationId.startsWith('l')).every((row) => row.floor === 6));
    assert.ok(rows.filter((row) => row.reservationId.startsWith('s')).every((row) => row.floor === 5));
  });

  it('does not open an empty floor for two guests when a floor in use has space', () => {
    const used = (number: string, floor: number): Partial<RoomSuggestRoom> =>
      floor === 4 && parseInt(number, 10) % 2 === 0 ? { occupiedNow: true, departsToday: false } : {};
    const few = plan({ guests: guests(2), rooms: hotel(used) });
    const many = plan({ guests: guests(12), rooms: hotel(used) });
    assert.deepEqual(floorsOf(few), [4]);
    assert.ok(few.every((row) => row.reasons.includes('fills_floor')));
    assert.deepEqual(floorsOf(many), [6]);
  });

  it('counts floors of guests who already have a room as in use', () => {
    const rows = plan({
      guests: [guest('a', { assignedRoom: '520' }), guest('b')],
      rooms: hotel(),
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.floor, 5);
  });
});

describe('room plan: whole hotel together', () => {
  it('gives a free upgrade to the regular guest, not to whoever comes last', () => {
    const rows = plan({
      guests: [guest('a'), guest('b'), guest('repeat', { previousStays: 4 })],
      rooms: [room('624'), room('523'), room('610')],
    });
    assert.equal(rows.length, 3);
    assert.equal(rows.find((row) => row.reservationId === 'repeat')?.roomNumber, '610');
  });

  it('counts children for the bed, but not babies', () => {
    const rooms = [room('624'), room('612')];
    const family = plan({ guests: [guest('a', { numPax: 2, children: 1 })], rooms });
    const baby = plan({ guests: [guest('a', { numPax: 2, babies: 1 })], rooms });
    assert.equal(family[0]?.roomNumber, '612');
    assert.ok(family[0]?.reasons.includes('three_pax'));
    assert.equal(baby[0]?.roomNumber, '624');
  });

  it('never gives a parent with a baby the wheelchair room', () => {
    const rows = plan({ guests: [guest('a', { numPax: 1, babies: 1 })], rooms: [room('601')] });
    assert.deepEqual(rows, []);
  });

  it('leaves the large rooms to the guests who need them', () => {
    const rows = plan({
      guests: [guest('couple', { nights: 6 }), guest('three', { numPax: 3 })],
      rooms: [room('612'), room('611')],
    });
    assert.equal(rows.find((row) => row.reservationId === 'three')?.roomNumber, '612');
    assert.equal(rows.find((row) => row.reservationId === 'couple')?.roomNumber, '611');
  });

  it('puts one booking on one floor, next to each other', () => {
    const rooms = [
      ...['624', '524', '523', '502', '424'].map((number) => room(number)),
      room('620', { occupiedNow: true }),
    ];
    const rows = plan({
      guests: [guest('a', { groupKey: 'f1' }), guest('b', { groupKey: 'f1' }), guest('c', { nights: 1 })],
      rooms,
    });
    const family = rows.filter((row) => row.reservationId !== 'c').map((row) => row.roomNumber).sort();
    assert.deepEqual(family, ['523', '524']);
    assert.ok(rows.filter((row) => row.reservationId !== 'c').every((row) => row.reasons.includes('group')));
    assert.equal(rows.find((row) => row.reservationId === 'c')?.roomNumber, '624');
  });

  it('puts the second room of a booking next to the one already given out', () => {
    const rows = plan({
      guests: [guest('a', { groupKey: 'f1', assignedRoom: '505' }), guest('b', { groupKey: 'f1' })],
      rooms: ['624', '524', '506', '505'].map((number) => room(number)),
    });
    assert.equal(rows[0]?.roomNumber, '506');
  });

  it('gives a guest who waits at the desk a finished room, even further down', () => {
    const rooms = [room('624', { status: 'DIRTY' }), room('224')];
    const waiting = plan({ guests: [guest('a', { waiting: true })], rooms });
    const later = plan({ guests: [guest('a')], rooms });
    assert.equal(waiting[0]?.roomNumber, '224');
    assert.ok(waiting[0]?.reasons.includes('waiting'));
    assert.equal(later[0]?.roomNumber, '624');
    assert.equal(later[0]?.roomStatus, 'DIRTY');
  });

  it('prefers a finished room one floor down once readiness counts more', () => {
    const rooms = [room('624', { status: 'DIRTY' }), room('524')];
    assert.equal(plan({ guests: [guest('a')], rooms })[0]?.roomNumber, '624');
    assert.equal(plan({ guests: [guest('a')], rooms, readinessWeight: 4 })[0]?.roomNumber, '524');
  });

  it('keeps the room suggested before while it is as good as the others', () => {
    const rooms = ['624', '623', '622', '224'].map((number) => room(number));
    const kept = plan({ guests: [guest('a')], rooms, previousPlan: { a: '622' } });
    const better = plan({ guests: [guest('a')], rooms, previousPlan: { a: '224' } });
    assert.equal(kept[0]?.roomNumber, '622');
    assert.equal(better[0]?.roomNumber, '624');
  });

  it('does not plan a room for unconfirmed web bookings', () => {
    const rows = plan({ guests: [guest('a', { guestName: 'WEB GUEST' }), guest('b')], rooms: [room('624')] });
    assert.deepEqual(rows.map((row) => row.reservationId), ['b']);
    const asked = suggestRoomForReservation({
      mode: 'now',
      reservationId: 'a',
      guests: [guest('a', { guestName: 'WEB GUEST' })],
      rooms: [room('624')],
    });
    assert.equal(asked?.roomNumber, '624');
  });

  it('says when last night\'s guest is still in the room', () => {
    const rows = plan({
      guests: [guest('a')],
      rooms: [room('624', { status: 'CLEAN', occupiedNow: true, departsToday: true })],
    });
    assert.equal(rows[0]?.stillOccupied, true);
    assert.equal(rows[0]?.readyNow, false);
  });

  it('leaves out blocked and occupied rooms', () => {
    const rows = plan({
      guests: [guest('a')],
      rooms: [room('624'), room('623', { occupiedNow: true }), room('622', { status: 'OUT_OF_ORDER' }), room('524')],
      blockedRoomsByGuest: { a: ['624'] },
    });
    assert.equal(rows[0]?.roomNumber, '524');
  });

  it('plans a full arrival day quickly and without double rooms', () => {
    const many = [
      ...guests(20, { nights: 3 }, 'l'),
      ...guests(60, {}, 's'),
      ...guests(12, { roomType: 'PCMFVP----' }, 'v'),
      ...guests(8, { roomType: 'PCMFCR----' }, 'c'),
      ...guests(16, { groupKey: 'tour' }, 't'),
    ];
    const started = performance.now();
    const rows = plan({ guests: many, rooms: hotel() });
    assert.ok(performance.now() - started < 2_000);
    assert.equal(rows.length, many.length);
    assert.equal(new Set(rows.map((row) => row.roomNumber)).size, many.length);
    assert.ok(rows.filter((row) => row.reservationId.startsWith('v')).every((row) => row.category === 'view'));
    assert.ok(rows.filter((row) => row.reservationId.startsWith('c')).every((row) => row.category === 'corner'));
  });
});

describe('room plan: one room higher or lower', () => {
  it('stays in the booked category and takes a finished room on the next floor', () => {
    const rooms = [
      room('309'),
      room('424'),
      room('409', { status: 'DIRTY' }),
      room('410'),
      room('510'),
    ];
    const up = suggestAdjacentRoom(
      {
        mode: 'plan',
        reservationId: 'a',
        guests: [guest('a', { roomType: 'PCMFCR----' })],
        rooms,
        heldRooms: { a: '309' },
      },
      'up',
    );
    assert.equal(up?.roomNumber, '410');
  });

  it('skips rooms suggested to other guests', () => {
    const up = suggestAdjacentRoom(
      {
        mode: 'plan',
        reservationId: 'a',
        guests: [guest('a'), guest('b', { vipDesc: 'VIP' })],
        rooms: [room('502'), room('602'), room('302')],
        heldRooms: { a: '302' },
      },
      'up',
    );
    assert.equal(up?.roomNumber, '502');
  });
});

describe('reasons', () => {
  const reasons = (nights: number) =>
    plan({ guests: [guest('a', { nights })], rooms: [room('302')] })[0]!.reasons;

  it('names one night and long stays, but not the days in between', () => {
    assert.ok(reasons(1).includes('one_night'));
    for (const nights of [2, 4]) {
      assert.ok(!reasons(nights).includes('one_night') && !reasons(nights).includes('long_stay'));
    }
    assert.ok(reasons(5).includes('long_stay'));
  });
});
