import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import * as balancer from './assignment-balancer';

// Saving rooms given out by hand and opening the board must keep working when the automatic
// assignment fails. Here it always fails.
const broken = mock.fn(() => {
  throw new Error('automatic assignment is broken');
});
const path = require.resolve('./assignment-balancer');
require.cache[path]!.exports = { ...balancer, balanceDailyCleaningAssignments: broken };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DailyCleaningService } = require('./daily-cleaning.service') as typeof import('./daily-cleaning.service');

type Task = {
  id: string;
  kind: 'ROOM';
  workType: 'DIRTY' | 'RESTANT';
  roomId: string;
  room: { id: string; roomNumber: string; floor: number };
  publicAreaId: null;
  publicArea: null;
  assigneeUserId: string | null;
  pinned: boolean;
  source: 'AUTO' | 'MANUAL';
  overdueDays: null;
  completedAt: null;
};

const room = (n: string, workType: Task['workType'] = 'DIRTY'): Task => ({
  id: `task-${n}`,
  kind: 'ROOM',
  workType,
  roomId: `room-${n}`,
  room: { id: `room-${n}`, roomNumber: n, floor: Number(n[0]) },
  publicAreaId: null,
  publicArea: null,
  assigneeUserId: null,
  pinned: false,
  source: 'AUTO',
  overdueDays: null,
  completedAt: null,
});

function setup() {
  const plan = { id: 'plan', status: 'DRAFT', savedAt: null, tasks: [room('101'), room('201'), room('301', 'RESTANT')] };
  const crew = ['ana', 'bo'].map((id) => ({ id, name: id, isLateShift: false, roomDelta: 0, floors: [] }));
  const prisma = {
    dailyCleaningPlan: { findUnique: async () => plan, update: async () => plan },
    dailyLateShiftOverride: { upsert: async () => ({}) },
    roomAssignment: { updateMany: async () => ({ count: 0 }) },
    dailyCleaningTask: {
      update: async ({ where, data }: { where: { id: string }; data: Partial<Task> }) =>
        Object.assign(plan.tasks.find((t) => t.id === where.id)!, data),
    },
  };
  const occupancy = { mapForRoomNumbers: async () => new Map() };
  const queue = { listInspectorCandidates: async () => [], listInspectorsForDate: async () => [] };
  const service = new DailyCleaningService(
    prisma as never,
    {} as never,
    occupancy as never,
    {} as never,
    {} as never,
    queue as never,
    {} as never,
  );
  Object.assign(service, {
    loadPlan: async () => plan,
    syncWorkItems: async () => ({ openRoomIds: new Set(plan.tasks.map((t) => t.roomId)) }),
    syncInspectReadyRooms: async () => undefined,
    syncRoomAssignmentsFromPlan: async () => undefined,
    listDeferredRooms: async () => [],
    listEligibleCleaners: async () => ({
      eligible: crew,
      allCleaners: crew,
      manual: [],
      warnings: [],
      onShift: [],
    }),
  });
  return { service, plan };
}

describe('assigning rooms by hand with a broken automatic assignment', () => {
  it('saves exactly what was given out and leaves the rest open', async () => {
    const { service, plan } = setup();
    await service.runAutoAssign('2026-12-29', {
      dirtyRoomAssignments: [
        { roomId: 'room-101', userId: 'bo' },
        { roomId: 'room-301', userId: 'ana' },
      ],
    });
    assert.deepEqual(
      plan.tasks.map((t) => [t.room.roomNumber, t.assigneeUserId]),
      [
        ['101', 'bo'],
        ['201', null],
        ['301', 'ana'],
      ],
    );
    assert.equal(broken.mock.callCount(), 0);
  });

  it('opens the day', async () => {
    const { service } = setup();
    const day = await service.getDailyPlan('2026-12-29');
    assert.equal(day.tasks.length, 3);
    assert.equal(broken.mock.callCount(), 0);
  });

  it('only the automatic assignment itself reports the error', async () => {
    const { service } = setup();
    await assert.rejects(service.runAutoAssign('2026-12-29', {}), /automatic assignment is broken/);
  });
});
