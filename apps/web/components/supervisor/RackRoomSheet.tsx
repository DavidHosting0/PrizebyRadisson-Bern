'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { hasPermission } from '@/lib/permission-routes';
import { ROOMS_LIST_QUERY_KEY, type RoomListRow } from '@/lib/rooms-query';
import { useRoomStatusLabel } from '@/lib/room-status-label';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import { StatusBadge } from '@/components/StatusBadge';
import { useToast } from '@/components/toast/ToastProvider';
import { RackOccupancyTag, rackOccupancyKind, type RackRoom } from '@/components/supervisor/RackOccupancyTag';

export type RackReportKind = 'damage' | 'lost';

/** The rack shows no "in progress": a room whose cleaning has started is still dirty. */
export function rackStatus(derivedStatus: string): string {
  return derivedStatus === 'IN_PROGRESS' ? 'DIRTY' : derivedStatus;
}

type SettableStatus = 'DIRTY' | 'CLEAN' | 'INSPECTED';

const STATUS_OPTIONS: Array<{
  value: SettableStatus;
  labelKey: 'statusDirty' | 'statusClean' | 'statusInspected';
  activeClass: string;
}> = [
  { value: 'DIRTY', labelKey: 'statusDirty', activeClass: 'border-red-400/50 bg-red-500/25 text-red-100' },
  { value: 'CLEAN', labelKey: 'statusClean', activeClass: 'border-orange-400/50 bg-orange-500/25 text-orange-100' },
  { value: 'INSPECTED', labelKey: 'statusInspected', activeClass: 'border-emerald-400/50 bg-emerald-500/25 text-emerald-100' },
];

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

/** Bottom sheet on the supervisor mobile rack: set status, report damage, report lost & found. */
export function RackRoomSheet({
  room,
  floor,
  onClose,
  onReport,
}: {
  room: RackRoom | null;
  floor: number | null;
  onClose: () => void;
  onReport: (kind: RackReportKind, room: RackRoom) => void;
}) {
  const { user } = useAuth();
  const tHk = useTranslations('housekeeper');
  const tReception = useTranslations('reception');
  const tRack = useTranslations('supervisor.rack');
  const tCommon = useTranslations('common');
  const tOcc = useTranslations('occupancy');
  const statusLabel = useRoomStatusLabel();
  const toast = useToast();
  const qc = useQueryClient();
  const panelRef = useRef<HTMLDivElement>(null);

  const canSetStatus = hasPermission(user, 'ROOM_STATUS_WRITE');
  const canReportDamage = hasPermission(user, 'DAMAGE_REPORT_CREATE');
  const canReportLost = hasPermission(user, 'LOST_FOUND_CREATE');

  const setStatus = useMutation({
    mutationFn: ({ roomId, status }: { roomId: string; status: SettableStatus }) =>
      api<RoomListRow>(`/rooms/${roomId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      }),
    onSuccess: (next) => {
      qc.setQueryData<RackRoom[]>(ROOMS_LIST_QUERY_KEY, (prev) =>
        prev?.map((r) => (r.id === next.id ? { ...r, derivedStatus: next.derivedStatus } : r)),
      );
      void qc.invalidateQueries({ queryKey: ['rooms'] });
      void qc.invalidateQueries({ queryKey: ['room', next.id] });
      void qc.invalidateQueries({ queryKey: ['assignments'] });
      toast.push(
        tReception('roomDetail.toastStatusChanged', {
          roomNumber: next.roomNumber,
          status: statusLabel(next.derivedStatus),
        }),
        'success',
      );
      onClose();
    },
    onError: (e: Error) => toast.push(parseApiError(e.message, tReception('roomDetail.requestFailed')), 'warning'),
  });

  useOverlayKeyboard({ open: !!room, onClose, containerRef: panelRef });

  if (!room) return null;

  const status = rackStatus(room.derivedStatus);
  const outOfOrder = status === 'OUT_OF_ORDER';
  const occupancyKind = rackOccupancyKind(room.occupancy);
  const occupancyText =
    occupancyKind === 'departure'
      ? tOcc('guestStillInRoom')
      : occupancyKind === 'departed'
        ? tOcc('checkedOut')
        : occupancyKind === 'restant' && room.occupancy
          ? tRack('nightsInHouse', { count: room.occupancy.nightsInHouse })
          : null;
  const hasAnyAction = canSetStatus || canReportDamage || canReportLost;
  const actionRow =
    'flex min-h-[52px] w-full items-center gap-3 rounded-card border border-sidebar-border/70 bg-white/[0.04] px-4 text-left text-[15px] font-medium text-white transition-colors hover:bg-white/[0.08] tap-scale';

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-[1px]"
        aria-label={tCommon('close')}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rack-room-sheet-title"
        className="fixed inset-x-0 bottom-0 z-[60] mx-auto max-h-[85dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-2xl border-t border-sidebar-border bg-sidebar px-4 pb-[calc(1.25rem+var(--safe-bottom))] pt-2 text-slate-100 shadow-[0_-12px_32px_rgba(0,0,0,0.45)]"
      >
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-sidebar-border" aria-hidden />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="rack-room-sheet-title" className="truncate text-xl font-semibold tracking-tight text-white">
              {tHk('room', { number: room.roomNumber })}
              {floor != null && (
                <span className="ml-2 text-sm font-normal text-sidebar-muted">
                  {tReception('roomDetail.floorSuffix', { floor })}
                </span>
              )}
            </h2>
            <div className="mt-1.5">
              <StatusBadge status={status} variant="dark" />
            </div>
            {occupancyKind && (
              <p className="mt-2 flex items-center gap-1.5 text-[13px] text-slate-300">
                <RackOccupancyTag kind={occupancyKind} />
                {occupancyText}
              </p>
            )}
          </div>
          <button
            type="button"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-sidebar-muted transition-colors hover:bg-white/10 hover:text-white"
            onClick={onClose}
            aria-label={tCommon('close')}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {canSetStatus && (
          <section className="mt-4 rounded-card border border-sidebar-border/70 bg-white/[0.03] p-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-sidebar-muted">
              {tReception('roomDetail.statusHeading')}
            </h3>
            <p className="mt-1 text-xs text-sidebar-muted">
              {outOfOrder ? tRack('oooLocked') : tReception('roomDetail.statusHint')}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {STATUS_OPTIONS.map((opt) => {
                const active = status === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={setStatus.isPending || active || outOfOrder}
                    aria-pressed={active}
                    onClick={() => setStatus.mutate({ roomId: room.id, status: opt.value })}
                    className={clsx(
                      'min-h-[48px] rounded-btn border px-1 text-center text-sm font-semibold transition-colors',
                      active
                        ? opt.activeClass
                        : outOfOrder
                          ? 'cursor-not-allowed border-white/5 bg-white/[0.02] text-slate-500'
                          : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10',
                      setStatus.isPending && !active && 'opacity-60',
                    )}
                  >
                    {tReception(`roomDetail.${opt.labelKey}`)}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {(canReportDamage || canReportLost) && (
          <div className="mt-3 flex flex-col gap-2">
            {canReportDamage && (
              <button type="button" className={actionRow} onClick={() => onReport('damage', room)}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0 text-red-300" aria-hidden>
                  <path
                    d="M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="flex-1">{tHk('reportDamage')}</span>
                <Chevron />
              </button>
            )}
            {canReportLost && (
              <button type="button" className={actionRow} onClick={() => onReport('lost', room)}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0 text-sky-300" aria-hidden>
                  <path
                    d="M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="flex-1">{tHk('reportLostFound')}</span>
                <Chevron />
              </button>
            )}
          </div>
        )}

        {!hasAnyAction && <p className="mt-4 text-sm text-sidebar-muted">{tRack('noActions')}</p>}
      </div>
    </>
  );
}

function Chevron() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="shrink-0 text-sidebar-muted" aria-hidden>
      <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
