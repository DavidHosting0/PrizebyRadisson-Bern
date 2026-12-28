import { useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import type { PrintJobDto, ShiftHandoverSheetDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { interpolate, useI18n } from '@/i18n';
import { Icon, btnOutlineSmall } from './ui/panel-ui';

const POLL_MS = 1500;

const isOver = (job: PrintJobDto | null | undefined) => job?.status === 'PRINTED' || job?.status === 'FAILED';

/** What became of the printed handover sheet, and the way to print it once more. */
export function HandoverSheetLine({
  sheet,
  canPrint,
  onSheet,
}: {
  /** The sheet sent last from this panel; null when there is none. */
  sheet: ShiftHandoverSheetDto | null;
  canPrint: boolean;
  onSheet: (sheet: ShiftHandoverSheetDto) => void;
}) {
  const { m } = useI18n();
  const t = m.handover;

  const jobQ = useQuery({
    queryKey: ['shift-handover', 'sheet', sheet?.job?.id],
    queryFn: () => api<PrintJobDto>(`/shift-handover/sheet/${sheet!.job!.id}`),
    enabled: !!sheet?.job,
    refetchInterval: (query) => (isOver(query.state.data) ? false : POLL_MS),
  });
  const again = useMutation({
    mutationFn: () => api<ShiftHandoverSheetDto>('/shift-handover/sheet', { method: 'POST' }),
    onSuccess: onSheet,
    onError: () => onSheet({ job: null, problem: 'FAILED' }),
  });

  const job = sheet?.job && (jobQ.data ?? sheet.job);
  const busy = again.isPending || (!!job && !isOver(job));

  let status: { text: string; tone: 'plain' | 'good' | 'warn' } | null = null;
  if (again.isPending || (busy && !job?.message)) status = { text: t.sheetPrinting, tone: 'plain' };
  else if (busy) status = { text: interpolate(t.sheetWaiting, { reason: job!.message! }), tone: 'warn' };
  else if (job?.status === 'PRINTED') status = { text: interpolate(t.sheetPrinted, { printer: job.printerName }), tone: 'good' };
  else if (sheet) {
    const reason = sheet.problem ? t.sheetProblem[sheet.problem] : (job?.message ?? t.sheetProblem.FAILED);
    status = { text: interpolate(t.sheetFailed, { reason }), tone: 'warn' };
  }
  if (!status && !canPrint) return null;

  return (
    <div className="mb-2 flex min-h-7 items-center gap-2" role="status">
      {status && (
        <span
          className={clsx(
            'flex min-w-0 flex-1 items-start gap-1.5 text-[11.5px] leading-snug',
            status.tone === 'good' ? 'text-[#A9DDBF]' : status.tone === 'warn' ? 'text-[#F2D49B]' : 'text-sidebar-muted',
          )}
        >
          <Icon name={status.tone === 'good' ? 'check' : status.tone === 'warn' ? 'alert' : 'printer'} size={13} className="mt-px shrink-0" />
          <span className="min-w-0 break-words">{status.text}</span>
        </span>
      )}
      {canPrint && !busy && (
        <button
          type="button"
          className={clsx(btnOutlineSmall, !status && 'w-full justify-center border-transparent text-sidebar-muted')}
          onClick={() => again.mutate()}
        >
          {!status && <Icon name="printer" size={13} />}
          {status ? t.sheetAgain : t.sheetLast}
        </button>
      )}
    </div>
  );
}
