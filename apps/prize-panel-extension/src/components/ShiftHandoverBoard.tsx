import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import {
  isShiftName,
  type ShiftHandoverHandoverResultDto,
  type ShiftHandoverSheetDto,
  type ShiftHandoverStateDto,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { interpolate, useI18n } from '@/i18n';
import { HandoverSheetLine } from './HandoverSheetLine';
import { AreaHeader, Icon, Notice, Pill, SectionLabel, Sheet, SheetTitle, btnPrimary, btnSecondary, fieldInput } from './ui/panel-ui';

function parseApiError(raw: string, fallback: string): string {
  try {
    const j = JSON.parse(raw) as { message?: string | string[] };
    if (Array.isArray(j.message)) return j.message.join(', ');
    if (typeof j.message === 'string') return j.message;
  } catch {
    /* plain text */
  }
  return raw || fallback;
}

export function ShiftHandoverBoard() {
  const { m, intl } = useI18n();
  const qc = useQueryClient();
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [confirmName, setConfirmName] = useState('');
  const [sheet, setSheet] = useState<ShiftHandoverSheetDto | null>(null);
  const [toast, setToast] = useState<{ msg: string; kind: 'success' | 'warning' } | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['shift-handover'],
    queryFn: () => api<ShiftHandoverStateDto>('/shift-handover'),
    refetchInterval: 30_000,
  });

  const toggleTask = useMutation({
    mutationFn: ({ taskId, completed }: { taskId: string; completed: boolean }) =>
      api<ShiftHandoverStateDto>(`/shift-handover/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed }),
      }),
    onMutate: async ({ taskId, completed }) => {
      await qc.cancelQueries({ queryKey: ['shift-handover'] });
      const prev = qc.getQueryData<ShiftHandoverStateDto>(['shift-handover']);
      if (prev) {
        const tasks = prev.tasks.map((task) =>
          task.id === taskId
            ? {
                ...task,
                completed,
                completedAt: completed ? new Date().toISOString() : null,
                completedBy: completed ? task.completedBy : null,
              }
            : task,
        );
        const completedCount = tasks.filter((task) => task.completed).length;
        const essentialCompletedCount = tasks.filter((task) => task.essential && task.completed).length;
        qc.setQueryData<ShiftHandoverStateDto>(['shift-handover'], {
          ...prev,
          tasks,
          completedCount,
          essentialCompletedCount,
        });
      }
      return { prev };
    },
    onError: (err: Error, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(['shift-handover'], ctx.prev);
      setToast({ msg: parseApiError(err.message, m.handover.toggleError), kind: 'warning' });
      qc.invalidateQueries({ queryKey: ['shift-handover'] });
    },
    onSuccess: (next) => {
      qc.setQueryData(['shift-handover'], next);
    },
  });

  const handover = useMutation({
    mutationFn: (confirmShiftName: string) =>
      api<ShiftHandoverHandoverResultDto>('/shift-handover/handover', {
        method: 'POST',
        body: JSON.stringify({ confirmShiftName }),
      }),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ['shift-handover'] });
      setSheet(result.sheet);
      setHandoverOpen(false);
      setConfirmName('');
      setToast({ msg: m.handover.success, kind: 'success' });
    },
    onError: (err: Error) => {
      setToast({ msg: parseApiError(err.message, m.handover.toggleError), kind: 'warning' });
      qc.invalidateQueries({ queryKey: ['shift-handover'] });
    },
  });

  const incompleteOptionalCount = useMemo(
    () => (data ? data.tasks.filter((task) => !task.essential && !task.completed).length : 0),
    [data],
  );

  const incompleteEssentialCount = useMemo(
    () => (data ? data.essentialTotalCount - data.essentialCompletedCount : 0),
    [data],
  );

  const essentialComplete = incompleteEssentialCount === 0;

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const confirmMatches = !!data && isShiftName(confirmName, data.nextShift);

  const dayLabel = useMemo(() => {
    if (!data) return '';
    const [y, month, d] = data.activeDate.split('-').map(Number);
    return new Date(y, month - 1, d).toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' });
  }, [data, intl]);

  if (isLoading || isError || !data) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-sidebar">
        <AreaHeader title={m.nav.todoTitle} />
        {isLoading ? (
          <p className="p-3 text-xs text-sidebar-muted">{m.handover.loading}</p>
        ) : (
          <div className="space-y-2 p-3">
            <p className="text-xs text-[#F0B4B4]">{m.handover.loadError}</p>
            <button type="button" className={btnSecondary} onClick={() => refetch()}>
              {m.handover.retry}
            </button>
          </div>
        )}
      </div>
    );
  }

  const open = data.tasks.filter((t) => !t.completed);
  const done = data.tasks.filter((t) => t.completed);
  const pct = data.totalCount ? Math.round((data.completedCount / data.totalCount) * 100) : 0;

  const row = (task: (typeof data.tasks)[number]) => {
    const busy = toggleTask.isPending && toggleTask.variables?.taskId === task.id;
    return (
      <li key={task.id}>
        <button
          type="button"
          role="checkbox"
          aria-checked={task.completed}
          disabled={busy}
          onClick={() => toggleTask.mutate({ taskId: task.id, completed: !task.completed })}
          className="flex w-full items-start gap-2.5 rounded-[10px] px-2 py-2 text-left transition hover:bg-white/[0.04] disabled:opacity-60"
        >
          <span
            className={clsx(
              'mt-px inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px]',
              task.completed ? 'border-[#3F5A4C] bg-[#2C4A3B] text-[#A9DDBF]' : 'border-[#4A5A70]',
            )}
          >
            {task.completed && <Icon name="check" size={11} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className={clsx('block text-[12.5px] leading-snug', task.completed ? 'text-sidebar-muted' : 'text-[#E8EDF4]')}>
              {task.label}
            </span>
            {task.completed && (task.completedBy || task.completedAt) && (
              <span className="mt-0.5 block text-[10.5px] text-[#6B7C93]">
                {[task.completedBy?.name.split(' ')[0], task.completedAt && new Date(task.completedAt).toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' })]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </span>
          {task.essential && !task.completed && <Pill tone="blue">{m.handover.essentialBadge}</Pill>}
        </button>
      </li>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <AreaHeader title={m.nav.todoTitle} sub={`${data.activeShiftLabel} · ${dayLabel}`} />

      <div className="panel-scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5 pb-3">
        <div className="mx-1.5 mt-3 rounded-[12px] border border-[#2D3A4F] bg-[#1F2938] px-3 py-2.5">
          <div className="flex items-baseline justify-between gap-2 text-[12px]">
            <span className="font-medium text-[#E8EDF4]">
              {interpolate(m.panel.todoProgress, { done: data.completedCount, total: data.totalCount })}
            </span>
            <span className="tabular-nums text-sidebar-muted">
              {interpolate(m.panel.todoEssential, { done: data.essentialCompletedCount, total: data.essentialTotalCount })}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full bg-success transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
          {data.nextHandoverAdvancesDay && (
            <p className="mt-1.5 text-[10.5px] text-sidebar-muted">
              {interpolate(m.handover.nextDayHint, { nextShift: data.nextShiftLabel })}
            </p>
          )}
        </div>

        {data.tasks.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-sidebar-muted">{m.handover.noTasks}</p>
        ) : (
          <>
            <ul className="mt-2">{open.map(row)}</ul>
            {done.length > 0 && (
              <>
                <SectionLabel className="px-2">{m.panel.done}</SectionLabel>
                <ul>{done.map(row)}</ul>
              </>
            )}
          </>
        )}
      </div>

      <div className="shrink-0 border-t border-[#243044] p-2.5">
        <HandoverSheetLine sheet={sheet} canPrint={data.canPrintSheet} onSheet={setSheet} />
        <button
          type="button"
          className={clsx(btnPrimary, 'w-full')}
          disabled={!essentialComplete}
          onClick={() => {
            setConfirmName('');
            setHandoverOpen(true);
          }}
        >
          <span className="truncate">
            {interpolate(m.handover.handoffButton, { nextShift: data.nextShiftLabel })}
            {!essentialComplete && ` · ${interpolate(m.panel.handoffRemaining, { count: incompleteEssentialCount })}`}
          </span>
        </button>
      </div>

      {toast && <Notice kind={toast.kind}>{toast.msg}</Notice>}

      {handoverOpen && (
        <Sheet onClose={() => setHandoverOpen(false)} busy={handover.isPending} label={m.handover.dialogTitle}>
          <SheetTitle
            title={m.handover.dialogTitle}
            sub={interpolate(m.handover.dialogDescription, { from: data.activeShiftLabel, to: data.nextShiftLabel })}
            onClose={() => setHandoverOpen(false)}
            closeLabel={m.panel.close}
          />
          {incompleteEssentialCount > 0 && (
            <p className="mb-2 rounded-[10px] border border-rose-400/20 bg-rose-500/10 px-2.5 py-2 text-[11.5px] text-rose-100">
              {interpolate(m.handover.incompleteEssential, { count: incompleteEssentialCount })}
            </p>
          )}
          {incompleteOptionalCount > 0 && essentialComplete && (
            <p className="mb-2 rounded-[10px] border border-[#5A4A2C] bg-[#33291B] px-2.5 py-2 text-[11.5px] text-[#F2D49B]">
              {interpolate(m.handover.incompleteOptional, { count: incompleteOptionalCount })}
            </p>
          )}
          <label htmlFor="pb-handover-confirm" className="mb-1 block text-[11px] font-medium text-sidebar-muted">
            {interpolate(m.handover.confirmLabel, { shift: data.nextShiftLabel })}
          </label>
          <input
            id="pb-handover-confirm"
            className={fieldInput}
            value={confirmName}
            autoComplete="off"
            placeholder={data.nextShiftLabel}
            onChange={(e) => setConfirmName(e.target.value)}
          />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className={btnSecondary} disabled={handover.isPending} onClick={() => setHandoverOpen(false)}>
              {m.common.cancel}
            </button>
            <button
              type="button"
              className={btnPrimary}
              disabled={!confirmMatches || !essentialComplete || handover.isPending}
              onClick={() => handover.mutate(confirmName.trim())}
            >
              {handover.isPending ? m.handover.pending : m.handover.confirm}
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
