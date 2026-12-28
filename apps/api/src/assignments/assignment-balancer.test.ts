import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  balanceDailyCleaningAssignments,
  dayBoundsFromIso,
  daysBetweenIso,
  isLateShiftWindow,
  isPublicAreaDue,
  summarize,
  type BalanceWorkItem,
  type EligibleCleaner,
} from './assignment-balancer';

function dirtyRoom(n: string, pinned = false, assignee: string | null = null): BalanceWorkItem {
  return {
    key: `r-${n}`,
    kind: 'ROOM',
    workType: 'DIRTY',
    roomId: `id-${n}`,
    roomNumber: n,
    floor: Math.floor(parseInt(n, 10) / 100) || null,
    pinned,
    assigneeUserId: assignee,
  };
}

function restant(n: string): BalanceWorkItem {
  return { ...dirtyRoom(n), key: `rest-${n}`, workType: 'RESTANT' };
}

function publicItem(id: string, floor = 1): BalanceWorkItem {
  return {
    key: `p-${id}`,
    kind: 'PUBLIC_AREA',
    workType: 'PUBLIC',
    publicAreaId: id,
    floor,
    pinned: false,
    assigneeUserId: null,
  };
}

describe('balanceDailyCleaningAssignments', () => {
  it('returns empty when no housekeepers', () => {
    const result = balanceDailyCleaningAssignments([dirtyRoom('101')], []);
    assert.equal(result.assignments.length, 0);
  });

  it('preserves pinned assignees', () => {
    const items = [
      dirtyRoom('101', true, 'pinned-hk'),
      dirtyRoom('102'),
      dirtyRoom('103'),
    ];
    const cleaners: EligibleCleaner[] = [
      { housekeeperId: 'a', isLateShift: false },
      { housekeeperId: 'b', isLateShift: false },
    ];
    const { assignments } = balanceDailyCleaningAssignments(items, cleaners);
    const pinned = assignments.find((a) => a.key === 'r-101');
    assert.equal(pinned?.housekeeperId, 'pinned-hk');
  });

  it('assigns all restants to one cleaner by default', () => {
    const items = [restant('201'), restant('202'), restant('203'), dirtyRoom('101')];
    const cleaners: EligibleCleaner[] = [
      { housekeeperId: 'a', isLateShift: false },
      { housekeeperId: 'b', isLateShift: false },
    ];
    const { assignments } = balanceDailyCleaningAssignments(items, cleaners);
    const restAssignees = new Set(
      assignments.filter((a) => a.key.startsWith('rest-')).map((a) => a.housekeeperId),
    );
    assert.equal(restAssignees.size, 1);
  });

  it('splits restants across preferred assignees', () => {
    const items = [
      restant('201'),
      restant('202'),
      restant('203'),
      restant('204'),
      dirtyRoom('101'),
    ];
    const cleaners: EligibleCleaner[] = [
      { housekeeperId: 'a', isLateShift: false },
      { housekeeperId: 'b', isLateShift: false },
    ];
    const { summaries } = balanceDailyCleaningAssignments(items, cleaners, {
      preferredRestantIds: ['a', 'b'],
    });
    const a = summaries.find((s) => s.housekeeperId === 'a')!;
    const b = summaries.find((s) => s.housekeeperId === 'b')!;
    assert.equal(a.restantCount + b.restantCount, 4);
    assert.equal(a.restantCount, 2);
    assert.equal(b.restantCount, 2);
  });

  it('gives late shift fewer dirty rooms and more public', () => {
    const rooms = Array.from({ length: 20 }, (_, i) => dirtyRoom(String(101 + i)));
    const publics = ['g1', 'g2', 'g3', 'g4'].map((id) => publicItem(id));
    const cleaners: EligibleCleaner[] = [
      { housekeeperId: 'early', isLateShift: false },
      { housekeeperId: 'late', isLateShift: true },
    ];
    const { summaries } = balanceDailyCleaningAssignments([...rooms, ...publics], cleaners);
    const early = summaries.find((s) => s.housekeeperId === 'early')!;
    const late = summaries.find((s) => s.housekeeperId === 'late')!;
    assert.equal(early.roomCount, 11);
    assert.equal(late.roomCount, 9);
    assert.ok(late.publicCount >= early.publicCount);
  });

  it('carves contiguous floor clusters instead of scattering', () => {
    // 3 rooms on each of floors 1–4
    const rooms: BalanceWorkItem[] = [];
    for (const floor of [1, 2, 3, 4]) {
      for (const unit of [1, 2, 3]) {
        rooms.push(dirtyRoom(`${floor}0${unit}`));
      }
    }
    const cleaners: EligibleCleaner[] = [
      { housekeeperId: 'a', isLateShift: false },
      { housekeeperId: 'b', isLateShift: false },
    ];
    const { summaries, assignments } = balanceDailyCleaningAssignments(rooms, cleaners);
    assert.equal(assignments.length, 12);
    for (const s of summaries) {
      assert.equal(s.roomCount, 6);
      const floors = [...s.floors].sort((x, y) => x - y);
      // Contiguous block: max - min + 1 === number of distinct floors (no holes)
      assert.equal(floors[floors.length - 1]! - floors[0]! + 1, floors.length);
    }
    // No interleaving: floors of a and b should be disjoint ranges
    const floorsA = new Set(summaries.find((s) => s.housekeeperId === 'a')!.floors);
    const floorsB = new Set(summaries.find((s) => s.housekeeperId === 'b')!.floors);
    for (const f of floorsA) assert.equal(floorsB.has(f), false);
  });

  it('gives the stayover person no departures on a normal day', () => {
    const rooms = Array.from({ length: 10 }, (_, i) => dirtyRoom(String(101 + i)));
    const restants = [restant('201'), restant('202'), restant('203'), restant('204')];
    const cleaners: EligibleCleaner[] = [
      { housekeeperId: 'rest', isLateShift: false },
      { housekeeperId: 'full', isLateShift: false },
    ];
    const { summaries } = balanceDailyCleaningAssignments([...rooms, ...restants], cleaners, {
      preferredRestantId: 'rest',
    });
    const rest = summaries.find((s) => s.housekeeperId === 'rest')!;
    const full = summaries.find((s) => s.housekeeperId === 'full')!;
    assert.equal(rest.restantCount, 4);
    assert.equal(rest.roomCount, 0);
    assert.equal(full.roomCount, 10);
  });

  it('picks a supervisor for the stayovers, not the cleaner with the supervisor role', () => {
    const items = [restant('201'), restant('202'), dirtyRoom('101'), dirtyRoom('102')];
    const cleaners: EligibleCleaner[] = [
      { housekeeperId: 'cleaner', isLateShift: false },
      { housekeeperId: 'late-supervisor', isLateShift: true, isSupervisor: true },
      { housekeeperId: 'supervisor', isLateShift: false, isSupervisor: true },
    ];
    for (const dateIso of ['2026-12-28', '2026-12-29', '2026-12-30']) {
      const { summaries } = balanceDailyCleaningAssignments(items, cleaners, { dateIso });
      assert.equal(summaries.find((s) => s.housekeeperId === 'supervisor')!.restantCount, 2);
    }
  });

  it('counts a thorough stayover like a departure when the stayover person has to help', () => {
    const rooms = Array.from({ length: 60 }, (_, i) => dirtyRoom(String(101 + i)));
    const help = (thorough: number) => {
      const restants = Array.from({ length: 18 }, (_, i) => ({
        ...restant(String(301 + i)),
        isExtensive: i < thorough,
      }));
      const { summaries } = balanceDailyCleaningAssignments([...rooms, ...restants], [
        { housekeeperId: 'cleaner', isLateShift: false },
        { housekeeperId: 'rest', isLateShift: false, isSupervisor: true },
      ]);
      return summaries.find((s) => s.housekeeperId === 'rest')!.roomCount;
    };
    assert.equal(help(0), 18);
    assert.equal(help(9), 11);
    assert.equal(help(18), 4);
  });

  it('does not take someone for the stayover person because of a few stayovers set by hand', () => {
    const byHand = { ...restant('201'), pinned: true, assigneeUserId: 'a' };
    const rooms = Array.from({ length: 10 }, (_, i) => dirtyRoom(String(101 + i)));
    const { summaries } = balanceDailyCleaningAssignments([byHand, ...rooms], [
      { housekeeperId: 'a', isLateShift: false },
      { housekeeperId: 'b', isLateShift: false },
    ]);
    assert.equal(summaries.find((s) => s.housekeeperId === 'a')!.roomCount, 5);
  });

  it('changes daily who works on which floors', () => {
    const rooms = [1, 2, 3, 4].flatMap((f) => [1, 2, 3].map((n) => dirtyRoom(`${f}0${n}`)));
    const cleaners: EligibleCleaner[] = [
      { housekeeperId: 'a', isLateShift: false },
      { housekeeperId: 'b', isLateShift: false },
      { housekeeperId: 'c', isLateShift: false },
    ];
    const topPeople = new Set<string>();
    for (let day = 1; day <= 20; day++) {
      const dateIso = `2026-12-${String(day).padStart(2, '0')}`;
      const { assignments } = balanceDailyCleaningAssignments(rooms, cleaners, { dateIso });
      const who = (n: string) => assignments.find((a) => a.key === `r-${n}`)!.housekeeperId;
      topPeople.add(who('403'));
    }
    assert.deepEqual([...topPeople].sort(), ['a', 'b', 'c']);
  });

  describe('checkouts', () => {
    const occupied = (n: string): BalanceWorkItem => ({ ...dirtyRoom(n), guestInRoom: true });
    const crew: EligibleCleaner[] = [
      { housekeeperId: 'a', isLateShift: false },
      { housekeeperId: 'b', isLateShift: false },
      { housekeeperId: 'late', isLateShift: true },
    ];
    /** Four floors with ten rooms each; every n-th guest is still in. */
    const house = (everyNth: number) =>
      [1, 2, 3, 4].flatMap((f) =>
        Array.from({ length: 10 }, (_, i) => {
          const n = String(f * 100 + i + 1);
          return i % everyNth === 0 ? occupied(n) : dirtyRoom(n);
        }),
      );
    const roomsOf = (id: string, rooms: BalanceWorkItem[], people = crew) => {
      const { assignments } = balanceDailyCleaningAssignments(rooms, people, {
        dateIso: '2026-12-28',
      });
      const keys = new Set(assignments.filter((a) => a.housekeeperId === id).map((a) => a.key));
      return rooms.filter((r) => keys.has(r.key));
    };

    it('gives the late shift only rooms with the guest still in', () => {
      const rooms = house(2);
      const late = roomsOf('late', rooms);
      assert.ok(late.length > 0);
      assert.ok(late.every((r) => r.guestInRoom));
      const free = (id: string) => roomsOf(id, rooms).filter((r) => !r.guestInRoom).length;
      assert.equal(free('a') + free('b'), 20);
    });

    it('fills up with free rooms when there are too few guests left', () => {
      const rooms = house(5);
      const late = roomsOf('late', rooms);
      assert.equal(late.filter((r) => r.guestInRoom).length, 8);
      assert.ok(late.length > 8);
    });

    it('does not change how many rooms anyone gets', () => {
      const count = (rooms: BalanceWorkItem[]) => crew.map((c) => roomsOf(c.housekeeperId, rooms).length);
      const plain = house(2).map((r) => ({ ...r, guestInRoom: false }));
      for (const everyNth of [1, 2, 5]) assert.deepEqual(count(house(everyNth)), count(plain));
    });

    it('keeps the late shift on few floors', () => {
      const floors = new Set(roomsOf('late', house(2)).map((r) => r.floor));
      assert.ok(floors.size <= 3);
    });

    it('works without a late shift', () => {
      const people = crew.filter((c) => !c.isLateShift);
      assert.equal(roomsOf('a', house(2), people).length, 20);
    });
  });

  describe('rules for one day', () => {
    /** Four floors with ten rooms each. */
    const house = [1, 2, 3, 4].flatMap((f) =>
      Array.from({ length: 10 }, (_, i) => dirtyRoom(String(f * 100 + i + 1))),
    );
    const crew = (rules: Record<string, Partial<EligibleCleaner>> = {}): EligibleCleaner[] =>
      ['a', 'b', 'c', 'd'].map((id) => ({ housekeeperId: id, isLateShift: false, ...rules[id] }));
    const plan = (people: EligibleCleaner[], items = house, restantIds?: string[]) => {
      const { assignments } = balanceDailyCleaningAssignments(items, people, {
        dateIso: '2026-12-28',
        preferredRestantIds: restantIds,
      });
      assert.equal(assignments.length, items.length);
      assert.equal(new Set(assignments.map((a) => a.key)).size, items.length);
      const byKey = new Map(assignments.map((a) => [a.key, a.housekeeperId]));
      return (id: string) => items.filter((r) => byKey.get(r.key) === id);
    };

    it('gives fewer rooms to one person and the rest to the others', () => {
      const of = plan(crew({ b: { roomDelta: -4 } }));
      assert.equal(of('b').length, 6);
      assert.deepEqual(['a', 'c', 'd'].map((id) => of(id).length).sort(), [11, 11, 12]);
    });

    it('gives more rooms to one person', () => {
      const of = plan(crew({ b: { roomDelta: 5 } }));
      assert.equal(of('b').length, 15);
    });

    it('never goes below zero', () => {
      const of = plan(crew({ b: { roomDelta: -15 } }));
      assert.equal(of('b').length, 0);
      assert.equal(of('a').length + of('c').length + of('d').length, 40);
    });

    it('still hands out every room when everyone should get fewer', () => {
      const less = { roomDelta: -5 };
      const of = plan(crew({ a: less, b: less, c: less, d: less }));
      for (const id of ['a', 'b', 'c', 'd']) assert.equal(of(id).length, 10);
    });

    it('still hands out every room when one person should get more than there are', () => {
      assert.equal(plan(crew({ a: { roomDelta: 60 } }))('a').length, 40);
    });

    it('gives departures to the stayover person only when they should get some', () => {
      const items = [...house, ...Array.from({ length: 12 }, (_, i) => restant(String(501 + i)))];
      const dirtyOf = (people: EligibleCleaner[]) =>
        plan(people, items, ['d'])('d').filter((r) => r.workType === 'DIRTY').length;
      assert.equal(dirtyOf(crew()), 0);
      assert.equal(dirtyOf(crew({ d: { roomDelta: 3 } })), 3);
    });

    it('gives one person the floors set for today', () => {
      for (const floor of [1, 2, 3, 4]) {
        const mine = plan(crew({ c: { floors: [floor] } }))('c');
        assert.equal(mine.length, 10);
        assert.ok(mine.every((r) => r.floor === floor));
      }
    });

    it('fills up on the next floor when the floor has too few rooms', () => {
      const mine = plan(crew({ c: { floors: [4], roomDelta: 5 } }))('c');
      assert.equal(mine.filter((r) => r.floor === 4).length, 10);
      assert.equal(mine.filter((r) => r.floor === 3).length, 5);
    });

    it('shares a floor when two people have the same one', () => {
      const of = plan(crew({ a: { floors: [3] }, b: { floors: [3] } }));
      for (const id of ['a', 'b']) {
        assert.equal(of(id).length, 10);
        assert.equal(of(id).filter((r) => r.floor === 3).length, 5);
      }
    });

    it('serves the narrow wish before the wide one', () => {
      const of = plan(crew({ a: { floors: [2, 3] }, b: { floors: [3] } }));
      assert.ok(of('b').every((r) => r.floor === 3));
      assert.ok(of('a').every((r) => r.floor === 2));
    });

    it('works with a floor that has no work today', () => {
      const mine = plan(crew({ c: { floors: [7] } }))('c');
      assert.equal(mine.length, 10);
      assert.ok(mine.every((r) => r.floor === 4));
    });

    it('on the own floor, leaves the rooms with a guest to the late shift', () => {
      const items = house.map((r, i) => ({ ...r, guestInRoom: i % 2 === 0 }));
      const people = [
        ...crew({ a: { floors: [2], roomDelta: -4 } }),
        { housekeeperId: 'late', isLateShift: true },
      ];
      const of = plan(people, items);
      assert.ok(of('a').length > 0 && of('a').length <= 5);
      assert.ok(of('a').every((r) => r.floor === 2 && !r.guestInRoom));
      assert.ok(of('late').every((r) => r.guestInRoom));
    });

    it('gives the late shift rooms with a guest on the floor set for today', () => {
      const items = house.map((r, i) => ({ ...r, guestInRoom: i % 2 === 0 }));
      const mine = plan(
        [...crew(), { housekeeperId: 'late', isLateShift: true, floors: [2] }],
        items,
      )('late');
      assert.ok(mine.length > 5);
      assert.ok(mine.every((r) => r.floor === 2));
      assert.equal(mine.filter((r) => r.guestInRoom).length, 5);
    });

    it('splits the stayovers by the floors set for today', () => {
      const items = [1, 2, 3, 4].flatMap((f) => [1, 2, 3].map((n) => restant(`${f}0${n}`)));
      const of = plan(crew({ a: { floors: [3, 4] } }), items, ['a', 'b']);
      assert.ok(of('a').every((r) => (r.floor ?? 0) >= 3));
      assert.ok(of('b').every((r) => (r.floor ?? 9) <= 2));
      assert.equal(of('a').length, 6);
    });
  });

  it('keeps pinned dirty rooms on their assignee when targets recarve the rest', () => {
    const rooms = [
      dirtyRoom('101', true, 'b'),
      dirtyRoom('102'),
      dirtyRoom('103'),
      dirtyRoom('104'),
    ];
    const cleaners: EligibleCleaner[] = [
      { housekeeperId: 'a', isLateShift: false },
      { housekeeperId: 'b', isLateShift: false },
    ];
    const { assignments } = balanceDailyCleaningAssignments(rooms, cleaners, {
      dirtyRoomTargets: new Map([
        ['a', 1],
        ['b', 3],
      ]),
    });
    assert.equal(assignments.find((a) => a.key === 'r-101')?.housekeeperId, 'b');
    assert.equal(assignments.filter((a) => a.housekeeperId === 'b').length, 3);
    assert.equal(assignments.filter((a) => a.housekeeperId === 'a').length, 1);
  });

  it('respects explicit dirty room targets', () => {
    const rooms = ['101', '102', '103', '104', '105', '106'].map((n) => dirtyRoom(n));
    const cleaners: EligibleCleaner[] = [
      { housekeeperId: 'a', isLateShift: false },
      { housekeeperId: 'b', isLateShift: false },
    ];
    const { summaries } = balanceDailyCleaningAssignments(rooms, cleaners, {
      dirtyRoomTargets: new Map([
        ['a', 4],
        ['b', 2],
      ]),
    });
    assert.equal(summaries.find((s) => s.housekeeperId === 'a')!.roomCount, 4);
    assert.equal(summaries.find((s) => s.housekeeperId === 'b')!.roomCount, 2);
  });

  it('redistributes unlocked people by rules when one count is locked', () => {
    const rooms = Array.from({ length: 9 }, (_, i) => dirtyRoom(String(101 + i)));
    const cleaners: EligibleCleaner[] = [
      { housekeeperId: 'a', isLateShift: false },
      { housekeeperId: 'b', isLateShift: false },
      { housekeeperId: 'late', isLateShift: true },
    ];
    const { summaries } = balanceDailyCleaningAssignments(rooms, cleaners, {
      dirtyRoomTargets: new Map([['a', 2]]),
    });
    assert.equal(summaries.find((s) => s.housekeeperId === 'a')!.roomCount, 2);
    const b = summaries.find((s) => s.housekeeperId === 'b')!.roomCount;
    const late = summaries.find((s) => s.housekeeperId === 'late')!.roomCount;
    assert.equal(b + late, 7);
    assert.ok(b > late);
  });

  it('leaves the departures to the others when two people share the stayovers', () => {
    const rooms = Array.from({ length: 12 }, (_, i) => dirtyRoom(String(101 + i)));
    const restants = [restant('201'), restant('202'), restant('203'), restant('204')];
    const cleaners: EligibleCleaner[] = [
      { housekeeperId: 'a', isLateShift: false },
      { housekeeperId: 'b', isLateShift: false },
      { housekeeperId: 'c', isLateShift: false },
    ];
    const { summaries } = balanceDailyCleaningAssignments([...rooms, ...restants], cleaners, {
      preferredRestantIds: ['a', 'b'],
    });
    assert.deepEqual(
      ['a', 'b', 'c'].map((id) => summaries.find((s) => s.housekeeperId === id)!.roomCount),
      [0, 0, 12],
    );
  });
});

describe('isLateShiftWindow', () => {
  it('detects 11–20 window', () => {
    // Use fixed UTC times that map to ~11:00–20:00 in Europe/Zurich (CEST = UTC+2 in summer)
    const start = new Date('2026-08-04T09:00:00.000Z'); // 11:00 Zurich summer
    const end = new Date('2026-08-04T18:00:00.000Z'); // 20:00 Zurich summer
    assert.equal(isLateShiftWindow(start, end, 'Europe/Zurich'), true);
  });

  it('rejects early shift', () => {
    const start = new Date('2026-08-04T04:00:00.000Z'); // 06:00 Zurich
    const end = new Date('2026-08-04T13:00:00.000Z'); // 15:00 Zurich
    assert.equal(isLateShiftWindow(start, end, 'Europe/Zurich'), false);
  });
});

describe('dayBoundsFromIso', () => {
  it('uses Europe/Zurich midnight (CEST = UTC+2 in summer)', () => {
    const { from, to } = dayBoundsFromIso('2026-08-13');
    assert.equal(from.toISOString(), '2026-08-12T22:00:00.000Z');
    assert.equal(to.toISOString(), '2026-08-13T22:00:00.000Z');
  });

  it('uses Europe/Zurich midnight (CET = UTC+1 in winter)', () => {
    const { from, to } = dayBoundsFromIso('2026-01-15');
    assert.equal(from.toISOString(), '2026-01-14T23:00:00.000Z');
    assert.equal(to.toISOString(), '2026-01-15T23:00:00.000Z');
  });

  it('keeps a same-hotel-day assignment after Zurich midnight on a UTC server clock', () => {
    const { from } = dayBoundsFromIso('2026-08-13');
    // 00:21 Zurich on Aug 13 = 22:21 UTC Aug 12 — must NOT be treated as stale
    const assignedAt = new Date('2026-08-12T22:21:00.000Z');
    assert.ok(assignedAt >= from);
  });
});

describe('isPublicAreaDue / overdue days', () => {
  it('due when never cleaned', () => {
    assert.equal(isPublicAreaDue({ lastCompletedOn: null, frequencyDays: 2, dateIso: '2026-08-04' }), true);
  });

  it('respects every-2-days frequency', () => {
    assert.equal(
      isPublicAreaDue({ lastCompletedOn: '2026-08-03', frequencyDays: 2, dateIso: '2026-08-04' }),
      false,
    );
    assert.equal(
      isPublicAreaDue({ lastCompletedOn: '2026-08-02', frequencyDays: 2, dateIso: '2026-08-04' }),
      true,
    );
  });

  it('computes overdue days', () => {
    assert.equal(daysBetweenIso('2026-08-01', '2026-08-04'), 3);
  });
});

describe('summarize', () => {
  it('counts only what people really have and hands out nothing', () => {
    const rows = summarize(
      [
        { housekeeperId: 'a', isLateShift: false },
        { housekeeperId: 'b', isLateShift: false },
      ],
      new Map(),
      [dirtyRoom('101', false, 'a'), dirtyRoom('201', false, 'a'), dirtyRoom('301')],
    );
    assert.deepEqual(
      rows.map((r) => [r.housekeeperId, r.roomCount, r.floors]),
      [
        ['a', 2, [1, 2]],
        ['b', 0, []],
      ],
    );
  });
});
