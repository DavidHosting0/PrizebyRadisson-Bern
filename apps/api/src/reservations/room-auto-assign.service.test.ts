import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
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
  protected override hours() {
    return { open: this.hour >= 10 && this.hour < 23, hour: this.hour };
  }
}

type Guest = FakeReservation & { snap?: Row };

/** The real services on arrays, and an EMMA that answers through a fake `fetch`. */
async function hotel(guests: Guest[], openRooms: string[], on: 'off' | 'preview' | 'live' = 'live') {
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
  if (on !== 'off') plan.settings.settings = { other: 1, roomAutoAssign: { enabled: true, live: on === 'live' } };
  const setStatus = (number: string, code: 'IN' | 'DI') => {
    const inspected = code === 'IN';
    Object.assign(plan.room(number), {
      metadata: { emma: { statusCode: code } },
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
    const h = await hotel(people(3), TEN, 'off');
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
    assert.ok(rooms.every((row) => row.roomStatus === 'INSPECTED' && !row.kept && !row.preview));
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

describe('automatic rooms: only showing', () => {
  it('starts without writing to EMMA and says what it would do', async () => {
    const h = await hotel(people(3), TEN, 'off');
    await h.auto.change({ enabled: true }, 'user');
    await h.auto.run();
    assert.equal(h.emma.writes.length, 0);
    assert.equal((h.settings.settings as Row).other, 1);
    const shown = await h.auto.overview();
    assert.equal(shown.preview, true);
    assert.equal(shown.rooms.length, 3);
    assert.ok(shown.rooms.every((row) => row.preview));
    assert.equal(shown.figures.withoutRoom, 0);

    await h.auto.change({ live: true }, 'user');
    await h.auto.run();
    await h.auto.run();
    assert.equal(h.given(), 3);
    const real = await h.auto.overview();
    assert.equal(real.preview, false);
    assert.ok(real.rooms.length === 3 && real.rooms.every((row) => !row.preview));

    // Switched off and on again, it goes on for real.
    await h.auto.change({ enabled: false }, 'user');
    assert.equal((await h.auto.overview()).enabled, false);
    await h.auto.change({ enabled: true }, 'user');
    assert.equal((await h.auto.overview()).preview, false);
  });

  it('tries it with one guest: a room, another one and back', async () => {
    const h = await hotel(people(3), TEN, 'preview');
    await h.auto.run();
    const planned = (await h.auto.overview()).rooms.find((row) => row.reservationId === id(2))!.roomNumber;
    const { steps } = await h.auto.test(id(2));
    assert.deepEqual(steps.map((step) => step.ok), [true, true, true]);
    assert.deepEqual([steps[0]!.room, steps[2]!.room], [planned, planned]);
    assert.notEqual(steps[1]!.room, planned);
    assert.deepEqual(h.rooms(), { [id(1)]: null, [id(2)]: planned, [id(3)]: null });
    // The other guests are still only shown.
    await h.auto.run();
    const shown = await h.auto.overview();
    assert.deepEqual(shown.rooms.map((row) => row.preview).sort(), [false, true, true]);
    assert.equal(new Set(shown.rooms.map((row) => row.roomNumber)).size, 3);
    assert.equal(h.emma.writes.length, 3);
  });

  it('tells what EMMA said when the test does not work', async () => {
    const h = await hotel(people(1), TEN, 'preview');
    await h.auto.run();
    h.emma.onWrite = () => ({ error: 'Not possible' });
    const { steps } = await h.auto.test(id(1));
    assert.deepEqual(steps.map((step) => [step.ok, step.message]), [[false, 'Not possible']]);
    assert.equal(h.given(), 0);
    await assert.rejects(h.auto.test(id(9)));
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
  const finishSix = (h: Awaited<ReturnType<typeof twoOnFive>>) => {
    h.setStatus('603', 'IN');
    h.setStatus('604', 'IN');
  };

  it('moves guests up in EMMA when better rooms get ready', async () => {
    const h = await twoOnFive();
    finishSix(h);
    await h.auto.run();
    assert.deepEqual(Object.values(h.rooms()).sort(), ['603', '604']);
    const [first] = (await h.auto.overview()).rooms;
    assert.ok(first!.previousRoom?.startsWith('5'));
    await h.auto.run();
    assert.equal(h.emma.writes.length, 4);
  });

  it('never touches a room given or changed by a person', async () => {
    const h = await twoOnFive();
    h.emma.byId(id(1)).room = '0523';
    finishSix(h);
    await h.auto.run();
    assert.equal(h.rooms()[id(1)], '523');
    assert.equal(h.ledger.find((row) => row.reservationId === id(1))!.state, 'person');
    // Not even when the person takes the room away again.
    h.emma.byId(id(1)).room = '';
    await h.auto.run();
    assert.equal(h.rooms()[id(1)], null);
    assert.ok(h.rooms()[id(2)]!.startsWith('6'));
  });

  it('never touches a guest who waits or is checked in, known to our server or not', async () => {
    const h = await twoOnFive();
    const before = h.rooms();
    h.emma.byId(id(1)).queue = true;
    h.emma.byId(id(2)).checkIn = true;
    finishSix(h);
    await h.auto.run();
    assert.deepEqual(h.rooms(), before);
  });

  it('stops at a guest who comes to the desk in the very last second', async () => {
    const h = await twoOnFive();
    const before = h.rooms();
    finishSix(h);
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
    finishSix(h);
    await h.auto.run();
    // The other guest stays as well: alone on the 6th floor, housekeeping would have two floors.
    assert.deepEqual(Object.values(h.rooms()).sort(), ['503', '504']);
    assert.equal((await h.auto.overview()).rooms.find((row) => row.reservationId === id(1))!.kept, true);
    await h.auto.keep(id(1), room, false, 'user');
    await h.auto.run();
    assert.deepEqual(Object.values(h.rooms()).sort(), ['603', '604']);
  });

  it('leaves a room that is on a printed registration card or locked in EMMA', async () => {
    const h = await twoOnFive();
    const before = h.rooms();
    h.printJobs.push({ kind: 'REGISTRATION_CARD', reservationId: id(1), status: 'PRINTED', createdAt: new Date() });
    h.emma.byId(id(2)).noMove = true;
    finishSix(h);
    await h.auto.run();
    assert.deepEqual(h.rooms(), before);
  });

  it('gives another room when the first one is dirty again or out of order', async () => {
    const h = await twoOnFive();
    h.setStatus('603', 'IN');
    h.setStatus('503', 'DI');
    h.setStatus('504', 'DI');
    await h.auto.run();
    const rooms = Object.values(h.rooms()).sort();
    assert.equal(rooms.filter((room) => room === '603').length, 1);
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

  it('stops at once when it is switched off in the middle', async () => {
    const h = await hotel(people(5), TEN);
    h.emma.onWrite = () => {
      h.settings.settings = { roomAutoAssign: { enabled: false, live: true } };
      return 'ok';
    };
    await h.auto.run();
    assert.equal(h.given(), 1);
  });
});

/** A whole day with colleagues who check in, assign, change and take away rooms at any moment. */
describe('automatic rooms: made-up days', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    it(`breaks no rule on day ${seed}`, async () => {
      let state = seed * 7919;
      const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
      const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)]!;
      const all = Array.from({ length: 24 }, (_, i) => [String(601 + i), String(501 + i)]).flat();
      const h = await hotel(people(26), all);
      for (const room of all) if (random() < 0.7) h.setStatus(room, 'DI');

      /** What the server gave last; everything else in EMMA came from a person. */
      const own = new Map<string, string>();
      const wrong: string[] = [];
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
        await h.auto.run();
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
    });
  }
});
