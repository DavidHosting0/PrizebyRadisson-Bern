'use client';

/**
 * The check page: reservation, invoice and reply are prepared by themselves, a
 * person looks at them and sends with the button top right or Enter. Nothing
 * leaves without that; the reply is signed with the person's name.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { intlLocale } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { useLocale } from '@/lib/locale-context';
import { APP_DARK_INPUT, AppPageBody, AppPageChrome } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { ReservationCheck } from '@/components/puzzle/ReservationCheck';
import { ReviewPreview } from '@/components/puzzle/ReviewPreview';
import { AttachmentPicker, StatusControl, replyRecipients } from '@/components/puzzle/TicketActions';
import { SideCard } from '@/components/puzzle/TicketSidebar';
import { PrepareAhead, SendRowBar } from '@/components/puzzle/SendRow';
import { ForwardButton, ForwardProblem, useForwarding } from '@/components/puzzle/Forwarding';
import { BackLink, Banner, LINK_BTN, NextStepButton, OpenInPuzzel, SkipLink, StepIcon, useNextStepKey, type StepTone } from '@/components/puzzle/ui';
import { isForbidden, ticketKey, useAutoPrepare, useListPosition, usePuzzelTicket, useSendRow } from '@/components/puzzle/usePuzzelTicket';
import {
  SETTABLE_STATUSES,
  apiErrorText,
  formatDateTimeCompact,
  isActionBusy,
  languageName,
  mentionsAttachment,
  newDedupeKey,
  senderDoubts,
  staysOf,
  type PuzzelAction,
  type PuzzelAttachmentMeta,
  type PuzzelDraft,
  type PuzzelMessage,
  type PuzzelSettableStatus,
  type PuzzelTicketDetail,
} from '@/lib/puzzel';
import { INVOICE_ACTIONS, LOOK_FIRST_MS, REPLY_STATUSES, invoiceRunning, lastStep, noDraftReason, pdfsOf, rowHref, sendCheck, statusByHand, tickKey, type Stop, type Tick } from '@/lib/puzzel-review';

const pathOf = (ticketId: string) => `/r/puzzle/${encodeURIComponent(ticketId)}`;
/** sessionStorage key: what a person typed for a ticket that has no prepared reply; the server keeps the others. */
const typedKey = (ticketId: string) => `puzzel:typed:${ticketId}`;

export function ReplyReview({ ticketId }: { ticketId: string }) {
  const t = useTranslations('puzzle');
  const data = usePuzzelTicket(ticketId);
  if (data.ticket) return <Review data={data} ticket={data.ticket} />;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={t('review.title')}
        actions={
          <>
            <BackLink href={pathOf(ticketId)} label={t('review.back')} />
            <AppChromeTools />
          </>
        }
      />
      <AppPageBody>
        <p className={clsx('p-6 text-sm', data.error ? 'text-[#E08A8A]' : 'text-sidebar-muted')}>
          {!data.error ? t('loading') : isForbidden(data.error) ? t('detail.noAccess') : apiErrorText(data.error, t('detail.notFound'))}
        </p>
      </AppPageBody>
    </div>
  );
}

type Outgoing = { text: string; files: PuzzelAttachmentMeta[]; draftId: string | null; to: string[]; cc: string[]; newStatus: PuzzelSettableStatus };
type Outcome = { state: 'sending' | 'sent' | 'unclear'; text: string; files: PuzzelAttachmentMeta[]; by: string | null; at: string | null; error: string | null };

function Review({ data, ticket }: { data: ReturnType<typeof usePuzzelTicket>; ticket: PuzzelTicketDetail }) {
  const t = useTranslations('puzzle');
  const { locale } = useLocale();
  const loc = intlLocale(locale);
  const router = useRouter();
  const queryClient = useQueryClient();
  const base = `/puzzle/tickets/${encodeURIComponent(ticket.id)}`;
  const { listHref, nextId } = useListPosition(ticket.id);
  // One reply after the other: sending leads straight on, the result shows in the bar on top.
  const params = useSearchParams();
  const inRow = params.get('reihe') === '1';
  // Not about an invoice: it is forwarded on the ticket page, unless the person chose there to answer it.
  const byHand = params.get('selbst') === '1';
  const row = useSendRow(ticket.id, inRow);
  const following = inRow ? (row?.nextId ?? null) : nextId;
  const nextHref = following ? (inRow ? rowHref(following) : pathOf(following)) : listHref;

  // --- What is being sent, or was -------------------------------------------
  const [sent, setSent] = useState<{ action: PuzzelAction; text: string; files: PuzzelAttachmentMeta[] } | null>(null);
  // After one reply, a second one written by hand.
  const [another, setAnother] = useState(false);
  const sentAction = sent ? (ticket.actions.find((a) => a.id === sent.action.id) ?? sent.action) : null;
  const outcome = outcomeOf(sent, sentAction, another ? null : (ticket.draft ?? null));
  const composing = !outcome;

  // --- Preparing ---------------------------------------------------------------
  const [filesTouched, setFilesTouched] = useState(false);
  const reading = data.loadingEmails || data.analyzing;
  const auto = useAutoPrepare(ticket, { off: !composing || another, waiting: reading, keepFiles: filesTouched });
  const draft = !another && ticket.draft?.editable ? ticket.draft : null;

  const setDraft = (next: PuzzelDraft | null) => {
    if (next) queryClient.setQueryData<PuzzelTicketDetail>(ticketKey(ticket.id), (prev) => (prev ? { ...prev, draft: next } : prev));
    void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
    return queryClient.invalidateQueries({ queryKey: ticketKey(ticket.id) });
  };
  // The text as the server last had it, to tell what the person typed since.
  const adopted = useRef('');
  // Saved one after the other; whatever follows waits for the last one.
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const saveMut = useMutation({
    mutationFn: (value: string) => api<PuzzelDraft>(`${base}/draft`, { method: 'PATCH', body: JSON.stringify({ text: value }) }),
    onSuccess: (next) => {
      adopted.current = next.text;
      void setDraft(next);
    },
  });
  const saveText = (value: string) => {
    saving.current = saving.current.then(() => saveMut.mutateAsync(value)).catch(() => undefined);
  };
  const afterSaving = async <T,>(path: string): Promise<T> => {
    await saving.current;
    return api<T>(`${base}/draft/${path}`, { method: 'POST' });
  };
  const discardMut = useMutation({ mutationFn: () => afterSaving<PuzzelDraft>('discard'), onSuccess: setDraft });
  const regenMut = useMutation({ mutationFn: () => afterSaving<PuzzelDraft | null>('regenerate'), onSuccess: setDraft });
  const preparing = reading || auto.preparing || regenMut.isPending || invoiceRunning(draft);

  // This ticket first; once it was ready, the next one may be prepared.
  const [ahead, setAhead] = useState(false);
  useEffect(() => {
    if (!preparing) setAhead(true);
  }, [preparing]);

  // --- The reply ---------------------------------------------------------------
  const details = ticket.analysis?.details ?? null;
  // An analysis from before prepared replies still has its suggestion.
  const legacy = !ticket.draft && !preparing && details?.replyKind == null ? (ticket.analysis?.suggestedReply ?? '') : '';
  const serverText = draft ? draft.text : another ? '' : legacy;
  const [text, setText] = useState(() => serverText || (ticket.draft?.editable ? '' : (sessionStorage.getItem(typedKey(ticket.id)) ?? '')));
  const [ownFiles, setOwnFiles] = useState<PuzzelAttachmentMeta[]>([]);
  // What fits the reply, until the person chooses something else.
  const [chosenStatus, setChosenStatus] = useState<PuzzelSettableStatus | null>(null);
  const newStatus = chosenStatus ?? draft?.suggestedStatus ?? 'PENDING';
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  // Files added before the prepared reply arrived go out with it.
  const files = useMemo(() => (draft ? [...draft.attachments, ...ownFiles] : ownFiles), [draft, ownFiles]);
  const recipients = replyRecipients(ticket);
  const lastMail = useMemo(
    () => ticket.messages.filter((m) => m.direction === 'INBOUND').reduce<PuzzelMessage | null>((last, m) => (last && last.puzzelEmailId > m.puzzelEmailId ? last : m), null),
    [ticket.messages],
  );
  // The guest's mail the person had in front of them when they began to type.
  const [typedAfter, setTypedAfter] = useState<number | null>(null);
  const newestMail = lastMail?.puzzelEmailId ?? 0;

  // Counts the texts that appeared without the person typing them.
  const [version, setVersion] = useState(0);
  useEffect(() => {
    // While a reply is on its way its text stays, in case Puzzel refuses it.
    if (!composing || serverText === adopted.current) return;
    const untouched = text === adopted.current;
    adopted.current = serverText;
    if (untouched && text !== serverText) {
      setText(serverText);
      setTypedAfter(null);
      setVersion((v) => v + 1);
    }
  }, [composing, serverText, text]);
  useEffect(() => {
    if (draft || !composing) return;
    if (text.trim() && text !== serverText) sessionStorage.setItem(typedKey(ticket.id), text);
    else sessionStorage.removeItem(typedKey(ticket.id));
  }, [composing, draft, serverText, text, ticket.id]);

  const setFiles = (next: PuzzelAttachmentMeta[]) => {
    setFilesTouched(true);
    if (!draft) {
      setOwnFiles(next);
      return;
    }
    const own = new Set(ownFiles.map((f) => f.id));
    setOwnFiles(next.filter((f) => own.has(f.id)));
    const attachments = next.filter((f) => !own.has(f.id));
    queryClient.setQueryData<PuzzelTicketDetail>(ticketKey(ticket.id), (prev) => (prev?.draft ? { ...prev, draft: { ...prev.draft, attachments } } : prev));
    void setDraft(null);
  };

  // What the right half shows: null until a person picks something.
  const [shown, setShown] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const showFile = (id: string) => {
    setShown(id);
    // On a phone it stands below; next to the reply nothing moves.
    previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  // --- Sending -------------------------------------------------------------------
  // One key per reply: sent again after a lost connection, Puzzel still gets it only once.
  const dedupeKey = useRef<string | null>(null);
  const sendMut = useMutation({
    mutationFn: async (out: Outgoing) => {
      await saving.current;
      dedupeKey.current ??= newDedupeKey();
      return api<PuzzelAction>(`${base}/reply`, {
        method: 'POST',
        body: JSON.stringify({
          dedupeKey: dedupeKey.current,
          text: out.text,
          to: out.to,
          cc: out.cc,
          newStatus: out.newStatus,
          seenStatus: ticket.status,
          seenEmailId: ticket.messages.reduce((max, m) => Math.max(max, m.puzzelEmailId), 0) || null,
          attachmentIds: out.files.map((f) => f.id),
          ...(out.draftId ? { draftId: out.draftId } : {}),
        }),
      });
    },
    onSuccess: (action, out) => {
      dedupeKey.current = null;
      setSent({ action, text: typeof action.payload?.text === 'string' ? action.payload.text : out.text, files: out.files });
      sessionStorage.removeItem(typedKey(ticket.id));
      void queryClient.invalidateQueries({ queryKey: ticketKey(ticket.id) });
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'outbox'] });
      if (inRow) router.push(nextHref);
    },
  });

  // The person sees here that the ticket is not for billing at all.
  const forwarding = useForwarding(ticket, { waiting: reading, busy: data.actionBusy });
  const forwarded = forwarding.state === 'sent';

  // --- The status, changed by hand ----------------------------------------------
  const byHandStatus = statusByHand(ticket);
  const [pickedStatus, setPickedStatus] = useState<PuzzelSettableStatus | null>(null);
  const failedStatus = byHandStatus === 'failed' ? (lastStep(ticket)?.id ?? null) : null;
  // Done, or not done: from here on the box shows what the ticket has. Trying it again is neither.
  useEffect(() => setPickedStatus(null), [ticket.status]);
  useEffect(() => {
    if (failedStatus) setPickedStatus(null);
  }, [failedStatus]);
  // The ticket was put aside on this visit: the next Enter means "go on". It does not send, whatever became of the change.
  const [putAside, setPutAside] = useState(false);
  // Resolved without a reply. When another one is being written: resolved since then.
  const [anotherAfter, setAnotherAfter] = useState<string | null>(null);
  const settled = byHandStatus === 'settled' && lastStep(ticket)?.id !== anotherAfter;

  const check = sendCheck({
    ticket,
    draft,
    text,
    attachments: files,
    recipients: recipients.to,
    preparing,
    busy: data.actionBusy,
    newerMail: typedAfter !== null && newestMail > typedAfter,
    forwarded,
  });
  const keyOf = (tick: Tick) => tickKey(tick, { attachments: files, recipients: recipients.to, draftId: draft?.id });
  const openTicks = check.ticks.filter((tick) => !ticked.has(keyOf(tick)));

  // "Send" stands where "answer" was a page before: a double click or a second Enter must not send unseen.
  const [looked, setLooked] = useState(false);
  useEffect(() => {
    setLooked(false);
    // Also after a status change, whatever came of it: "send" stands where "next ticket" stood.
    if (!composing || preparing || data.actionBusy || settled || pickedStatus) return;
    const id = setTimeout(() => setLooked(true), LOOK_FIRST_MS);
    return () => clearTimeout(id);
  }, [composing, preparing, version, data.actionBusy, settled, pickedStatus]);

  const ready = composing && !settled && !pickedStatus && looked && !check.stops.length && !openTicks.length && !sendMut.isPending && forwarding.state !== 'sending';
  const ticksRef = useRef<HTMLDivElement>(null);
  const statusByKey = useRef(false);
  const send = () => {
    if (ready) sendMut.mutate({ text, files, draftId: draft?.id ?? null, to: recipients.to, cc: recipients.cc, newStatus });
    else if (openTicks.length) ticksRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // Also while it is being sent: a reply that fails is listed above the ticket list and in the row.
  const done = outcome !== null || settled;
  const enterSends = !putAside;
  useNextStepKey(() => (done ? router.push(nextHref) : send()), done || (composing && enterSends));

  // In the row, a ticket somebody has dealt with meanwhile is passed over.
  const forwards = ticket.forward?.suggested ?? false;
  const passOver = inRow && !sent && (forwards || (forwarded && typedAfter === null) || outcome?.state === 'sent' || outcome?.state === 'sending' || !REPLY_STATUSES.includes(ticket.status));
  useEffect(() => {
    if (passOver) router.replace(nextHref);
    // Not under the hands of somebody who is writing: the mails may only now have been read.
    else if (forwards && !byHand && !sent && typedAfter === null) router.replace(pathOf(ticket.id));
  }, [passOver, forwards, byHand, sent, typedAfter, nextHref, router, ticket.id]);

  // --- Texts for the page ----------------------------------------------------------
  const stopText: Record<Stop, string> = {
    switched_off: t('sendingOff'),
    not_allowed: t('actions.notAllowed'),
    closed: t('actions.notChangeable'),
    preparing: t('review.stop.preparing'),
    busy: t('review.stop.busy'),
    no_recipient: t('actions.dialog.noRecipient'),
    newer_emails: t('actions.dialog.stale'),
    no_text: t('review.stop.no_text'),
  };
  const why = pickedStatus ? t('review.stop.status') : check.stops.length ? stopText[check.stops[0]] : openTicks.length ? t('review.stop.ticks') : undefined;
  // The rest is visible anyway: the steps, the empty text field.
  const shownStops = check.stops.filter((s) => s !== 'preparing' && s !== 'no_text' && !(s === 'busy' && byHandStatus === 'running'));
  const failure = sentAction?.status === 'FAILED' ? sentAction.error || t('actionFailed') : draft?.sent?.status === 'FAILED' ? draft.sent.error || t('actionFailed') : null;
  const canEdit = ticket.permissions.enabled && ticket.permissions.canAct;
  const editorHref = (file?: PuzzelAttachmentMeta) => `${pathOf(ticket.id)}/rechnung${file ? `?datei=${encodeURIComponent(file.fileName)}` : ''}`;
  const fetching = auto.fetching || invoiceRunning(draft) || (auto.confirming && !!ticket.reservationSearch?.fetchesInvoices && needsInvoice(draft));
  const steps = stepsOf({ t, ticket, draft, text, files, reading, auto, fetching, writing: regenMut.isPending });
  // The sender fits none of them, for the same reason: said once, where it has to be ticked. Else it stands with each one.
  const doubts = senderDoubts(details);
  const doubtAtTick = !preparing && check.ticks.includes('sender') && doubts.all && doubts.reasons.length === 1 ? doubts.reasons[0] : null;
  const language = draft ? languageName(details?.guestLanguage, loc) : null;
  const closedDraft = !draft && !another && (ticket.draft?.state === 'discarded' || ticket.draft?.state === 'superseded') ? ticket.draft : null;
  // Nothing prepared and nothing written: say why, and how a reply comes about.
  const canRegenerate = canEdit && (draft || closedDraft || (!another && ticket.analysis && (!text.trim() || ticket.forward?.suggested || ticket.waitsForEmma)));
  const noDraft = canRegenerate && !draft && !closedDraft && !preparing && !text.trim() && !ticket.waitsForEmma ? noDraftReason(ticket.messages) : null;
  const regenerate = () => {
    if (draft && (draft.edited || text.trim() !== draft.text.trim()) && !window.confirm(t('draft.regenerateConfirm'))) return;
    // The new text replaces what was typed.
    adopted.current = text;
    regenMut.mutate(undefined, { onSuccess: () => setSent(null) });
  };
  // Not while saving: leaving the text field saves, and the click that left it must still count.
  const linkBusy = preparing || discardMut.isPending || sendMut.isPending;
  const error = [regenMut, discardMut, saveMut].find((m) => m.isError)?.error;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={outcome ? t(`review.outcome.${outcome.state}`) : t('review.title')}
        description={`#${ticket.reference} · ${ticket.subject}`}
        actions={
          <>
            {inRow ? <BackLink href={listHref} label={t('review.toList')} /> : <BackLink href={pathOf(ticket.id)} label={t('review.back')} />}
            <OpenInPuzzel href={ticket.ticketUrl} />
            <AppChromeTools />
            {!done && !sendMut.isPending && <ForwardButton ticket={ticket} forwarding={forwarding} disabled={data.loadingEmails || data.actionBusy} then={() => router.push(inRow ? nextHref : pathOf(ticket.id))} />}
            {inRow && !done && <SkipLink href={nextHref} label={t('row.skip')} />}
            {done ? (
              <NextStepButton label={t(following ? 'review.next' : 'review.toList')} href={nextHref} />
            ) : sendMut.isPending ? (
              <NextStepButton label={t('review.sending')} disabled busy />
            ) : (
              <NextStepButton label={t('review.send')} onClick={send} disabled={!ready} title={why} clickOnly={!enterSends} />
            )}
          </>
        }
      />
      <AppPageBody className="lg:overflow-hidden">
        <div className="lg:flex lg:h-full lg:flex-col">
          {inRow && <SendRowBar row={row} ticketHref={pathOf(ticket.id)} />}
          {following && ahead && <PrepareAhead key={following} ticketId={following} reply={inRow} />}
          <Steps steps={composing ? steps : []} aside={<StatusControl ticket={ticket} picked={pickedStatus} onPick={setPickedStatus} onChanged={(status) => setPutAside(status !== 'OPEN')} />} />
          <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-2">
            <div className="sidebar-scroll relative min-w-0 space-y-3 p-4 lg:overflow-y-auto lg:p-5">
              {byHandStatus === 'failed' && (
                <Banner tone="fail">
                  <span className="font-medium">{t('review.statusFailed')}</span> {lastStep(ticket)?.error}
                </Banner>
              )}
              {outcome ? (
                <OutcomeView
                  outcome={outcome}
                  loc={loc}
                  // The person looked in Puzzel and the mail is not there: prepare it again, with its files.
                  onNotSent={outcome.state === 'unclear' && canEdit ? regenerate : undefined}
                  busy={regenMut.isPending}
                  error={regenMut.error}
                  onAnother={
                    outcome.state !== 'sending' && canEdit
                      ? () => {
                          setSent(null);
                          setAnother(true);
                          setAnotherAfter(lastStep(ticket)?.id ?? null);
                          setPutAside(false);
                          setOwnFiles([]);
                          adopted.current = '';
                          setText('');
                        }
                      : undefined
                  }
                />
              ) : (
                <>
                  {failure && (
                    <Banner tone="fail">
                      <span className="font-medium">{t('draft.state.send_failed')}.</span> {failure}{' '}
                      <button type="button" className={LINK_BTN} disabled={data.loadingEmails} onClick={data.reloadEmails}>
                        {data.loadingEmails ? t('detail.loadingEmails') : t('detail.reloadEmails')}
                      </button>
                    </Banner>
                  )}
                  {settled && <Banner>{t('review.settled')}</Banner>}
                  {sendMut.isError && <Banner tone="fail">{apiErrorText(sendMut.error, t('actionFailed'))}</Banner>}
                  {shownStops.map((stop) => (
                    <Banner key={stop} tone="warn">
                      {stopText[stop]}{' '}
                      {stop === 'newer_emails' && (
                        <button type="button" className={LINK_BTN} disabled={data.loadingEmails} onClick={data.reloadEmails}>
                          {t('detail.reloadEmails')}
                        </button>
                      )}
                    </Banner>
                  ))}
                  <ForwardProblem forwarding={forwarding} />
                  {forwarded && <Banner>{t('forward.sent')}</Banner>}
                  {forwards && (
                    <Banner tone="warn">
                      {t('forward.title')}{' '}
                      <Link href={pathOf(ticket.id)} className={LINK_BTN}>
                        {t('forward.send')}
                      </Link>
                    </Banner>
                  )}
                  {data.loadError != null && <Banner tone="warn">{apiErrorText(data.loadError, t('actionFailed'))}</Banner>}
                  {data.analyzeError != null && <Banner tone="warn">{apiErrorText(data.analyzeError, t('actionFailed'))}</Banner>}

                  {ticket.waitsForEmma && !preparing && !draft && <Banner tone="warn">{t(ticket.reservationSearch?.waitsForAdmin ? 'review.waitsForAdmin' : 'review.waitsForEmma')}</Banner>}

                  {!(ticket.analysis?.details?.requests?.length && ticket.reservationSearch?.available) && <WishCard ticket={ticket} />}
                  <ReservationCheck
                    ticket={ticket}
                    decideMut={auto.decideMut}
                    busy={preparing || sendMut.isPending}
                    searching={auto.searching}
                    onSearch={auto.search}
                    searchError={auto.errors.search}
                    notes={<WishNotes ticket={ticket} />}
                    doubtBelow={doubtAtTick !== null}
                    loc={loc}
                  />

                  {check.ticks.length > 0 && !preparing && (
                    <div ref={ticksRef} className="space-y-2.5 rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm">
                      <p className="font-medium text-[#F3D19B]">{t('review.ticksTitle')}</p>
                      {check.ticks.map((tick) => {
                        const key = keyOf(tick);
                        return (
                          <label key={key} className="flex cursor-pointer items-start gap-2.5 text-slate-100">
                            <input
                              type="checkbox"
                              className="mt-0.5 h-4 w-4 shrink-0"
                              checked={ticked.has(key)}
                              onChange={(e) => {
                                const next = new Set(ticked);
                                if (e.target.checked) next.add(key);
                                else next.delete(key);
                                setTicked(next);
                              }}
                            />
                            <span className="min-w-0 break-words">
                              {tick === 'sender' ? t('actions.dialog.senderChecked', { address: recipients.to.join(', ') }) : t(`review.tick.${tick}`)}
                              {tick === 'sender' && (
                                <span className="mt-0.5 block text-xs text-[#F3D19B]">{doubtAtTick ? `${t(`search.sender.${doubtAtTick}`)} ${t('review.personalData')}` : t('actions.dialog.senderDoubt')}</span>
                              )}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  <section className="overflow-hidden rounded-lg border border-[#2C4767] bg-[#141E2D] text-sm">
                    <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 pb-2 pt-3">
                      <h3 className="font-medium text-slate-100">{t('review.email')}</h3>
                      <span className="text-xs text-sidebar-muted">{draft ? [t(`draft.kind.${draft.kind}`), language].filter(Boolean).join(' · ') : t('review.manual')}</span>
                    </header>
                    <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2 px-4 pb-3">
                      <dt className="text-sidebar-muted">{t('actions.dialog.to')}</dt>
                      <dd className="min-w-0 break-words text-slate-100">
                        {recipients.to.join(', ') || '–'}
                        {recipients.fromPuzzel && <span className="mt-0.5 block text-xs text-[#F3D19B]">{t('actions.dialog.recipientsFromPuzzel')}</span>}
                      </dd>
                      {recipients.cc.length > 0 && (
                        <>
                          <dt className="text-sidebar-muted">{t('actions.dialog.cc')}</dt>
                          <dd className="min-w-0 break-words text-slate-100">{recipients.cc.join(', ')}</dd>
                        </>
                      )}
                      <dt className="text-sidebar-muted">{t('actions.attachments.label')}</dt>
                      <dd className="min-w-0 space-y-1.5">
                        <InvoiceNote draft={draft} hasPdf={pdfsOf(files).length > 0} fetching={fetching} disabled={linkBusy || !canEdit} canFetch={canFetch(ticket, draft)} onFetch={auto.fetchInvoice} editorHref={editorHref()} />
                        {auto.errors.invoice != null && <p className="text-xs text-[#E08A8A]">{apiErrorText(auto.errors.invoice, t('actionFailed'))}</p>}
                        {!files.length && !preparing && mentionsAttachment(text) && <p className="text-xs text-[#F3D19B]">{t('actions.attachments.mentionedButMissing')}</p>}
                        <AttachmentPicker ticketId={ticket.id} items={files} onChange={setFiles} loc={loc} disabled={!canEdit || preparing || data.actionBusy || sendMut.isPending} toDraft={Boolean(draft)} onShow={showFile} />
                      </dd>
                    </dl>
                    {draft?.state === 'outdated' && <p className="border-t border-sidebar-border px-4 py-2 text-xs text-[#F3D19B]">{t('draft.outdatedHint')}</p>}
                    {noDraft && <p className="border-t border-sidebar-border px-4 py-2 text-xs text-sidebar-muted">{t(`draft.noDraft.${noDraft}`)}</p>}
                    {closedDraft && (
                      <p className="border-t border-sidebar-border px-4 py-2 text-xs text-sidebar-muted">
                        {closedDraft.state === 'discarded'
                          ? t('draft.discardedBy', { name: closedDraft.closedByName ?? '–', time: formatDateTimeCompact(closedDraft.closedAt, loc) })
                          : t(closedDraft.sent ? 'draft.wroteAgainInfo' : 'draft.supersededInfo')}
                      </p>
                    )}
                    <textarea
                      value={text}
                      onChange={(e) => {
                        setText(e.target.value);
                        setTypedAfter((id) => id ?? newestMail);
                      }}
                      onBlur={() => {
                        if (draft && canEdit && !preparing && !sendMut.isPending && text.trim() && text.trim() !== draft.text.trim()) saveText(text);
                      }}
                      // While it may still be rewritten, typing would be lost.
                      readOnly={!canEdit || preparing || sendMut.isPending}
                      aria-label={t('review.email')}
                      placeholder={reading ? t('review.reading') : undefined}
                      rows={Math.min(24, Math.max(9, text.split('\n').length + 2))}
                      className={clsx(
                        'block w-full resize-y border-t border-sidebar-border bg-transparent px-4 py-3 leading-relaxed focus:bg-white/[0.02] focus:outline-none',
                        preparing ? 'text-slate-400' : 'text-slate-100',
                      )}
                    />
                    <footer className="space-y-2.5 border-t border-sidebar-border px-4 py-3">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <label className="flex items-center gap-2 text-sidebar-muted">
                          {t('actions.dialog.statusAfter')}
                          <select
                            value={newStatus}
                            onPointerDown={() => (statusByKey.current = false)}
                            onKeyDown={() => (statusByKey.current = true)}
                            onChange={(e) => {
                              setChosenStatus(e.target.value as PuzzelSettableStatus);
                              // Chosen with the mouse: Enter means "send" again. With the keys, Enter only ends the choice.
                              if (!statusByKey.current) e.target.blur();
                            }}
                            disabled={!canEdit}
                            className={clsx(APP_DARK_INPUT, 'cursor-pointer px-2 py-1')}
                          >
                            {SETTABLE_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {t(`status.${s}`)}
                              </option>
                            ))}
                          </select>
                        </label>
                        {canRegenerate && (
                          <span className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1">
                            {draft && !preparing && text.trim() !== draft.aiText.trim() && (
                              <button
                                type="button"
                                className={LINK_BTN}
                                disabled={linkBusy}
                                onClick={() => {
                                  setText(draft.aiText);
                                  saveText(draft.aiText);
                                }}
                              >
                                {t('draft.resetText')}
                              </button>
                            )}
                            <button type="button" className={LINK_BTN} disabled={linkBusy} onClick={regenerate}>
                              {regenMut.isPending ? t('draft.regenerating') : t('draft.regenerate')}
                            </button>
                            {draft && (
                              <button
                                type="button"
                                className={LINK_BTN}
                                disabled={linkBusy}
                                onClick={() => {
                                  if (window.confirm(t('draft.discardConfirm'))) discardMut.mutate();
                                }}
                              >
                                {t('draft.discard')}
                              </button>
                            )}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-sidebar-muted">
                        {ticket.permissions.signatureName ? t('actions.signedAs', { name: ticket.permissions.signatureName }) : t('actions.dialog.puzzelAdds')}
                        {saveMut.isPending
                          ? ` ${t('draft.saving')}`
                          : draft?.edited && draft.editedByName
                            ? ` ${t('draft.editedBy', { name: draft.editedByName, time: formatDateTimeCompact(draft.editedAt, loc) })}.`
                            : null}
                      </p>
                      {error != null && <p className="text-xs text-[#E08A8A]">{apiErrorText(error, t('actionFailed'))}</p>}
                    </footer>
                  </section>
                </>
              )}
            </div>
            <div ref={previewRef} className="flex min-h-0 min-w-0 flex-col border-t border-sidebar-border bg-[#141C28] lg:border-l lg:border-t-0">
              <ReviewPreview files={!outcome ? files : sent ? outcome.files : []} chosen={shown} onChoose={setShown} ticket={ticket} fetching={fetching} editorHref={draft && canEdit ? editorHref : null} loc={loc} />
            </div>
          </div>
        </div>
      </AppPageBody>
    </div>
  );
}

const needsInvoice = (draft: PuzzelDraft | null) => !!draft && draft.invoiceStep !== 'NOT_NEEDED' && !pdfsOf(draft.attachments).length;

/** Fetching makes sense once every reservation is decided, or again after a failure. */
function canFetch(ticket: PuzzelTicketDetail, draft: PuzzelDraft | null): boolean {
  if (!draft) return false;
  if (draft.invoiceStep === 'FAILED' || (draft.invoiceStep === 'RUNNING' && !invoiceRunning(draft))) return true;
  const undecided = (ticket.analysis?.details?.reservationSearch?.results ?? []).some((r) => !r.confirmed && r.status !== 'skipped');
  return (draft.invoiceStep === 'TODO' || draft.invoiceStep === 'DONE') && !!ticket.reservationSearch?.fetchesInvoices && !undecided;
}

/** The reply on its way or gone: from this visit first, else what the ticket says. */
function outcomeOf(sent: { action: PuzzelAction; text: string; files: PuzzelAttachmentMeta[] } | null, action: PuzzelAction | null, draft: PuzzelDraft | null): Outcome | null {
  if (sent && action && action.status !== 'FAILED') {
    const state = isActionBusy(action) ? 'sending' : action.status === 'UNKNOWN' ? 'unclear' : 'sent';
    return { state, text: sent.text, files: sent.files, by: action.requestedByName, at: action.finishedAt, error: action.error };
  }
  if (!sent && draft && (draft.state === 'sending' || draft.state === 'sent' || draft.state === 'send_unclear')) {
    const state = draft.state === 'send_unclear' ? 'unclear' : draft.state;
    return { state, text: draft.text, files: draft.attachments, by: draft.sent?.byName ?? null, at: draft.sent?.finishedAt ?? null, error: draft.sent?.error ?? null };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------

type StepInfo = { key: string; title: string; tone: StepTone; text: string };

/** Reservation, invoice, reply: how far each one is. */
function stepsOf({
  t,
  ticket,
  draft,
  text,
  files,
  reading,
  auto,
  fetching,
  writing,
}: {
  t: ReturnType<typeof useTranslations>;
  ticket: PuzzelTicketDetail;
  draft: PuzzelDraft | null;
  text: string;
  files: PuzzelAttachmentMeta[];
  reading: boolean;
  auto: ReturnType<typeof useAutoPrepare>;
  fetching: boolean;
  writing: boolean;
}): StepInfo[] {
  const details = ticket.analysis?.details;
  const requests = details?.requests ?? [];
  const results = (details?.reservationSearch?.results ?? []).filter((r) => r.status !== 'skipped');
  const rights = ticket.reservationSearch;
  const waiting = { tone: 'none' as const, text: t('review.waiting') };

  const reservation = (): Omit<StepInfo, 'key' | 'title'> => {
    if (reading) return { tone: 'busy', text: t('review.reading') };
    if (auto.searching) return { tone: 'busy', text: t('review.searching') };
    if (!requests.length) return { tone: 'none', text: t('review.notNeeded') };
    if (!rights?.available) return { tone: 'none', text: t('search.unavailable') };
    // Taken by itself, it already counts; one a person picks is still on its way.
    if (auto.deciding && !results.every((r) => r.status === 'found' && r.sender?.fits !== false)) return { tone: 'busy', text: t('decide.confirming') };
    // Another hotel's EMMA gave no answer: that is not "not found".
    if (!details?.reservationSearch) return { tone: 'warn', text: t('search.notYet') };
    if (ticket.waitsForEmma && results.some((r) => r.status === 'not_found')) return { tone: 'warn', text: t('search.noAnswer') };
    if (!results.length) return { tone: 'warn', text: t('search.notFound') };
    if (results.some((r) => r.status === 'choose')) return { tone: 'warn', text: t('filter.reservationLong.choose') };
    if (results.some((r) => r.status === 'not_found')) return { tone: 'warn', text: t('filter.reservationLong.not_found') };
    if (results.some((r) => r.sender?.fits === false)) return { tone: 'warn', text: t('draft.checkSender') };
    if (rights.canDecide && !auto.deciding && results.some((r) => !r.confirmed)) return { tone: 'warn', text: t('review.confirmIt') };
    // Two requests can have the same one.
    const stays = [...new Map(results.flatMap(staysOf).map((s) => [s.reservationId, s])).values()];
    const names = [...new Set(stays.map((s) => s.stay?.guestName ?? s.reservationId))];
    const count = t('decide.stays', { count: stays.length });
    if (names.length === 1 && stays.length > 1) return { tone: 'ok', text: `${names[0]} · ${count}` };
    return { tone: 'ok', text: !names.length ? t('filter.reservation.found') : names.length > 2 || stays.length > names.length ? count : names.join(' · ') };
  };

  const invoice = (): Omit<StepInfo, 'key' | 'title'> => {
    const pdfs = pdfsOf(files).length;
    if (reading) return waiting;
    if (pdfs) return { tone: 'ok', text: t('review.pdfs', { count: pdfs }) };
    // Wanted, but no reply has been prepared that it would go with.
    if (!ticket.draft && requests.some((r) => INVOICE_ACTIONS.includes(r.action))) return waiting;
    if (!draft || draft.invoiceStep === 'NOT_NEEDED') return { tone: 'none', text: t('review.notNeeded') };
    if (fetching) return { tone: 'busy', text: t('review.fetching') };
    if (auto.searching || auto.deciding) return waiting;
    return draft.invoiceStep === 'FAILED' ? { tone: 'fail', text: t('draft.state.invoice_failed') } : { tone: 'warn', text: t('draft.state.needs_invoice') };
  };

  const reply = (): Omit<StepInfo, 'key' | 'title'> => {
    if (reading || auto.searching) return waiting;
    if (writing || auto.deciding) return { tone: 'busy', text: t('review.writing') };
    if (draft?.state === 'outdated') return { tone: 'warn', text: t('draft.state.outdated') };
    if (!text.trim()) return { tone: 'warn', text: t(ticket.waitsForEmma ? 'review.waitingEmma' : 'review.stop.no_text') };
    return { tone: 'ok', text: draft ? t('review.ready') : t('review.manual') };
  };

  return [
    { key: 'reservation', title: t('draft.step.reservation'), ...reservation() },
    { key: 'invoice', title: t('draft.step.invoice'), ...invoice() },
    { key: 'reply', title: t('review.reply'), ...reply() },
  ];
}

function Steps({ steps, aside }: { steps: StepInfo[]; aside?: React.ReactNode }) {
  return (
    <div className="shrink-0 border-b border-sidebar-border bg-[#161f2c] max-sm:divide-y max-sm:divide-sidebar-border/60 sm:flex sm:divide-x sm:divide-sidebar-border/60">
      <ol aria-live="polite" className="grid min-w-0 flex-1 max-sm:divide-y sm:grid-cols-3 sm:divide-x sm:divide-sidebar-border/60 max-sm:divide-sidebar-border/60">
        {steps.map((s) => (
          <li key={s.key} className="flex min-w-0 items-center gap-2.5 px-4 py-2.5 text-sm md:px-5">
            <StepIcon tone={s.tone} />
            <span className="shrink-0 text-sidebar-muted">{s.title}</span>
            <span className={clsx('min-w-0 truncate', s.tone === 'warn' ? 'text-[#F3D19B]' : s.tone === 'fail' ? 'text-[#F0A3A3]' : s.tone === 'ok' ? 'text-slate-100' : 'text-slate-400')} title={s.text}>
              {s.text}
            </span>
          </li>
        ))}
      </ol>
      {aside}
    </div>
  );
}

/** What the guest asked for, to compare with the invoice on the right. */
function WishCard({ ticket }: { ticket: PuzzelTicketDetail }) {
  const t = useTranslations('puzzle');
  const a = ticket.analysis;
  if (!a) return null;
  const requests = a.details?.requests ?? [];
  // The same wish for several reservations is listed once.
  const changes = [...new Map(requests.flatMap((r) => r.changes).map((c) => [`${c.field}|${c.value ?? ''}`, c] as const).reverse()).values()].reverse();
  return (
    <SideCard title={t('editor.wishes')}>
      <div className="text-sm">
        {requests.length > 1 ? (
          <ol className="list-decimal space-y-0.5 pl-4 text-slate-100 marker:text-sidebar-muted">
            {requests.map((r, i) => (
              <li key={i}>{r.label || t(`invoiceAction.${r.action}`)}</li>
            ))}
          </ol>
        ) : (
          <p className="text-slate-100">{requests[0]?.label || a.details?.issueLabel || a.summary || t(`category.${a.category}`)}</p>
        )}
        {changes.length > 0 && (
          <dl className="mt-2 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1">
            {changes.map((c, i) => (
              <div key={i} className="contents">
                <dt className="text-sidebar-muted">{t(`change.${c.field}`)}</dt>
                <dd className="break-words text-slate-100">
                  {c.value ?? c.note ?? '–'}
                  {c.value && c.note && <span className="block text-xs text-sidebar-muted">{c.note}</span>}
                </dd>
              </div>
            ))}
          </dl>
        )}
        <WishNotes ticket={ticket} />
      </div>
    </SideCard>
  );
}

/** What the reply does not do by itself: another address that wants the invoice too, details the mail lacks. */
function WishNotes({ ticket }: { ticket: PuzzelTicketDetail }) {
  const t = useTranslations('puzzle');
  const requests = ticket.analysis?.details?.requests ?? [];
  const missing = ticket.analysis?.details?.missingInfo ?? [];
  // Only the address the mail came from gets the reply.
  const to = replyRecipients(ticket).to;
  const alsoTo = [...new Set(requests.flatMap((r) => [r.sendTo, ...r.changes.map((c) => (c.field === 'billing_email' ? c.value : null))]).flatMap((x) => (x?.includes('@') ? [x.trim().toLowerCase()] : [])))].filter((address) => !to.includes(address));
  return (
    <>
      {alsoTo.length > 0 && <p className="mt-2 text-[#F3D19B]">{t('review.alsoTo', { email: alsoTo.join(', ') })}</p>}
      {missing.length > 0 && (
        <p className="mt-2 text-[#F3D19B]">
          {t('detail.missingInfo')}: {missing.join(', ')}
        </p>
      )}
    </>
  );
}

/** Why there is no invoice, or what to look at, and how to get one. */
function InvoiceNote({
  draft,
  hasPdf,
  fetching,
  disabled,
  canFetch: mayFetch,
  onFetch,
  editorHref,
}: {
  draft: PuzzelDraft | null;
  hasPdf: boolean;
  fetching: boolean;
  disabled: boolean;
  canFetch: boolean;
  onFetch: () => void;
  editorHref: string;
}) {
  const t = useTranslations('puzzle');
  if (!draft) return null;
  if (fetching) return hasPdf ? null : <p className="text-slate-400">{t('review.fetching')}</p>;
  if (hasPdf || draft.invoiceStep === 'NOT_NEEDED') return draft.invoiceNote ? <p className={hasPdf ? 'text-[#F3D19B]' : 'text-slate-300'}>{draft.invoiceNote}</p> : null;
  return (
    <div>
      <p className={draft.invoiceStep === 'FAILED' ? 'text-[#F0A3A3]' : 'text-[#F3D19B]'}>
        {draft.invoiceNote || t(draft.invoiceStep === 'FAILED' ? 'draft.state.invoice_failed' : 'draft.state.needs_invoice')}
      </p>
      <span className="mt-0.5 flex flex-wrap gap-x-4">
        {mayFetch && (
          <button type="button" className={LINK_BTN} disabled={disabled} onClick={onFetch}>
            {t(draft.invoiceStep === 'FAILED' ? 'draft.retryInvoice' : 'decide.fetchInvoice')}
          </button>
        )}
        <Link href={editorHref} className={LINK_BTN}>
          {t('editor.open')}
        </Link>
      </span>
    </div>
  );
}

function OutcomeView({ outcome, loc, onAnother, onNotSent, busy, error }: { outcome: Outcome; loc: string; onAnother?: () => void; onNotSent?: () => void; busy: boolean; error: unknown }) {
  const t = useTranslations('puzzle');
  const info =
    outcome.state === 'sending'
      ? t('draft.sendingInfo')
      : outcome.state === 'unclear'
        ? t('draft.unclearInfo')
        : t('draft.sentBy', { name: outcome.by ?? '–', time: formatDateTimeCompact(outcome.at, loc) });
  return (
    <section className="overflow-hidden rounded-lg border border-sidebar-border bg-[#1A2332] text-sm">
      <header role="status" className="flex items-center gap-2.5 px-4 py-3">
        <StepIcon tone={outcome.state === 'sending' ? 'busy' : outcome.state === 'unclear' ? 'warn' : 'ok'} />
        <span className={outcome.state === 'unclear' ? 'text-[#F3D19B]' : 'text-slate-100'}>
          {info}
          {outcome.state === 'unclear' && outcome.error && <span className="mt-0.5 block text-xs text-slate-300">{outcome.error}</span>}
        </span>
      </header>
      <div className="whitespace-pre-wrap break-words border-t border-sidebar-border px-4 py-3 leading-relaxed text-slate-300">{outcome.text}</div>
      {(outcome.files.length > 0 || onAnother) && (
        <footer className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-sidebar-border px-4 py-2.5">
          <span className="text-xs text-sidebar-muted">{outcome.files.map((f) => f.fileName).join(', ')}</span>
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            {onNotSent && (
              <button type="button" className={LINK_BTN} disabled={busy} onClick={onNotSent}>
                {busy ? t('draft.regenerating') : t('review.notSent')}
              </button>
            )}
            {onAnother && (
              <button type="button" className={LINK_BTN} disabled={busy} onClick={onAnother}>
                {t('review.writeAnother')}
              </button>
            )}
          </span>
          {error != null && <p className="w-full text-xs text-[#E08A8A]">{apiErrorText(error, t('actionFailed'))}</p>}
        </footer>
      )}
    </section>
  );
}
