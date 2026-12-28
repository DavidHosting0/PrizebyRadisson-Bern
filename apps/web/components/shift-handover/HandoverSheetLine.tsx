'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import type { PrintJobDto, ShiftHandoverSheetDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';

const POLL_MS = 1500;

const isOver = (job: PrintJobDto | null | undefined) => job?.status === 'PRINTED' || job?.status === 'FAILED';

/** What became of the printed handover sheet, and the way to print it once more. */
export function HandoverSheetLine({
  sheet,
  canPrint,
  onSheet,
}: {
  /** The sheet sent last from this page; null when there is none. */
  sheet: ShiftHandoverSheetDto | null;
  canPrint: boolean;
  onSheet: (sheet: ShiftHandoverSheetDto) => void;
}) {
  const t = useTranslations('shiftHandover');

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
  if (again.isPending || (busy && !job?.message)) status = { text: t('sheetPrinting'), tone: 'plain' };
  else if (busy) status = { text: t('sheetWaiting', { reason: job!.message! }), tone: 'warn' };
  else if (job?.status === 'PRINTED') status = { text: t('sheetPrinted', { printer: job.printerName }), tone: 'good' };
  else if (sheet) {
    const reason = sheet.problem ? t(`sheetProblem.${sheet.problem}`) : (job?.message ?? t('sheetProblem.FAILED'));
    status = { text: t('sheetFailed', { reason }), tone: 'warn' };
  }
  if (!status && !canPrint) return null;

  return (
    <div className="flex min-h-[44px] flex-wrap items-center gap-x-3 gap-y-2 text-sm" role="status">
      {status && (
        <span
          className={clsx(
            status.tone === 'good' ? 'text-emerald-300' : status.tone === 'warn' ? 'text-amber-200' : 'text-sidebar-muted',
          )}
        >
          {status.text}
        </span>
      )}
      {canPrint && !busy && (
        <Button type="button" variant="ghostOnDark" className="!min-h-[40px] px-3 !py-1.5" onClick={() => again.mutate()}>
          {status ? t('sheetAgain') : t('sheetLast')}
        </Button>
      )}
    </div>
  );
}
