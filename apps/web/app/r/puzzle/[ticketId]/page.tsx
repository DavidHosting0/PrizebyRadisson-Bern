'use client';

import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { intlLocale } from '@housekeeping/shared';
import { useLocale } from '@/lib/locale-context';
import { AppPageChrome, AppPageBody } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { TicketActionPanel, assignedByName } from '@/components/puzzle/TicketActions';
import { ForwardBanner, ForwardButton, useForwarding } from '@/components/puzzle/Forwarding';
import { TicketThread } from '@/components/puzzle/TicketThread';
import { RelatedCard, ReservationCard, TaskCard, TicketInfoCard } from '@/components/puzzle/TicketSidebar';
import { PrepareAhead } from '@/components/puzzle/SendRow';
import { BackLink, Banner, DraftStateChip, LINK_BTN, NextStepButton, OpenInPuzzel, SkipLink, useNextStepKey } from '@/components/puzzle/ui';
import { isForbidden, useListPosition, usePuzzelTicket } from '@/components/puzzle/usePuzzelTicket';
import { apiErrorText } from '@/lib/puzzel';
import { ACTIVE_STATUSES, REPLY_STATUSES } from '@/lib/puzzel-review';

/**
 * Step 2: read the emails and what the AI made of them. Top right, or Enter,
 * leads to the prepared reply; a mail that is not about an invoice is forwarded
 * instead. Any other ticket can be forwarded with the button beside it.
 */
export default function PuzzelTicketPage() {
  const ticketId = String(useParams().ticketId ?? '');
  // From one ticket to a related one: start afresh.
  return <PuzzelTicketView key={ticketId} ticketId={ticketId} />;
}

function PuzzelTicketView({ ticketId }: { ticketId: string }) {
  const t = useTranslations('puzzle');
  const { locale } = useLocale();
  const loc = intlLocale(locale);
  const router = useRouter();
  const { listHref, nextId } = useListPosition(ticketId);
  const { ticket, error, aiConfigured, loadingEmails, reloadEmails, loadError, analyzing, analyzeError, actionBusy } = usePuzzelTicket(ticketId);

  const answerHref = `/r/puzzle/${encodeURIComponent(ticketId)}/antwort`;
  const canAnswer = Boolean(ticket && REPLY_STATUSES.includes(ticket.status));

  const forwarding = useForwarding(ticket, { waiting: loadingEmails || analyzing, busy: actionBusy });
  const forwards = forwarding.state === 'offer' || forwarding.state === 'wait' || forwarding.state === 'off' || forwarding.state === 'sending';
  const forwarded = forwarding.state === 'sent';
  // Nothing left to do here: the button and Enter lead on, and an answer can still be written with the link below.
  const answered = ticket?.draft?.state === 'sent' || ticket?.draft?.state === 'sending' || Boolean(ticket && !forwards && !ACTIVE_STATUSES.includes(ticket.status));
  const leadsOn = forwarded || (answered && nextId !== null);
  const nextHref = nextId ? `/r/puzzle/${encodeURIComponent(nextId)}` : listHref;
  useNextStepKey(
    () => (leadsOn ? router.push(nextHref) : forwards ? ticket && forwarding.send(ticket) : router.push(answerHref)),
    leadsOn || (forwards ? forwarding.ready : canAnswer),
  );

  const draftState = ticket?.draft?.state;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={ticket?.subject ?? t('detail.title')}
        status={draftState && draftState !== 'superseded' && draftState !== 'needs_invoice' ? <DraftStateChip state={draftState} /> : undefined}
        description={ticket ? [`#${ticket.reference}`, t(`status.${ticket.status}`), ticket.team?.name].filter(Boolean).join(' · ') : undefined}
        actions={
          <>
            <BackLink href={listHref} label={t('detail.back')} />
            {ticket && <OpenInPuzzel href={ticket.ticketUrl} />}
            <AppChromeTools />
            {ticket && nextId && !leadsOn && <SkipLink href={nextHref} label={t('review.next')} />}
            {ticket && <ForwardButton ticket={ticket} forwarding={forwarding} disabled={loadingEmails || actionBusy} />}
            {ticket && leadsOn && canAnswer && <SkipLink href={answerHref} label={t('detail.answer')} />}
            {!ticket ? null : leadsOn ? (
              <NextStepButton label={t(nextId ? 'review.next' : 'review.toList')} href={nextHref} />
            ) : forwards ? (
              <NextStepButton
                label={t(forwarding.state === 'sending' ? 'forward.sending' : 'forward.send')}
                onClick={() => ticket && forwarding.send(ticket)}
                disabled={!forwarding.ready}
                busy={forwarding.state === 'sending'}
              />
            ) : (
              <NextStepButton label={t('detail.answer')} href={answerHref} disabled={!canAnswer} title={canAnswer ? undefined : t('actions.notChangeable')} />
            )}
          </>
        }
      />
      {/* On a wide screen both columns scroll on their own: the analysis stays next to a long conversation. */}
      <AppPageBody className="lg:overflow-hidden">
        {!ticket ? (
          <p className={error ? 'p-6 text-sm text-[#E08A8A]' : 'p-6 text-sm text-sidebar-muted'}>
            {!error ? t('loading') : isForbidden(error) ? t('detail.noAccess') : apiErrorText(error, t('detail.notFound'))}
          </p>
        ) : (
          <div className="lg:grid lg:h-full lg:grid-cols-[minmax(0,1fr)_23rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
            <div className="sidebar-scroll relative min-w-0 space-y-3 p-4 md:p-6 lg:overflow-y-auto">
              {nextId && !loadingEmails && !analyzing && <PrepareAhead key={nextId} ticketId={nextId} reply={false} />}
              <ForwardBanner ticket={ticket} forwarding={forwarding} answerHref={canAnswer ? `${answerHref}?selbst=1` : null} />
              {ticket.messagesStale && !loadingEmails && (
                <Banner>
                  {t('detail.staleHint')}{' '}
                  <button type="button" className={LINK_BTN} onClick={reloadEmails}>
                    {t('detail.reloadEmails')}
                  </button>
                </Banner>
              )}
              {!ticket.messagesComplete && ticket.messages.length > 0 && (
                <Banner>
                  {t('detail.incompleteHint')}{' '}
                  <a href={ticket.ticketUrl} target="_blank" rel="noopener noreferrer" className={LINK_BTN}>
                    {t('detail.openInPuzzel')}
                  </a>
                </Banner>
              )}
              {loadError != null && <Banner tone="warn">{apiErrorText(loadError, t('actionFailed'))}</Banner>}

              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-sm font-medium text-slate-100">
                  {t('detail.history')}
                  <span className="ml-2 font-normal text-sidebar-muted">{t('detail.emailCount', { count: ticket.messages.length })}</span>
                </h2>
                <button type="button" className={LINK_BTN} disabled={loadingEmails} onClick={reloadEmails}>
                  {loadingEmails ? t('detail.loadingEmails') : t('detail.reloadEmails')}
                </button>
              </div>
              {ticket.messages.length === 0 ? (
                <p className="rounded-lg border border-sidebar-border px-4 py-6 text-sm text-sidebar-muted">
                  {loadingEmails ? t('detail.loadingEmails') : t('detail.noEmails')}
                </p>
              ) : (
                <TicketThread messages={ticket.messages} ticketSubject={ticket.subject} loc={loc} />
              )}
            </div>

            <aside className="sidebar-scroll relative space-y-3 border-t border-sidebar-border bg-[#141C28] p-4 text-sm lg:overflow-y-auto lg:border-l lg:border-t-0">
              <TaskCard ticket={ticket} aiConfigured={aiConfigured} analyzing={analyzing} analyzeError={analyzeError} loc={loc} />
              <ReservationCard ticket={ticket} found={ticket.draft?.reservations ?? null} analyzing={analyzing} loc={loc} />
              <RelatedCard ticket={ticket} loc={loc} />
              <TicketInfoCard ticket={ticket} takenOverBy={assignedByName(ticket)} loc={loc} />
              <TicketActionPanel ticket={ticket} loc={loc} />
            </aside>
          </div>
        )}
      </AppPageBody>
    </div>
  );
}
