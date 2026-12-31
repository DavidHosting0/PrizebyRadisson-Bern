'use client';

/**
 * Forwarding a ticket's mail to the hotel's general mailbox, for mails that
 * are not about an invoice (a cancellation, a complaint, a question). One click
 * forwards it in Puzzel and resolves the ticket. Where it goes, the API says.
 */

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { Banner, LINK_BTN } from '@/components/puzzle/ui';
import { ticketKey } from '@/components/puzzle/usePuzzelTicket';
import { apiErrorText, newDedupeKey, type PuzzelAction, type PuzzelTicketDetail } from '@/lib/puzzel';
import { LOOK_FIRST_MS, forwardState, type ForwardState } from '@/lib/puzzel-review';

export type Forwarding = {
  state: ForwardState;
  /** The button may be pressed now. */
  ready: boolean;
  send: () => void;
  /** Why the last try failed or is unclear. */
  problem: string | null;
};

export function useForwarding(ticket: PuzzelTicketDetail | undefined, { waiting, busy }: { waiting: boolean; busy: boolean }): Forwarding {
  const t = useTranslations('puzzle');
  const queryClient = useQueryClient();
  const [sent, setSent] = useState<PuzzelAction | null>(null);
  // One key per forward: sent again after a lost connection, Puzzel still gets it only once.
  const dedupeKey = useRef<string | null>(null);
  const mut = useMutation({
    mutationFn: (of: PuzzelTicketDetail) => {
      dedupeKey.current ??= newDedupeKey();
      return api<PuzzelAction>(`/puzzle/tickets/${encodeURIComponent(of.id)}/forward`, {
        method: 'POST',
        body: JSON.stringify({
          dedupeKey: dedupeKey.current,
          seenStatus: of.status,
          seenEmailId: of.messages.reduce((max, m) => Math.max(max, m.puzzelEmailId), 0),
        }),
      });
    },
    onSuccess: (action, of) => {
      dedupeKey.current = null;
      setSent(action);
      void queryClient.invalidateQueries({ queryKey: ticketKey(of.id) });
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
    },
  });

  const action = sent && (ticket?.actions.find((a) => a.id === sent.id) ?? sent);
  const state = ticket ? forwardState(ticket, action, { waiting, busy: busy || mut.isPending }) : 'none';

  // The button stands where the last ticket's stood: a double click or a second Enter must not forward unseen.
  const [looked, setLooked] = useState(false);
  useEffect(() => {
    setLooked(false);
    if (state !== 'offer') return;
    const id = setTimeout(() => setLooked(true), LOOK_FIRST_MS);
    return () => clearTimeout(id);
  }, [state]);

  return {
    state: mut.isPending ? 'sending' : state,
    ready: state === 'offer' && looked && !mut.isPending,
    send: () => {
      if (ticket && !mut.isPending) mut.mutate(ticket);
    },
    problem: mut.isError
      ? apiErrorText(mut.error, t('actionFailed'))
      : action?.status === 'FAILED' || action?.status === 'UNKNOWN'
        ? action.error || t('actionFailed')
        : null,
  };
}

/** Above the emails: what the button top right does with this ticket, and how it went. */
export function ForwardBanner({ ticket, forwarding, answerHref }: { ticket: PuzzelTicketDetail; forwarding: Forwarding; answerHref: string | null }) {
  const t = useTranslations('puzzle.forward');
  const tp = useTranslations('puzzle');
  const { state, problem } = forwarding;
  const topics = (ticket.analysis?.details?.topics ?? []).map((topic) => tp(`topic.${topic}`)).join(', ');
  const to = ticket.forward?.to ?? '';
  return (
    <>
      {problem && (
        <Banner tone={state === 'unclear' ? 'warn' : 'fail'}>
          <span className="font-medium">{t(state === 'unclear' ? 'unclear' : 'failed')}</span> {problem}
        </Banner>
      )}
      {state === 'sent' ? (
        <Banner>{t('sent')}</Banner>
      ) : state !== 'none' && state !== 'unclear' && ticket.forward?.suggested ? (
        <Banner tone="warn">
          <p className="font-medium">
            {t('title')}
            {topics && ` ${t('topics', { topics })}`}
          </p>
          <p className="mt-0.5 text-slate-300">
            {t('text', { to, status: tp('status.RESOLVED') })}
            {state === 'off' && ` ${tp(ticket.permissions.enabled ? 'actions.notAllowed' : 'sendingOff')}`}
          </p>
          {answerHref && state !== 'sending' && (
            <Link href={answerHref} className={`${LINK_BTN} mt-1.5 inline-block`}>
              {t('answerInstead')}
            </Link>
          )}
        </Banner>
      ) : null}
    </>
  );
}

/** For a ticket nobody suggested to forward: a person decides, and is asked once more. */
export function ForwardLink({ ticket, forwarding, disabled }: { ticket: PuzzelTicketDetail; forwarding: Forwarding; disabled?: boolean }) {
  const t = useTranslations('puzzle.forward');
  const tp = useTranslations('puzzle');
  if (!ticket.forward || ticket.forward.suggested) return null;
  const texts = { to: ticket.forward.to, status: tp('status.RESOLVED') };
  return (
    <button
      type="button"
      className={`${LINK_BTN} text-left`}
      disabled={disabled || ticket.messagesStale || forwarding.state === 'sending'}
      onClick={() => {
        if (window.confirm(t('confirm', texts))) forwarding.send();
      }}
    >
      {t('byHand', texts)}
    </button>
  );
}
