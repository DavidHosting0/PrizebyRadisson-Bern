'use client';

/**
 * Forwarding a ticket with its conversation to the hotel's general mailbox.
 * For mails that are not about an invoice (a cancellation, a complaint, a
 * question) the page proposes it; any other ticket a person can forward with
 * the button in the header. Nothing is forwarded without a click. Puzzel sends
 * it and resolves the ticket. Where it goes, the API says.
 */

import { Fragment, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { BTN, Banner, CHROME_BTN, LINK_BTN, SEND_ROW_BTN, leaveAfterClick } from '@/components/puzzle/ui';
import { ticketKey } from '@/components/puzzle/usePuzzelTicket';
import { apiErrorText, newDedupeKey, type PuzzelAction, type PuzzelTicketDetail } from '@/lib/puzzel';
import { LOOK_FIRST_MS, forwardState, lastForward, type ForwardState } from '@/lib/puzzel-review';

export type Forwarding = {
  state: ForwardState;
  /** The button may be pressed now. */
  ready: boolean;
  /** seen: the ticket as the person had it in front of them; what has changed since stops the forward. then: once it is on its way. */
  send: (seen: PuzzelTicketDetail, then?: () => void) => void;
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
    // Somebody else may have forwarded it, or only the answer got lost.
    onError: (_error, of) => queryClient.invalidateQueries({ queryKey: ticketKey(of.id) }),
  });

  const action = sent ? (ticket?.actions.find((a) => a.id === sent.id) ?? sent) : ticket ? lastForward(ticket) : null;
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
    send: (seen, then) => {
      if (!mut.isPending) mut.mutate(seen, { onSuccess: then });
    },
    problem:
      mut.isError && !['sending', 'sent', 'unclear'].includes(state)
        ? apiErrorText(mut.error, t('actionFailed'))
        : action?.status === 'FAILED' || action?.status === 'UNKNOWN'
        ? action.error || t('actionFailed')
        : null,
  };
}

/** Why the ticket was not forwarded, or that nobody can tell. */
export function ForwardProblem({ forwarding: { state, problem } }: { forwarding: Forwarding }) {
  const t = useTranslations('puzzle.forward');
  if (!problem) return null;
  return (
    <Banner tone={state === 'unclear' ? 'warn' : 'fail'}>
      <span className="font-medium">{t(state === 'unclear' ? 'unclear' : 'failed')}</span> {problem}
    </Banner>
  );
}

/** Above the emails: what the button top right does with this ticket, and how it went. */
export function ForwardBanner({ ticket, forwarding, answerHref }: { ticket: PuzzelTicketDetail; forwarding: Forwarding; answerHref: string | null }) {
  const t = useTranslations('puzzle.forward');
  const tp = useTranslations('puzzle');
  const { state } = forwarding;
  const topics = (ticket.analysis?.details?.topics ?? []).map((topic) => tp(`topic.${topic}`)).join(', ');
  const to = ticket.forward?.to ?? '';
  return (
    <>
      <ForwardProblem forwarding={forwarding} />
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

/** For a ticket nobody proposed to forward: a person decides, sees what goes out, and confirms it. */
export function ForwardButton({ ticket, forwarding, disabled, then }: { ticket: PuzzelTicketDetail; forwarding: Forwarding; disabled?: boolean; then?: () => void }) {
  const t = useTranslations('puzzle.forward');
  // As it was when the window opened: the ticket is read again behind it.
  const [seen, setSeen] = useState<PuzzelTicketDetail | null>(null);
  const { enabled, canAct } = ticket.permissions;
  if (!ticket.forward || ticket.forward.suggested || !enabled || !canAct || forwarding.state !== 'none') return null;
  return (
    <>
      <button type="button" className={CHROME_BTN} disabled={disabled || ticket.messagesStale} onClick={(e) => (leaveAfterClick(e), setSeen(ticket))}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
          <path d="M14 5l6 6-6 6M20 11H9a5 5 0 0 0-5 5v3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {t('button')}
      </button>
      {seen && (
        <ForwardDialog
          ticket={seen}
          to={ticket.forward.to}
          onClose={() => setSeen(null)}
          onConfirm={() => {
            setSeen(null);
            forwarding.send(seen, then);
          }}
        />
      )}
    </>
  );
}

function ForwardDialog({ ticket, to, onClose, onConfirm }: { ticket: PuzzelTicketDetail; to: string; onClose: () => void; onConfirm: () => void }) {
  const t = useTranslations('puzzle.forward');
  const tp = useTranslations('puzzle');
  const tc = useTranslations('common');
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlayKeyboard({ open: true, onClose, containerRef: panelRef });
  const count = ticket.messages.length;
  const rows = [
    [tp('actions.dialog.to'), to],
    [t('dialog.content'), t(ticket.messagesComplete ? 'dialog.all' : 'dialog.newest', { count })],
    [tp('actions.dialog.statusAfter'), tp('status.RESOLVED')],
  ];
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="puzzel-forward-title" className={`${APP_DARK_CARD} w-full max-w-md p-5 text-sm shadow-lift`}>
        {/* Not the button: a second or held Enter must not confirm what nobody has read. */}
        <h2 id="puzzel-forward-title" tabIndex={-1} data-autofocus className="text-base font-semibold text-white outline-none">
          {t('dialog.title')}
        </h2>
        <p className="mt-0.5 truncate text-sidebar-muted">{`#${ticket.reference} · ${ticket.subject}`}</p>
        <dl className="mt-4 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
          {rows.map(([label, value]) => (
            <Fragment key={label}>
              <dt className="text-sidebar-muted">{label}</dt>
              <dd className="min-w-0 break-words text-slate-100">{value}</dd>
            </Fragment>
          ))}
        </dl>
        {ticket.draft?.editable && <p className="mt-3 text-sidebar-muted">{t('dialog.noReply')}</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className={`${BTN} min-h-[40px]`} onClick={onClose}>
            {tc('cancel')}
          </button>
          <button type="button" className={SEND_ROW_BTN} onClick={onConfirm}>
            {t('send')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
