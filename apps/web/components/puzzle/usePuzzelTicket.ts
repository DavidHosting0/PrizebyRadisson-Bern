'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useReservationDecision } from '@/components/puzzle/ReservationDecision';
import { PUZZEL_LIST_URL_KEY, isActionBusy, type PuzzelDraft, type PuzzelOutbox, type PuzzelOverview, type PuzzelTicketDetail } from '@/lib/puzzel';
import { ACTIVE_STATUSES, PUZZEL_LIST_IDS_KEY, PUZZEL_SEND_ROW_KEY, invoiceRunning, nextAutoStep, nextTicketId, rowPosition, type RowPosition } from '@/lib/puzzel-review';

export const ticketKey = (ticketId: string) => ['puzzle', 'ticket', ticketId];
const path = (ticketId: string, rest = '') => `/puzzle/tickets/${encodeURIComponent(ticketId)}${rest}`;

/** 403 of the API, told apart from "not found". */
export const isForbidden = (e: unknown) => /"statusCode":\s*403/.test(String(e));

/**
 * One ticket for the reading page and the check page: loads it, loads its
 * emails and has it assessed when that is due, and follows actions in Puzzel.
 * ahead: nobody looks at it yet, so nothing is started for a ticket that is done.
 */
export function usePuzzelTicket(ticketId: string, { ahead = false }: { ahead?: boolean } = {}) {
  const queryClient = useQueryClient();
  const ticketQuery = useQuery({
    queryKey: ticketKey(ticketId),
    queryFn: () => api<PuzzelTicketDetail>(path(ticketId)),
    enabled: Boolean(ticketId),
    // Often while an action runs in Puzzel or an invoice is being made.
    refetchInterval: ({ state: { data } }) => (data?.actions?.some(isActionBusy) || invoiceRunning(data?.draft) || data?.analysisRunning ? 2_000 : 60_000),
  });
  const overviewQuery = useQuery({
    queryKey: ['puzzle', 'overview'],
    queryFn: () => api<PuzzelOverview>('/puzzle/overview'),
  });
  const ticket = ticketQuery.data;
  const aiConfigured = overviewQuery.data?.aiConfigured ?? false;
  const mayStart = !ahead || (!!ticket && ACTIVE_STATUSES.includes(ticket.status));

  const refreshMut = useMutation({
    mutationFn: () => api<PuzzelTicketDetail>(path(ticketId, '/refresh'), { method: 'POST' }),
    onSuccess: (next) => {
      // Keep fields the answer may lack (e.g. permissions from an older API).
      queryClient.setQueryData<PuzzelTicketDetail>(ticketKey(ticketId), (prev) => (prev ? { ...prev, ...next } : next));
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
    },
  });

  // When an action finishes, the list shows the new status too. The ticket is read once more: the server stores its status just after the action.
  const actionBusy = ticket?.actions.some(isActionBusy) ?? false;
  const wasBusy = useRef(false);
  useEffect(() => {
    const ended = wasBusy.current && !actionBusy;
    wasBusy.current = actionBusy;
    if (!ended) return;
    void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
    void queryClient.invalidateQueries({ queryKey: ticketKey(ticketId) });
  }, [actionBusy, queryClient, ticketId]);

  // A reply stopped by a new mail of the guest: the server loads that mail right after.
  const failed = ticket?.actions[0]?.status === 'FAILED' ? ticket.actions[0] : null;
  const failedId = failed && Date.now() - Date.parse(failed.finishedAt ?? '') < 60_000 ? failed.id : null;
  useEffect(() => {
    if (!failedId) return;
    const ids = [3_000, 8_000].map((ms) => setTimeout(() => void queryClient.invalidateQueries({ queryKey: ticketKey(ticketId) }), ms));
    return () => ids.forEach(clearTimeout);
  }, [failedId, ticketId, queryClient]);

  // Emails of closed tickets are not synced; load them once when the ticket is opened.
  const autoLoaded = useRef(false);
  const loadDue = Boolean(mayStart && ticket && !ticket.messagesLoadedAt && !autoLoaded.current);
  useEffect(() => {
    if (!loadDue) return;
    autoLoaded.current = true;
    refreshMut.mutate();
  }, [loadDue, refreshMut]);

  // Older tickets are not analysed by the sync: do it when someone opens one,
  // once per set of emails, and only if there is no fitting analysis yet.
  const analyzeMut = useMutation({
    mutationFn: () => api(path(ticketId, '/analysis?ifDue=1'), { method: 'POST' }),
    onSettled: async () => {
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
      // Awaited: the page must not take the old ticket for the finished one.
      await queryClient.invalidateQueries({ queryKey: ticketKey(ticketId) });
    },
  });
  const analyzedFor = useRef<string | null>(null);
  const mails = ticket?.messagesLoadedAt ?? '';
  const running = ticket?.analysisRunning ?? false;
  const analyzeDue = Boolean(mayStart && ticket?.analysisDue && !running && aiConfigured && !refreshMut.isPending && !analyzeMut.isPending && analyzedFor.current !== mails);
  useEffect(() => {
    if (!analyzeDue || analyzedFor.current === mails) return;
    analyzedFor.current = mails;
    analyzeMut.mutate();
  }, [analyzeDue, mails, analyzeMut]);

  return {
    ticket,
    error: ticketQuery.error,
    aiConfigured,
    loadingEmails: refreshMut.isPending || loadDue,
    reloadEmails: () => refreshMut.mutate(),
    loadError: refreshMut.error,
    // Until the overview says whether the AI is set up, the ticket counts as not read yet.
    analyzing: analyzeMut.isPending || analyzeDue || running || Boolean(ticket?.analysisDue && overviewQuery.isPending),
    analyzeError: analyzeMut.error,
    actionBusy,
  };
}

/**
 * The check page prepares everything by itself, one step after the other:
 * search the reservation, take it when the search is sure, fetch the invoices.
 * (The server adjusts the invoice and writes the reply on the way.)
 */
export function useAutoPrepare(ticket: PuzzelTicketDetail, { off, waiting, keepFiles }: { off: boolean; waiting: boolean; keepFiles: boolean }) {
  const queryClient = useQueryClient();
  const ticketId = ticket.id;
  const [tried, setTried] = useState<readonly string[]>([]);
  const started = useRef(new Set<string>());

  const searchMut = useMutation({
    mutationKey: ['puzzle', 'search', ticketId],
    mutationFn: () => api<PuzzelTicketDetail>(path(ticketId, '/reservation-search'), { method: 'POST' }),
    onSuccess: (next) => queryClient.setQueryData<PuzzelTicketDetail>(ticketKey(ticketId), (prev) => (prev ? { ...prev, ...next } : next)),
  });
  const decideMut = useReservationDecision(ticketId);
  const invoiceMut = useMutation({
    mutationKey: ['puzzle', 'invoice', ticketId],
    mutationFn: () => api<PuzzelDraft | null>(path(ticketId, '/draft/invoice'), { method: 'POST' }),
    onSuccess: async (draft) => {
      if (draft) queryClient.setQueryData<PuzzelTicketDetail>(ticketKey(ticketId), (prev) => (prev ? { ...prev, draft } : prev));
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
      await queryClient.invalidateQueries({ queryKey: ticketKey(ticketId) });
    },
    onError: () => queryClient.invalidateQueries({ queryKey: ticketKey(ticketId) }),
  });
  // Also those another page or card of this ticket started and that still run.
  const searching = useIsMutating({ mutationKey: ['puzzle', 'search', ticketId] }) > 0;
  const deciding = useIsMutating({ mutationKey: ['puzzle', 'decide', ticketId] }) > 0;
  const invoicing = useIsMutating({ mutationKey: ['puzzle', 'invoice', ticketId] }) > 0;
  const working = searching || deciding || invoicing;

  const step = useMemo(() => (off ? null : nextAutoStep(ticket)), [off, ticket]);
  // A person who took a file away does not want it fetched again.
  const due = step && !tried.includes(step.key) && !(step.kind === 'invoice' && keepFiles) ? step : null;
  useEffect(() => {
    if (!due || waiting || working || started.current.has(due.key)) return;
    started.current.add(due.key);
    setTried((keys) => [...keys, due.key]);
    if (due.kind === 'search') searchMut.mutate();
    else if (due.kind === 'confirm') decideMut.mutate({ confirm: due.reservations });
    else invoiceMut.mutate();
    // "started" keeps each step to one run, whatever else changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [due, waiting, working]);

  return {
    /** Something runs or is about to: the reply on screen is not the finished one yet. */
    preparing: Boolean(due) || working,
    searching: searching || due?.kind === 'search',
    fetching: invoicing || due?.kind === 'invoice',
    deciding: deciding || due?.kind === 'confirm',
    /** A reservation is being taken; the invoices follow in the same step. */
    confirming: due?.kind === 'confirm' || (deciding && !!decideMut.variables && 'confirm' in decideMut.variables),
    decideMut,
    search: () => searchMut.mutate(),
    fetchInvoice: () => invoiceMut.mutate(),
    errors: { search: searchMut.error, decide: decideMut.error, invoice: invoiceMut.error },
  };
}

/** The replies on their way and those that did not go out; asked for often while one is being sent. */
export function useOutbox(enabled = true) {
  const queryClient = useQueryClient();
  const outbox = useQuery({
    queryKey: ['puzzle', 'outbox'],
    queryFn: () => api<PuzzelOutbox>('/puzzle/outbox'),
    enabled,
    refetchInterval: ({ state: { data } }) => (data?.sending ? 3_000 : 60_000),
  }).data;
  // One has gone out or failed: the list must not go on saying that it is being sent.
  const state = outbox && `${outbox.sending} ${outbox.sentToday} ${outbox.problems.length}`;
  const seen = useRef(state);
  useEffect(() => {
    if (seen.current && state !== seen.current) void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
    seen.current = state;
  }, [state, queryClient]);
  return outbox;
}

/** The replies that are sent one after the other; null on the check page of a single ticket. */
export function useSendRow(ticketId: string, active: boolean): RowPosition | null {
  // Read at once, not after the first render: the page may lead on from there. It shows only once the ticket is loaded.
  return useMemo(() => (active ? rowPosition(sessionStorage.getItem(PUZZEL_SEND_ROW_KEY), ticketId) : null), [ticketId, active]);
}

/** Where "back" and "next ticket" lead: the list as it was left. */
export function useListPosition(ticketId: string) {
  const [position, setPosition] = useState<{ listHref: string; nextId: string | null }>({ listHref: '/r/puzzle', nextId: null });
  const read = useCallback(() => {
    const saved = sessionStorage.getItem(PUZZEL_LIST_URL_KEY);
    setPosition({ listHref: saved?.startsWith('/r/puzzle') ? saved : '/r/puzzle', nextId: nextTicketId(sessionStorage.getItem(PUZZEL_LIST_IDS_KEY), ticketId) });
  }, [ticketId]);
  useEffect(read, [read]);
  return position;
}
