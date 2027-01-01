import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import type { EmmaBackupModeService } from '../emma/emma-backup-mode.service';
import { assignEmmaGuestRoom, readEmmaRoomsNow } from '../emma/emma-room-assignment';
import { fakeEmmaRooms, withEmma, type FakeReservation } from '../emma/emma-rooms.test-helper';
import type { EmmaService } from '../emma/emma.service';
import { RoomAutoAssignService } from './room-auto-assign.service';
import { day, setup, snapshot, type Row } from './room-suggestion.test-helper';

/** All guests and bookings are invented. */
const id = (n: number) => String(990000000 + n).padStart(10, '0');

class TestedService extends RoomAutoAssignService {
  hour = 11;
  minutes = 0;
  protected override hours() {
    return { open: this.hour >= 10 && this.hour < 23, hour: this.hour };
  }
  protected override time() {
    return this.minutes * 60_000;
  }
  /** Runs for a quarter of an hour, every five minutes. */
  async quarter() {
    for (let i = 0; i < 4; i++, this.minutes += 5) await this.run();
  }
}

type Guest = FakeReservation & { snap?: Row };

/** The real services on arrays, and an EMMA that answers through a fake `fetch`. */
async function hotel(guests: Guest[], openRooms: string[], on = true) {
  const plan = setup(
    guests.map((row) =>
      snapshot(row.id, { checkInQueue: row.queue === true, checkIn: row.checkIn === true, ...row.snap }),
    ),
    openRooms,
  );
  const emma = fakeEmmaRooms(guests);
  let backup = false;
  let reads = 0;
  const service = new TestedService(
    plan.prisma,
    plan.service,
    {
      fetchRoomsNow: (_hotel: string, dayIso: string) => {
        reads += 1;
        return withEmma(emma, () => readEmmaRoomsNow(emma.session, dayIso));
      },
      assignGuestRoom: (params: Parameters<typeof assignEmmaGuestRoom>[1]) =>
        withEmma(emma, () => assignEmmaGuestRoom(emma.session, params, async () => undefined)),
    } as unknown as EmmaService,
    { getState: async () => ({ active: backup }) } as unknown as EmmaBackupModeService,
  );
  plan.settings.settings = { other: 1, guestRoomAutoAssign: { enabled: on } };
  const setStatus = (number: string, code: 'IN' | 'DI' | 'OO') => {
    const inspected = code === 'IN';
    Object.assign(plan.room(number), {
      metadata: { emma: { statusCode: code } },
      outOfOrder: code === 'OO',
      cleaningDeclaredAt: inspected ? new Date() : null,
      inspections: inspected ? [{ passed: true, inspectedAt: new Date(Date.now() + 1_000) }] : [],
      updatedAt: new Date(),
    });
  };
  return {
    ...plan,
    emma,
    auto: service,
    ledger: plan.auto,
    reads: () => reads,
    setBackup: (value: boolean) => (backup = value),
    setStatus,
    rooms: () => Object.fromEntries(guests.map((row) => [row.id, row.room?.replace(/^0+/, '') || null])),
    given: () => guests.filter((row) => row.room).length,
  };
}

const TEN = ['601', '602', '603', '604', '605', '606', '607', '608', '609', '610'];
const people = (count: number): Guest[] => Array.from({ length: count }, (_, n) => ({ id: id(n + 1) }));

describe('automatic rooms: how many', () => {
  it('does nothing while it is switched off', async () => {
    const h = await hotel(people(3), TEN, false);
    await h.auto.run();
    assert.equal(h.reads(), 0);
    assert.equal(h.given(), 0);
    assert.equal((await h.auto.overview()).enabled, false);
  });

  it('gives out a fifth of the inspected rooms while others are not finished', async () => {
    const h = await hotel(people(8), [...TEN, '501']);
    h.setStatus('501', 'DI');
    await h.auto.run();
    assert.equal(h.given(), 2);
    await h.auto.run();
    assert.equal(h.given(), 2);
    const { figures, rooms } = await h.auto.overview();
    assert.deepEqual(figures, { inspected: 10, unfinished: 1, withoutRoom: 6 });
    assert.equal(rooms.length, 2);
    assert.ok(rooms.every((row) => row.roomStatus === 'INSPECTED' && !row.kept));
  });

  it('gives everybody a room once all rooms are inspected, or in the evening', async () => {
    const done = await hotel(people(8), TEN);
    await done.auto.run();
    assert.equal(done.given(), 8);
    const evening = await hotel(people(8), [...TEN, '501']);
    evening.setStatus('501', 'DI');
    evening.auto.hour = 18;
    await evening.auto.run();
    assert.equal(evening.given(), 8);
    assert.ok(!Object.values(evening.rooms()).includes('501'));
  });

  it('does not wait for a room that is cleaned another day', async () => {
    const h = await hotel(people(8), [...TEN, '501']);
    h.setStatus('501', 'DI');
    h.postponed.push({ clearedAt: null, deferredUntil: day(2), room: { roomNumber: '501' } });
    await h.auto.run();
    assert.equal(h.given(), 8);
  });

  it('rests at night, in backup mode and with old reservations', async () => {
    const h = await hotel(people(3), TEN);
    h.auto.hour = 23;
    await h.auto.run();
    h.auto.hour = 9;
    await h.auto.run();
    h.auto.hour = 12;
    h.setBackup(true);
    await h.auto.run();
    assert.equal((await h.auto.overview()).problem?.code, 'backup');
    h.setBackup(false);
    h.syncRuns[0]!.startedAt = new Date(Date.now() - 20 * 60_000);
    await h.auto.run();
    assert.equal((await h.auto.overview()).problem?.code, 'sync');
    assert.equal(h.reads(), 0);
    h.syncRuns[0]!.startedAt = new Date();
    await h.auto.run();
    assert.equal(h.given(), 3);
    assert.equal((await h.auto.overview()).problem, null);
  });
});

describe('automatic rooms: the switch', () => {
  const at = async (server: string | undefined, work: () => Promise<void>) => {
    const before = process.env.NODE_ENV;
    if (server) process.env.NODE_ENV = server;
    else delete process.env.NODE_ENV;
    try {
      await work();
    } finally {
      if (before === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = before;
    }
  };

  it('is on in the hotel without anybody switching it on', () =>
    at('production', async () => {
      const h = await hotel(people(3), TEN);
      // Whatever the front office had set in the first version.
      h.settings.settings = { roomAutoAssign: { enabled: false, live: false } };
      assert.equal((await h.auto.overview()).enabled, true);
      await h.auto.run();
      assert.equal(h.given(), 3);
    }));

  it('stays off when an admin has switched it off, and keeps the rooms already given', () =>
    at('production', async () => {
      const h = await hotel(people(3), TEN);
      await h.auto.run();
      const rooms = h.rooms();
      await h.auto.change(false, 'admin');
      assert.equal((h.settings.settings as Row).other, 1);
      const writes = h.emma.writes.length;
      await h.auto.run();
      assert.equal(h.emma.writes.length, writes);
      assert.deepEqual(h.rooms(), rooms);
      const shown = await h.auto.overview();
      assert.equal(shown.enabled, false);
      assert.equal(shown.rooms.length, 3);
    }));

  it('starts at once when an admin switches it on', async () => {
    const h = await hotel(people(3), TEN, false);
    await h.auto.change(true, 'admin');
    await h.auto.run();
    assert.equal(h.given(), 3);
  });

  it('never starts by itself on a computer that is not the hotel server', () =>
    at(undefined, async () => {
      const h = await hotel(people(3), TEN);
      h.settings.settings = {};
      await h.auto.run();
      assert.equal(h.emma.writes.length, 0);
      assert.equal((await h.auto.overview()).enabled, false);
    }));

  it('cleans up what the first version only showed', async () => {
    const h = await hotel(people(1), TEN);
    h.ledger.push({ id: 'old', hotelId: 'CHBRNPR', reservationId: id(1), roomNumber: '601', state: 'auto', preview: true, moves: 0, assignedAt: new Date(), updatedAt: new Date() });
    assert.equal((await h.auto.overview()).rooms.length, 0);
    await h.auto.run();
    assert.deepEqual(h.ledger.map((row) => row.preview), [false]);
    assert.equal(h.given(), 1);
  });
});

describe('automatic rooms: changing them', () => {
  /** Two guests have the only finished rooms, on the 5th floor. */
  async function twoOnFive() {
    const h = await hotel(people(2), ['503', '504', '603', '604']);
    h.setStatus('603', 'DI');
    h.setStatus('604', 'DI');
    h.auto.hour = 18;
    await h.auto.run();
    assert.deepEqual(Object.values(h.rooms()).sort(), ['503', '504']);
    h.auto.hour = 12;
    return h;
  }
  /** The 6th floor is ready, and nobody can use the rooms on the 5th any more. */
  const loseFive = (h: Awaited<ReturnType<typeof twoOnFive>>) => {
    for (const number of ['603', '604']) h.setStatus(number, 'IN');
    for (const number of ['503', '504']) h.setStatus(number, 'OO');
  };

  it('leaves everybody where they are when better rooms get ready', async () => {
    const h = await twoOnFive();
    const before = h.rooms();
    for (const number of ['603', '604']) h.setStatus(number, 'IN');
    for (const hour of [12, 17, 18, 22]) {
      h.auto.hour = hour;
      await h.auto.quarter();
    }
    assert.deepEqual(h.rooms(), before);
    assert.equal(h.emma.writes.length, 2);
  });

  it('gives another room in EMMA when nobody can use the first one any more', async () => {
    const h = await twoOnFive();
    loseFive(h);
    await h.auto.quarter();
    assert.deepEqual(Object.values(h.rooms()).sort(), ['603', '604']);
    assert.ok((await h.auto.overview()).rooms.every((row) => row.previousRoom?.startsWith('5')));
    await h.auto.quarter();
    assert.equal(h.emma.writes.length, 4);
  });

  it('moves nobody when the room is all right again a few minutes later', async () => {
    const h = await twoOnFive();
    const before = h.rooms();
    for (let i = 0; i < 5; i++) {
      loseFive(h);
      await h.auto.run();
      h.auto.minutes += 5;
      await h.auto.run();
      for (const number of ['503', '504']) h.setStatus(number, 'IN');
      h.auto.minutes += 5;
      await h.auto.run();
    }
    assert.deepEqual(h.rooms(), before);
    assert.equal(h.emma.writes.length, 2);
  });

  it('never touches a room given or changed by a person', async () => {
    const h = await twoOnFive();
    h.emma.byId(id(1)).room = '0523';
    loseFive(h);
    await h.auto.quarter();
    assert.equal(h.rooms()[id(1)], '523');
    assert.equal(h.ledger.find((row) => row.reservationId === id(1))!.state, 'person');
    // Not even when the person takes the room away again.
    h.emma.byId(id(1)).room = '';
    await h.auto.quarter();
    assert.equal(h.rooms()[id(1)], null);
    assert.ok(h.rooms()[id(2)]!.startsWith('6'));
  });

  it('never touches a guest who waits or is checked in, known to our server or not', async () => {
    const h = await twoOnFive();
    const before = h.rooms();
    h.emma.byId(id(1)).queue = true;
    h.emma.byId(id(2)).checkIn = true;
    loseFive(h);
    await h.auto.quarter();
    assert.deepEqual(h.rooms(), before);
  });

  it('stops at a guest who comes to the desk in the very last second', async () => {
    const h = await twoOnFive();
    const before = h.rooms();
    loseFive(h);
    await h.auto.run();
    h.auto.minutes += 10;
    // The plan is made from the first read; right after it both come to the desk.
    h.emma.onRead = () => {
      h.emma.byId(id(1)).queue = true;
      h.emma.byId(id(2)).queue = true;
    };
    await h.auto.run();
    assert.deepEqual(h.rooms(), before);
    assert.equal(h.emma.writes.length, 2);
  });

  it('gives no room to a guest in the queue', async () => {
    const h = await hotel([{ id: id(1), queue: true }, { id: id(2) }], TEN);
    await h.auto.run();
    assert.equal(h.rooms()[id(1)], null);
    assert.notEqual(h.rooms()[id(2)], null);
  });

  it('leaves a room a person wants to keep, until they let go', async () => {
    const h = await twoOnFive();
    const room = h.rooms()[id(1)]!;
    await assert.rejects(h.auto.keep(id(1), '610', true, 'user'));
    await h.auto.keep(id(1), room, true, 'user');
    loseFive(h);
    await h.auto.quarter();
    assert.equal(h.rooms()[id(1)], room);
    assert.ok(h.rooms()[id(2)]!.startsWith('6'));
    assert.equal((await h.auto.overview()).rooms.find((row) => row.reservationId === id(1))!.kept, true);
    await h.auto.keep(id(1), room, false, 'user');
    await h.auto.quarter();
    assert.deepEqual(Object.values(h.rooms()).sort(), ['603', '604']);
  });

  it('leaves a room that is on a printed registration card or locked in EMMA', async () => {
    const h = await twoOnFive();
    const before = h.rooms();
    h.printJobs.push({ kind: 'REGISTRATION_CARD', reservationId: id(1), status: 'PRINTED', createdAt: new Date() });
    h.emma.byId(id(2)).noMove = true;
    loseFive(h);
    await h.auto.quarter();
    assert.deepEqual(h.rooms(), before);
  });

  it('waits by day while a room is cleaned once more, but not in the evening', async () => {
    const h = await twoOnFive();
    const before = h.rooms();
    for (const number of ['603', '604']) h.setStatus(number, 'IN');
    h.setStatus(before[id(1)]!, 'DI');
    await h.auto.quarter();
    assert.deepEqual(h.rooms(), before);
    h.auto.hour = 18;
    await h.auto.quarter();
    assert.ok(h.rooms()[id(1)]!.startsWith('6'));
    assert.equal(h.rooms()[id(2)], before[id(2)]);
  });
});

describe('automatic rooms: when EMMA does not play along', () => {
  it('finds out later what happened to a write that broke off', async () => {
    for (const arrived of [true, false]) {
      const h = await hotel(people(1), TEN);
      h.emma.onWrite = (guest, room) => {
        if (arrived) h.emma.byId(guest).room = room;
        return 'break';
      };
      await h.auto.run();
      assert.equal((await h.auto.overview()).problem?.code, 'emma');
      h.emma.onWrite = () => 'ok';
      await h.auto.run();
      assert.equal(h.given(), 1);
      assert.equal(h.ledger[0]!.state, 'auto');
      assert.equal(h.ledger[0]!.roomNumber, h.rooms()[id(1)]);
      assert.equal(h.ledger[0]!.pendingRoom, null);
    }
  });

  it('stops after three refusals and takes other rooms the next time', async () => {
    const h = await hotel(people(5), TEN);
    const asked: string[] = [];
    h.emma.onWrite = (guest, room) => {
      asked.push(`${guest}|${room}`);
      return { error: 'Not possible' };
    };
    await h.auto.run();
    assert.equal(asked.length, 3);
    assert.equal(h.ledger.length, 0);
    assert.equal((await h.auto.overview()).problem?.code, 'emma');
    await h.auto.run();
    assert.equal(new Set(asked).size, asked.length);
    h.emma.onWrite = () => 'ok';
    await h.auto.run();
    assert.equal(h.given(), 5);
    assert.equal((await h.auto.overview()).problem, null);
  });

  it('leaves a guest in a room that EMMA only showed a little later', async () => {
    const h = await hotel(people(1), TEN);
    h.emma.onWrite = () => 'silent';
    await h.auto.run();
    const [{ id: guest, room }] = h.emma.writes as [{ id: string; room: string }];
    h.emma.byId(guest).room = room;
    h.emma.onWrite = () => 'ok';
    for (let i = 0; i < 3; i++) await h.auto.run();
    assert.equal(h.emma.writes.length, 1);
    assert.equal(h.rooms()[id(1)], room.slice(1));
  });

  it('leaves a guest in their room when EMMA refuses it to others', async () => {
    const h = await hotel(people(3), TEN);
    await h.auto.run();
    const room = h.rooms()[id(1)]!;
    const writes = h.emma.writes.length;
    h.service.noteRefusals('CHBRNPR', [
      { reservationId: id(2), roomNumber: room },
      { reservationId: id(3), roomNumber: room },
    ]);
    await h.auto.run();
    assert.equal(h.rooms()[id(1)], room);
    assert.equal(h.emma.writes.length, writes);
  });

  it('stops at once when it is switched off in the middle', async () => {
    const h = await hotel(people(5), TEN);
    h.emma.onWrite = () => {
      h.settings.settings = { guestRoomAutoAssign: { enabled: false } };
      return 'ok';
    };
    await h.auto.run();
    assert.equal(h.given(), 1);
  });
});

/** A whole day with colleagues who check in, assign, change and take away rooms at any moment. */
describe('automatic rooms: made-up days', () => {
  let movedOnAllDays = 0;
  after(() => assert.ok(movedOnAllDays > 0, 'no day where a room had to be replaced'));

  for (const seed of [1, 2, 3, 4, 5, 6]) {
    it(`breaks no rule on day ${seed}`, async () => {
      let state = seed * 7919;
      const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
      const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)]!;
      const all = Array.from({ length: 24 }, (_, i) => [String(601 + i), String(501 + i)]).flat();
      const CORNER = ['509', '510', '609', '610'];
      const booked = new Set([1, 2, 3, 4, 5, 6].map(id));
      const guests = people(26).map((row) => (booked.has(row.id) ? { ...row, snap: { roomType: 'PCMFCR' } } : row));
      const h = await hotel(guests, all);
      for (const room of all) if (random() < 0.7) h.setStatus(room, 'DI');

      /** What the server gave last; everything else in EMMA came from a person. */
      const own = new Map<string, string>();
      const wrong: string[] = [];
      let moved = 0;
      const holders = (room: string) => h.emma.reservations.filter((row) => !row.checkOut && row.room === room);
      const colleague = () => {
        const guest = pick(h.emma.reservations);
        const free = all.filter((room) => !holders(room.padStart(4, '0')).length);
        const action = random();
        if (guest.checkIn) return;
        if (action < 0.35) guest.queue = true;
        else if (action < 0.6 && guest.room) guest.checkIn = true;
        else if (action < 0.85 && free.length) guest.room = pick(free).padStart(4, '0');
        else if (action < 0.9) guest.room = '';
      };
      h.emma.onRead = () => {
        if (random() < 0.25) colleague();
      };
      h.emma.onWrite = (guestId, room) => {
        const guest = h.emma.byId(guestId);
        // One colleague action may fall between the last look and the write; nothing can prevent that.
        const before = lastLook.get(guestId)!;
        if (before.queue || before.checkIn) wrong.push(`${guestId} waits or is in the house`);
        if (before.room && before.room !== own.get(guestId)) wrong.push(`${guestId} had a room from a person`);
        if (h.room(room.slice(1)).metadata.emma.statusCode !== 'IN') wrong.push(`${room} is not inspected`);
        if (before.room) {
          moved += 1;
          const old = h.room(before.room.slice(1));
          const good = old.metadata.emma.statusCode === 'IN' && holders(before.room).length === 1;
          if (good) wrong.push(`${guestId} left ${before.room}, which was fine`);
        }
        if (booked.has(guestId) && !CORNER.includes(room.slice(1))) wrong.push(`${guestId} booked a corner, got ${room}`);
        if (guest.room !== before.room || guest.queue !== before.queue || guest.checkIn !== before.checkIn) {
          return { error: 'changed meanwhile' };
        }
        if (holders(room).length) return { error: 'taken meanwhile' };
        own.set(guestId, room);
        return 'ok';
      };
      const lastLook = new Map<string, FakeReservation>();
      const answer = h.emma.fetch;
      h.emma.fetch = async (url, init) => {
        for (const row of h.emma.reservations) {
          if (String(init?.body).includes('GET Reservations')) lastLook.set(row.id, { ...row });
        }
        return answer(url, init);
      };

      for (let hour = 10; hour < 23; hour++) {
        h.auto.hour = hour;
        for (const room of all) if (random() < 0.15) h.setStatus(room, 'IN');
        if (random() < 0.3) h.setStatus(pick(all), 'DI');
        if (random() < 0.5) h.setStatus(pick(all), 'OO');
        for (let i = 0; i < 3; i++, h.auto.minutes += 20) await h.auto.run();
        // Our reservations follow EMMA a little later.
        for (const row of h.emma.reservations) {
          Object.assign(h.snapshot(row.id), {
            checkIn: row.checkIn === true,
            checkInQueue: row.queue === true && !row.checkIn,
            inTodayArrivals: !row.checkIn,
            roomId: row.room || null,
            updatedAt: new Date(),
          });
        }
        const taken = h.emma.reservations.flatMap((row) => (row.room ? [row.room] : []));
        assert.equal(new Set(taken).size, taken.length, 'a room was given twice');
      }
      assert.deepEqual(wrong, []);
      assert.ok(own.size > 3);
      movedOnAllDays += moved;
    });
  }
});
