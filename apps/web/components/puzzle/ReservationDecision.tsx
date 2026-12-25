'use client';

/**
 * "This is the right one": a person confirms the reservation of a ticket. The
 * server then prepares what follows from it (the reply, and the invoices once
 * EMMA is connected). Nothing is sent and nothing changes in Puzzel or EMMA.
 */

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { apiErrorText, type PuzzelTicketDetail } from '@/lib/puzzel';

type Choice = { requestIndex: number; reservationId: string };
type Change = { confirm: Choice[] } | { reject: Choice } | { undo: string };

/** Scroll target for "choose" and "enter the number" in the prepared reply. */
export const RESERVATION_CARD_ID = 'puzzel-reservation';

/** Outlined: the filled button of the page is the next step in the prepared reply. */
export const DECIDE_BTN =
  'inline-flex items-center justify-center rounded-btn border border-sidebar-border px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50';
export const DECIDE_LINK = 'text-xs text-[#85B7EB] hover:underline disabled:opacity-50 disabled:no-underline';

/** The click also fetches the invoices: EMMA is connected and the prepared reply needs one. */
export function confirmingFetches(ticket: PuzzelTicketDetail): boolean {
  return !!ticket.reservationSearch?.fetchesInvoices && !!ticket.draft && ticket.draft.invoiceStep !== 'NOT_NEEDED';
}

/** Sends a decision and puts the server's answer (the whole ticket) on the page. */
export function useReservationDecision(ticketId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['puzzle', 'decide', ticketId],
    mutationFn: (change: Change) => {
      const base = `/puzzle/tickets/${encodeURIComponent(ticketId)}/reservation`;
      if ('confirm' in change) return api<PuzzelTicketDetail>(`${base}/confirm`, { method: 'POST', body: JSON.stringify({ reservations: change.confirm }) });
      if ('reject' in change) return api<PuzzelTicketDetail>(`${base}/reject`, { method: 'POST', body: JSON.stringify(change.reject) });
      return api<PuzzelTicketDetail>(`${base}/${encodeURIComponent(change.undo)}`, { method: 'DELETE' });
    },
    onSuccess: (next) => {
      queryClient.setQueryData<PuzzelTicketDetail>(['puzzle', 'ticket', ticketId], (prev) => (prev ? { ...prev, ...next } : next));
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
    },
  });
}

export function DecisionError({ error }: { error: unknown }) {
  const t = useTranslations('puzzle');
  return error ? <p className="mt-1.5 text-xs text-[#E08A8A]">{apiErrorText(error, t('actionFailed'))}</p> : null;
}

/** For a reservation the search did not find: its number, typed in by a person. */
export function NumberEntry({ disabled, onTake }: { disabled: boolean; onTake: (reservationId: string) => void }) {
  const t = useTranslations('puzzle');
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const valid = /^\d{6,10}$/.test(value.replace(/[\s.\-/]/g, ''));
  if (!open) {
    return (
      <button type="button" className={DECIDE_LINK} disabled={disabled} onClick={() => setOpen(true)}>
        {t('decide.enterNumber')}
      </button>
    );
  }
  return (
    <form
      className="flex w-full flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !disabled) onTake(value);
      }}
    >
      <input
        autoFocus
        inputMode="numeric"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t('decide.number')}
        aria-label={t('decide.number')}
        className={clsx(
          'min-w-0 flex-1 basis-40 rounded-btn border border-sidebar-border bg-[#0F1620] px-2.5 py-1.5 text-sm text-slate-100',
          'placeholder:text-sidebar-muted focus:border-[#85B7EB] focus:outline-none',
        )}
      />
      <button type="submit" className={DECIDE_BTN} disabled={disabled || !valid}>
        {t('decide.take')}
      </button>
      <button type="button" className={DECIDE_LINK} onClick={() => setOpen(false)}>
        {t('decide.cancel')}
      </button>
    </form>
  );
}
