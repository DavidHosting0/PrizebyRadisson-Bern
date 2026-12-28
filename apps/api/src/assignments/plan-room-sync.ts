import { DerivedRoomStatus } from '@housekeeping/shared';

export type PlanRoomTask = {
  workType: 'DIRTY' | 'RESTANT' | 'PUBLIC';
  assigneeUserId: string | null;
  pinned: boolean;
  completedAt: Date | null;
};

const STARTED: ReadonlySet<DerivedRoomStatus> = new Set([
  DerivedRoomStatus.IN_PROGRESS,
  DerivedRoomStatus.CLEAN,
  DerivedRoomStatus.INSPECTED,
]);

/**
 * What to do with a planned room that is no longer waiting to be cleaned. Until the end of the
 * day it stays with whoever had it, so the board can say how far everyone is; a departure is
 * finished once it is clean. Stayovers are finished in the task list, not by the room status.
 */
export function settlePlanRoom(
  task: PlanRoomTask,
  status: DerivedRoomStatus | undefined,
  isToday: boolean,
): 'delete' | 'keep' | 'complete' {
  if (!isToday || !task.assigneeUserId || !status || !STARTED.has(status)) {
    return task.pinned ? 'keep' : 'delete';
  }
  const isClean = status !== DerivedRoomStatus.IN_PROGRESS;
  return isClean && task.workType === 'DIRTY' && !task.completedAt ? 'complete' : 'keep';
}

/** A finished departure that is dirty again needs someone new. */
export function mustReopenPlanRoom(task: PlanRoomTask, workType: PlanRoomTask['workType']): boolean {
  return task.completedAt !== null && task.workType === 'DIRTY' && workType === 'DIRTY';
}
