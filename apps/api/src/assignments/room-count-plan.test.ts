import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  FULL_DAY_ROOMS,
  LATE_SHIFT_MAX_ROOMS,
  PUBLIC_HELP_MAX_ROOMS,
  RESTANT_SHARE,
  planRoomCounts,
  type RoomCountPerson,
} from './room-count-plan';

function person(id: string, extra: Partial<RoomCountPerson> = {}): RoomCountPerson {
  return {
    id,
    isLateShift: false,
    isSupervisor: false,
    isPublic: false,
    restantWork: null,
    ...extra,
  };
}

const team = [
  person('c1'),
  person('c2'),
  person('c3'),
  person('late', { isLateShift: true, isPublic: true }),
  person('sup', { isSupervisor: true }),
  person('public', { isPublic: true }),
  person('rest', { isSupervisor: true, restantWork: 60 * RESTANT_SHARE }),
];

const sum = (counts: Map<string, number>) => [...counts.values()].reduce((s, n) => s + n, 0);

describe('planRoomCounts', () => {
  it('gives a supervisor half of what a cleaner gets, the late shift a bit less than a cleaner', () => {
    const counts = planRoomCounts(team, 87); // 3 × 20 + 17 + 10
    assert.equal(counts.get('c1'), 20);
    assert.equal(counts.get('c3'), 20);
    assert.equal(counts.get('late'), 17);
    assert.equal(counts.get('sup'), 10);
    assert.equal(counts.get('public'), 0);
    assert.equal(counts.get('rest'), 0);
  });

  it('never goes over the maximum of the late shift while others can take the rooms', () => {
    const counts = planRoomCounts(team, 95);
    assert.equal(counts.get('late'), LATE_SHIFT_MAX_ROOMS);
    assert.equal(sum(counts), 95);
  });

  it('asks the public cleaner first on a very full day, then the stayover person', () => {
    const fullDay = 3 * FULL_DAY_ROOMS + LATE_SHIFT_MAX_ROOMS + FULL_DAY_ROOMS / 2;
    const a = planRoomCounts(team, fullDay + 6);
    assert.equal(a.get('public'), 6);
    assert.equal(a.get('rest'), 0);
    const b = planRoomCounts(team, fullDay + PUBLIC_HELP_MAX_ROOMS + 5);
    assert.equal(b.get('public'), PUBLIC_HELP_MAX_ROOMS);
    assert.equal(b.get('rest'), 5);
    assert.equal(b.get('c1'), FULL_DAY_ROOMS);
  });

  it('gives the stayover person only what fits beside the stayovers', () => {
    const counts = planRoomCounts(team, 150);
    // 60 stayovers are as much as 13 departures, so 8 are left up to a full day.
    assert.equal(counts.get('rest'), 8);
    assert.ok(counts.get('c1')! > FULL_DAY_ROOMS);
    assert.equal(sum(counts), 150);
  });

  it('hands out every room for any number of rooms and any crew', () => {
    const crews = [
      team,
      [person('only')],
      [person('rest', { restantWork: 40 * RESTANT_SHARE })],
      [person('late', { isLateShift: true })],
      [person('public', { isPublic: true }), person('rest', { restantWork: 90 * RESTANT_SHARE })],
      [person('sup', { isSupervisor: true }), person('late', { isLateShift: true })],
    ];
    for (const crew of crews) {
      for (let total = 0; total <= 200; total++) {
        const counts = planRoomCounts(crew, total);
        assert.equal(sum(counts), total);
        assert.ok([...counts.values()].every((n) => Number.isInteger(n) && n >= 0));
      }
    }
  });

  it('keeps cleaners within one room of each other', () => {
    for (let total = 1; total <= 200; total++) {
      const counts = planRoomCounts(team, total);
      const cleaners = ['c1', 'c2', 'c3'].map((id) => counts.get(id)!);
      assert.ok(Math.max(...cleaners) - Math.min(...cleaners) <= 1, `${total}: ${cleaners}`);
    }
  });
});
