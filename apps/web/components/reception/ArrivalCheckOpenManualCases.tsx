'use client';

import Link from 'next/link';
import clsx from 'clsx';
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  HOTEL_TIME_ZONE,
  type ArrivalCheckManualCaseResolved,
  type ArrivalCheckOpenManualCase,
  type ArrivalCheckOpenManualCasesResponse,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { useArrivalCheckLabels } from '@/components/reception/useArrivalCheckLabels';

const QUERY_KEY = ['arrival-check', 'manual-cases'] as const;

/** Nest error bodies are JSON with a `message`; show only that. */
function errorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  try {
    const parsed = JSON.parse(raw) as { message?: unknown };
    if (typeof parsed.message === 'string' && parsed.message.trim()) return parsed.message;
  } catch {
    /* not JSON */
  }
  return raw;
}

function newestFirst(items: ArrivalCheckOpenManualCase[]): ArrivalCheckOpenManualCase[] {
  return [...items].sort((a, b) => b.checkedAt.localeCompare(a.checkedAt));
}

/** HH:MM today, otherwise DD.MM. HH:MM (hotel time zone). */
function useCheckedAtLabel() {
  const locale = useLocale();
  return (iso: string): string => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    const hotelDay = (x: Date) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: HOTEL_TIME_ZONE }).format(x);
    const time = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: HOTEL_TIME_ZONE,
    }).format(d);
    if (hotelDay(d) === hotelDay(new Date())) return time;
    const date = new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: '2-digit',
      timeZone: HOTEL_TIME_ZONE,
    }).format(d);
    return `${date} ${time}`;
  };
}

/**
 * Start page card: reservations the arrival check left for manual work, from all
 * runs (also automatic ones). A case stays until someone handles it in EMMA and
 * clicks «Erledigt»; then it is gone for everyone. Hidden when nothing is open.
 */
export function ArrivalCheckOpenManualCases() {
  const t = useTranslations('reception.arrivalCheck');
  const { itemStatusLabel, manualReasonFallback } = useArrivalCheckLabels();
  const checkedAtLabel = useCheckedAtLabel();
  const queryClient = useQueryClient();
  const [resolveError, setResolveError] = useState<string | null>(null);

  const casesQuery = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => api<ArrivalCheckOpenManualCasesResponse>('/arrival-check/manual-cases'),
    staleTime: 0,
    refetchOnMount: 'always',
    // Same rhythm as the arrivals list on this page.
    refetchInterval: 60_000,
  });

  const resolveMut = useMutation({
    mutationFn: (item: ArrivalCheckOpenManualCase) =>
      api<ArrivalCheckManualCaseResolved>(
        `/arrival-check/manual-cases/${encodeURIComponent(item.id)}/resolve`,
        { method: 'POST', body: JSON.stringify({}) },
      ),
    onMutate: async (item) => {
      setResolveError(null);
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      queryClient.setQueryData<ArrivalCheckOpenManualCasesResponse>(QUERY_KEY, (old) =>
        old ? { ...old, items: old.items.filter((i) => i.id !== item.id) } : old,
      );
    },
    onError: (err, item) => {
      queryClient.setQueryData<ArrivalCheckOpenManualCasesResponse>(QUERY_KEY, (old) =>
        old && !old.items.some((i) => i.id === item.id)
          ? { ...old, items: newestFirst([...old.items, item]) }
          : old,
      );
      setResolveError(
        t('openManualResolveError', {
          guest: item.mainGuestName ?? item.reservationId,
          message: errorText(err),
        }),
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });

  const items = casesQuery.data?.items ?? [];
  if (items.length === 0 && !resolveError) return null;

  return (
    <section className={clsx(APP_DARK_CARD, 'overflow-hidden border-orange-400/30')}>
      <div className="border-b border-orange-400/20 bg-orange-500/10 px-4 py-2.5">
        <h2 className="text-sm font-semibold text-orange-200">
          {t('openManualTitle', { count: items.length })}
        </h2>
        <p className="mt-0.5 text-xs text-orange-200/70">{t('openManualHint')}</p>
      </div>

      {resolveError && (
        <p className="mx-4 mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
          {resolveError}
        </p>
      )}

      {items.length > 0 && (
        <ul className="max-h-[min(480px,50vh)] divide-y divide-sidebar-border/50 overflow-y-auto">
          {items.map((item) => {
            const declined = item.paymentStatus === 'DECLINED';
            return (
              <li key={item.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-white">
                      {item.mainGuestName ?? '—'}
                      {item.roomId && (
                        <span className="ml-2 font-normal text-sidebar-muted">
                          {t('roomShort', { room: item.roomId })}
                        </span>
                      )}
                      {item.status === 'FAILED' && (
                        <span className="ml-2 text-xs font-normal text-sidebar-muted">
                          {itemStatusLabel(item.status)}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-sidebar-muted">
                      {item.reservationId} ·{' '}
                      {t('openManualCheckedAt', { time: checkedAtLabel(item.checkedAt) })}
                    </p>
                    <p
                      className={clsx(
                        'mt-2 text-sm',
                        declined ? 'text-rose-300' : 'text-orange-300',
                      )}
                    >
                      {item.manualReason ?? item.paymentError ?? item.error ?? manualReasonFallback}
                    </p>
                    {declined && (
                      <span className="mt-1 inline-block rounded-full bg-rose-500/20 px-2 py-0.5 text-[11px] font-medium text-rose-300">
                        {t('vccDeclined')}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Link
                      href={`/r/reservations/${item.reservationId}?from=arrivals`}
                      className="shrink-0 rounded-lg border border-sidebar-border px-3 py-1.5 text-sm font-medium text-white hover:bg-white/10"
                    >
                      {t('openReservation')}
                    </Link>
                    <button
                      type="button"
                      onClick={() => resolveMut.mutate(item)}
                      className="shrink-0 rounded-lg border border-emerald-400/40 bg-sidebar px-3 py-1.5 text-sm font-medium text-white hover:bg-white/10 disabled:opacity-50"
                    >
                      {t('openManualResolve')}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
