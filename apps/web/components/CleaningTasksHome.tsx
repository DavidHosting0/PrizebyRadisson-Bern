'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import type { InspectionQueueResponse, MyDailyTaskDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { ServiceRequestRow } from '@/lib/service-requests';
import { DuoBuildings, DuoCheck, DuoCleaning, DuoRooms, DuoService } from '@/components/nav/duotone-icons';
import { RequestTaskRow } from '@/components/tasks/RequestTaskRow';
import { TaskEmpty, TaskLabel, TaskRow, TaskSection } from '@/components/tasks/TaskList';
import { useToast } from '@/components/toast/ToastProvider';
import { NoCleaningRequestedModal } from '@/components/housekeeper/NoCleaningRequestedModal';

export type CleaningTasksHomePaths = {
  room: (roomId: string) => string;
  inspect: (roomId: string) => string;
  requests: string;
};

function parseApiError(raw: string): string {
  try {
    const j = JSON.parse(raw) as { message?: string | string[] };
    if (Array.isArray(j.message)) return j.message.join(', ');
    if (typeof j.message === 'string') return j.message;
  } catch {
    /* plain text */
  }
  return raw || 'Request failed';
}

/** Shared housekeeper / supervisor-mobile home: rooms, restants, public areas, inspections, requests. */
export function CleaningTasksHome({ paths }: { paths: CleaningTasksHomePaths }) {
  const t = useTranslations('housekeeper');
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [noCleaningTask, setNoCleaningTask] = useState<{
    id: string;
    roomNumber: string;
  } | null>(null);

  const claim = useMutation({
    mutationFn: (id: string) => api(`/service-requests/${id}/claim`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['service-requests'] }),
    onError: (e: Error) => toast.push(parseApiError(e.message), 'warning'),
  });

  const { data: daily, isLoading: dailyLoading, error: dailyError } = useQuery({
    queryKey: ['assignments', 'my-daily-tasks'],
    queryFn: () => api<{ date: string; tasks: MyDailyTaskDto[] }>('/assignments/my-daily-tasks'),
  });
  const { data: inspectionQueue } = useQuery({
    queryKey: ['assignments', 'my-inspection-tasks'],
    queryFn: () => api<InspectionQueueResponse>('/assignments/my-inspection-tasks'),
  });
  const { data: requests, isLoading: reqLoading } = useQuery({
    queryKey: ['service-requests'],
    queryFn: () => api<ServiceRequestRow[]>('/service-requests'),
  });

  const completeTask = useMutation({
    mutationFn: (taskId: string) =>
      api(`/assignments/daily-plan/tasks/${taskId}/complete`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['assignments', 'my-daily-tasks'] });
    },
    onError: (e: Error) => toast.push(parseApiError(e.message), 'warning'),
  });

  const claimInspection = useMutation({
    mutationFn: (id: string) =>
      api<InspectionQueueResponse>(`/assignments/inspection-tasks/${id}/claim`, { method: 'POST' }),
    onSuccess: (data) => {
      qc.setQueryData(['assignments', 'my-inspection-tasks'], data);
    },
  });

  const releaseInspection = useMutation({
    mutationFn: (id: string) =>
      api<InspectionQueueResponse>(`/assignments/inspection-tasks/${id}/release`, {
        method: 'POST',
      }),
    onSuccess: (data) => {
      qc.setQueryData(['assignments', 'my-inspection-tasks'], data);
    },
  });

  const rows = requests ?? [];
  const open = rows.filter((r) => r.status === 'OPEN' || r.status === 'CREATED');
  const mine = rows.filter(
    (r) =>
      r.claimedBy?.id === user?.id &&
      (r.status === 'CLAIMED' || r.status === 'IN_PROGRESS'),
  );

  const openRoomTasks = (daily?.tasks ?? []).filter(
    (t) => t.kind === 'ROOM' && t.roomId && !t.completedAt && (t.workType === 'DIRTY' || t.workType === 'RESTANT'),
  );

  function compareCleaningPriority(a: MyDailyTaskDto, b: MyDailyTaskDto) {
    // Checked-out departure rooms first — ready to clean now.
    const aOut = a.guestCheckedOut ? 1 : 0;
    const bOut = b.guestCheckedOut ? 1 : 0;
    if (aOut !== bOut) return bOut - aOut;
    const aDep = a.isDepartureToday ? 1 : 0;
    const bDep = b.isDepartureToday ? 1 : 0;
    if (aDep !== bDep) return bDep - aDep;
    const aExt = a.isExtensiveRestant ? 1 : 0;
    const bExt = b.isExtensiveRestant ? 1 : 0;
    if (aExt !== bExt) return bExt - aExt;
    return (a.roomNumber ?? '').localeCompare(b.roomNumber ?? '', undefined, { numeric: true });
  }

  const dirtyTasks = openRoomTasks.filter((t) => t.workType === 'DIRTY').sort(compareCleaningPriority);
  const restantTasks = openRoomTasks.filter((t) => t.workType === 'RESTANT').sort(compareCleaningPriority);
  const publicTasks = (daily?.tasks ?? []).filter(
    (t) => t.kind === 'PUBLIC_AREA' && !t.completedAt,
  );
  const inspectionTasks = inspectionQueue?.onDuty ? inspectionQueue.tasks : [];

  const floor = (task: { floor?: number | null }) => task.floor != null && t('floor', { floor: task.floor });

  const departure = (task: MyDailyTaskDto) =>
    task.isDepartureToday && (
      <>
        <TaskLabel>{t('departureToday')}</TaskLabel>
        {task.guestCheckedOut ? (
          <TaskLabel tone="green">{t('guestCheckedOut')}</TaskLabel>
        ) : (
          <TaskLabel tone="amber">{t('guestStillInRoom')}</TaskLabel>
        )}
      </>
    );

  const roomsNotice = dailyLoading ? t('loadingRooms') : dailyError ? t('loadRoomsError') : dirtyTasks.length === 0 && t('noDirtyRooms');

  return (
    <div className="tl">
      <div className="tl-column">
        <TaskSection title={t('myRooms')} count={dirtyTasks.length} hint={dirtyTasks.length > 0 ? t('tapToFinish') : undefined}>
          {roomsNotice && <TaskEmpty icon={DuoRooms}>{roomsNotice}</TaskEmpty>}
          {dirtyTasks.map((task) => (
            <TaskRow
              key={task.id}
              href={paths.room(task.roomId!)}
              icon={DuoRooms}
              tone="red"
              title={t('room', { number: task.roomNumber ?? '—' })}
              details={[floor(task), task.guestName]}
              labels={
                (task.isDepartureToday || !!task.overdueDays) && (
                  <>
                    {!!task.overdueDays && task.overdueDays > 0 && (
                      <TaskLabel tone="red">{t('overdueDays', { days: task.overdueDays })}</TaskLabel>
                    )}
                    {departure(task)}
                  </>
                )
              }
            />
          ))}
        </TaskSection>

        {restantTasks.length > 0 && (
          <TaskSection title={t('restants')} count={restantTasks.length}>
            {restantTasks.map((task) => (
              <TaskRow
                key={task.id}
                icon={DuoCleaning}
                tone={task.isExtensiveRestant ? 'amber' : undefined}
                title={t('room', { number: task.roomNumber ?? '—' })}
                details={[floor(task), t('stayoverRestant')]}
                labels={
                  (task.isExtensiveRestant || task.isDepartureToday) && (
                    <>
                      {task.isExtensiveRestant && <TaskLabel tone="amber">{t('extensiveRestant')}</TaskLabel>}
                      {departure(task)}
                    </>
                  )
                }
                actions={
                  <>
                    <button
                      type="button"
                      className="tl-button"
                      disabled={completeTask.isPending}
                      onClick={() => setNoCleaningTask({ id: task.id, roomNumber: task.roomNumber ?? '—' })}
                    >
                      {t('noCleaningRequested')}
                    </button>
                    <button
                      type="button"
                      className="tl-button is-main"
                      disabled={completeTask.isPending}
                      onClick={() => completeTask.mutate(task.id)}
                    >
                      {t('fertig')}
                    </button>
                  </>
                }
              />
            ))}
          </TaskSection>
        )}

        {publicTasks.length > 0 && (
          <TaskSection title={t('publicAreas')} count={publicTasks.length}>
            {publicTasks.map((task) => (
              <TaskRow
                key={task.id}
                icon={DuoBuildings}
                title={task.publicAreaName ?? t('publicCleaning')}
                details={[floor(task)]}
                side={
                  <button
                    type="button"
                    className="tl-button is-main"
                    disabled={completeTask.isPending}
                    onClick={() => completeTask.mutate(task.id)}
                  >
                    {t('markDone')}
                  </button>
                }
              />
            ))}
          </TaskSection>
        )}
      </div>

      <div className="tl-column">
        {inspectionQueue?.onDuty && (
          <TaskSection title={t('inspections')} count={inspectionTasks.length} hint={t('inspectionsHint')}>
            {inspectionTasks.length === 0 && <TaskEmpty icon={DuoCheck}>{t('noInspections')}</TaskEmpty>}
            {inspectionTasks.map((task) => {
              const claimed = task.status === 'CLAIMED';
              return (
                <TaskRow
                  key={task.id}
                  icon={DuoCheck}
                  title={t('room', { number: task.roomNumber ?? '—' })}
                  details={[floor(task), claimed && task.claimedByName && t('claimedBy', { name: task.claimedByName })]}
                  side={
                    !claimed && (
                      <button
                        type="button"
                        className="tl-button is-main"
                        disabled={claimInspection.isPending}
                        onClick={() => claimInspection.mutate(task.id)}
                      >
                        {t('claim')}
                      </button>
                    )
                  }
                  actions={
                    task.claimedByUserId === user?.id && (
                      <>
                        <button
                          type="button"
                          className="tl-button"
                          disabled={releaseInspection.isPending}
                          onClick={() => releaseInspection.mutate(task.id)}
                        >
                          {t('release')}
                        </button>
                        <Link href={paths.inspect(task.roomId)} className="tl-button is-main">
                          {t('inspect')}
                        </Link>
                      </>
                    )
                  }
                />
              );
            })}
          </TaskSection>
        )}

        <TaskSection title={t('openRequests')} count={open.length}>
          {(reqLoading || open.length === 0) && (
            <TaskEmpty icon={DuoService}>{t(reqLoading ? 'loadingRequests' : 'noOpenRequests')}</TaskEmpty>
          )}
          {open.map((r) => (
            <RequestTaskRow
              key={r.id}
              req={r}
              side={
                <button
                  type="button"
                  className="tl-button is-main"
                  disabled={claim.isPending}
                  onClick={() => claim.mutate(r.id)}
                >
                  {t('claim')}
                </button>
              }
            />
          ))}
        </TaskSection>

        {mine.length > 0 && (
          <TaskSection title={t('myActiveTasks')} count={mine.length} hint={t('inProgressHint')}>
            {mine.map((r) => (
              <RequestTaskRow key={r.id} req={r} href={paths.requests} />
            ))}
          </TaskSection>
        )}
      </div>

      <NoCleaningRequestedModal
        open={!!noCleaningTask}
        onClose={() => setNoCleaningTask(null)}
        taskId={noCleaningTask?.id ?? ''}
        roomNumber={noCleaningTask?.roomNumber ?? ''}
      />
    </div>
  );
}
