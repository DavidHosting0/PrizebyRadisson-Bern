'use client';

import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import type { ArrivalRemarksStatusDto } from '@housekeeping/shared';
import { api } from '@/lib/api';

/** Start page line: EMMA remarks the AI could not read yet, so a missing key does not go unnoticed. */
export function ArrivalRemarksNotice() {
  const t = useTranslations('reception.arrivalCheck');
  const { data } = useQuery({
    queryKey: ['arrival-check', 'remarks-status'],
    queryFn: () => api<ArrivalRemarksStatusDto>('/arrival-check/remarks-status'),
    refetchInterval: 60_000,
  });
  if (!data?.waiting || !data.problem) return null;
  return (
    <p className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-100/90">
      {t(data.problem === 'NO_KEY' ? 'remarksNoKey' : 'remarksAiError', { count: data.waiting })}
    </p>
  );
}
