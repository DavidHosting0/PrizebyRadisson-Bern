import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DerivedRoomStatus } from '@housekeeping/shared';
import { mustReopenPlanRoom, settlePlanRoom, type PlanRoomTask } from './plan-room-sync';

const departure: PlanRoomTask = {
  workType: 'DIRTY',
  assigneeUserId: 'ana',
  pinned: false,
  completedAt: null,
};

test('a cleaned departure stays with its person and is finished', () => {
  assert.equal(settlePlanRoom(departure, DerivedRoomStatus.CLEAN, true), 'complete');
  assert.equal(settlePlanRoom(departure, DerivedRoomStatus.INSPECTED, true), 'complete');
  assert.equal(
    settlePlanRoom({ ...departure, completedAt: new Date() }, DerivedRoomStatus.INSPECTED, true),
    'keep',
  );
});

test('a room moved by hand is finished the same way', () => {
  assert.equal(settlePlanRoom({ ...departure, pinned: true }, DerivedRoomStatus.CLEAN, true), 'complete');
});

test('a departure that is being cleaned stays open with its person', () => {
  assert.equal(settlePlanRoom(departure, DerivedRoomStatus.IN_PROGRESS, true), 'keep');
});

test('a stayover is not finished by the room status', () => {
  const stayover: PlanRoomTask = { ...departure, workType: 'RESTANT', pinned: true };
  assert.equal(settlePlanRoom(stayover, DerivedRoomStatus.CLEAN, true), 'keep');
});

test('rooms without a person, left for tomorrow, out of order or of another day leave the plan', () => {
  assert.equal(settlePlanRoom({ ...departure, assigneeUserId: null }, DerivedRoomStatus.CLEAN, true), 'delete');
  assert.equal(settlePlanRoom(departure, DerivedRoomStatus.DIRTY, true), 'delete');
  assert.equal(settlePlanRoom(departure, DerivedRoomStatus.OUT_OF_ORDER, true), 'delete');
  assert.equal(settlePlanRoom(departure, undefined, true), 'delete');
  assert.equal(settlePlanRoom(departure, DerivedRoomStatus.CLEAN, false), 'delete');
  assert.equal(settlePlanRoom({ ...departure, pinned: true }, DerivedRoomStatus.CLEAN, false), 'keep');
});

test('only a finished departure is opened again', () => {
  const done: PlanRoomTask = { ...departure, completedAt: new Date() };
  assert.equal(mustReopenPlanRoom(done, 'DIRTY'), true);
  assert.equal(mustReopenPlanRoom(departure, 'DIRTY'), false);
  // "No cleaning wanted" finishes a stayover while the room stays dirty.
  assert.equal(mustReopenPlanRoom({ ...done, workType: 'RESTANT' }, 'RESTANT'), false);
});
