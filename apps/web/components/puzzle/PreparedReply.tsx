'use client';

/**
 * The reply prepared from the ticket's analysis: what was understood, whether
 * the reservation can be found, the invoice, and the text. A person checks it
 * and sends it; the reply is signed with their name. Nothing here is sent
 * without that click and the confirmation dialog.
 */

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { AttachmentPicker, ReplySendDialog } from '@/components/puzzle/TicketActions';
import { DecisionError, RESERVATION_CARD_ID, confirmingFetches, useReservationDecision } from '@/components/puzzle/ReservationDecision';
import { lookupVerdict, searchVerdict } from '@/components/puzzle/TicketSidebar';
import {
  apiErrorText,
  formatDateTimeCompact,
  languageName,
  readyToConfirm,
  senderInDoubt,
  type PuzzelAttachmentMeta,
  type PuzzelDraft,
  type PuzzelTicketDetail,
} from '@/lib/puzzel';

const LINK_BTN = 'text-sm text-[#85B7EB] hover:underline disabled:opacity-50 disabled:no-underline';
const BTN =
  'inline-flex items-center justify-center rounded-btn border border-sidebar-border px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50';
const PRIMARY_BTN =
  'inline-flex items-center justify-center rounded-btn bg-action px-3 py-1.5 text-sm font-medium text-white hover:bg-action/90 disabled:cursor-not-allowed disabled:opacity-50';

type StepTone = 'ok' | 'warn' | 'fail' | 'busy' | 'none';

const STATE_TONE: Record<PuzzelDraft['state'], string> = {
  ready: 'bg-[#1F3B33] text-[#8FD9BE]',
  needs_invoice: 'bg-warning/15 text-[#F3D19B]',
  invoice_running: 'bg-white/[0.08] text-slate-200',
  invoice_failed: 'bg-danger/15 text-[#F0A3A3]',
  outdated: 'bg-warning/15 text-[#F3D19B]',
  sending: 'bg-white/[0.08] text-slate-200',
  sent: 'bg-[#1F3B33] text-[#8FD9BE]',
  send_failed: 'bg-danger/15 text-[#F0A3A3]',
  send_unclear: 'bg-warning/15 text-[#F3D19B]',
  discarded: 'bg-white/[0.05] text-sidebar-muted',
  superseded: 'bg-white/[0.05] text-sidebar-muted',
};

export function DraftStateChip({ state, className }: { state: PuzzelDraft['state']; className?: string }) {
  const t = useTranslations('puzzle.draft.state');
  return <span className={clsx('whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium', STATE_TONE[state], className)}>{t(state)}</span>;
}

export function PreparedReply({
  ticket,
  draft,
  canSend,
  actionBusy,
  loc,
}: {
  ticket: PuzzelTicketDetail;
  draft: PuzzelDraft;
  /** Actions are on and this person may handle tickets. */
  canSend: boolean;
  actionBusy: boolean;
  loc: string;
}) {
  const t = useTranslations('puzzle');
  const queryClient = useQueryClient();
  const detailKey = ['puzzle', 'ticket', ticket.id];
  const base = `/puzzle/tickets/${encodeURIComponent(ticket.id)}/draft`;
  const [text, setText] = useState(draft.text);
  const [sending, setSending] = useState(false);
  const [showText, setShowText] = useState(false);

  const setDraft = (next: PuzzelDraft | null) => {
    queryClient.setQueryData<PuzzelTicketDetail>(detailKey, (prev) => (prev ? { ...prev, draft: next } : prev));
    void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
  };
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: detailKey });
    void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
  };

  const saveMut = useMutation({
    mutationFn: (value: string) => api<PuzzelDraft>(base, { method: 'PATCH', body: JSON.stringify({ text: value }) }),
    onSuccess: (next) => setDraft(next),
  });
  const discardMut = useMutation({
    mutationFn: () => api<PuzzelDraft>(`${base}/discard`, { method: 'POST' }),
    onSuccess: (next) => setDraft(next),
  });
  const regenMut = useMutation({
    mutationFn: () => api<PuzzelDraft | null>(`${base}/regenerate`, { method: 'POST' }),
    onSuccess: () => refresh(),
  });
  const invoiceMut = useMutation({
    mutationFn: () => api<PuzzelDraft>(`${base}/invoice`, { method: 'POST' }),
    onSuccess: (next) => setDraft(next),
  });
  const decideMut = useReservationDecision(ticket.id);
  const busy = saveMut.isPending || discardMut.isPending || regenMut.isPending || invoiceMut.isPending || decideMut.isPending;
  const error = [saveMut, discardMut, regenMut, invoiceMut].find((m) => m.isError)?.error;

  const details = ticket.analysis?.details ?? null;
  const requests = details?.requests ?? [];
  const missing = details?.missingInfo ?? [];
  const language = languageName(details?.guestLanguage, loc);
  const dirty = text.trim() !== draft.text.trim();
  const save = () => {
    if (dirty && text.trim() && draft.editable) saveMut.mutate(text);
  };
  const regenerate = () => {
    if (draft.edited || dirty) {
      if (!window.confirm(t('draft.regenerateConfirm'))) return;
    }
    regenMut.mutate();
  };
  const setFiles = (next: PuzzelAttachmentMeta[]) => {
    queryClient.setQueryData<PuzzelTicketDetail>(detailKey, (prev) =>
      prev?.draft ? { ...prev, draft: { ...prev.draft, attachments: next } } : prev,
    );
    refresh();
  };

  // --- Steps -----------------------------------------------------------------
  const pdfs = draft.attachments.filter((a) => a.mimeType === 'application/pdf');

  let requestStep: { tone: StepTone; text: string };
  if (draft.kind === 'decline') requestStep = { tone: 'none', text: t('draft.noInvoiceTopic') };
  else if (missing.length && draft.kind === 'ask_for_details') requestStep = { tone: 'warn', text: t('draft.requestAsks', { items: missing.join(', ') }) };
  else if (missing.length) requestStep = { tone: 'warn', text: t('draft.requestMissing', { items: missing.join(', ') }) };
  // A later search found the reservation, but this text was changed by hand and stays.
  else if (draft.kind === 'ask_for_details' && details?.replyBasis !== undefined) requestStep = { tone: 'warn', text: t('draft.asksNeedlessly') };
  else if (requests.length) requestStep = { tone: 'ok', text: requests.map((r) => r.label || t(`invoiceAction.${r.action}`)).join(' · ') };
  else requestStep = { tone: 'ok', text: details?.issueLabel || '–' };

  let reservationStep: { tone: StepTone; text: string };
  const found = draft.reservations ?? [];
  const results = details?.reservationSearch?.results ?? [];
  if (!requests.length) reservationStep = { tone: 'none', text: t('draft.reservationNone') };
  else if (found.length && !results.length) {
    const text = found.map((f) => t('lookup.found', { label: f.label })).join('\n');
    reservationStep = senderInDoubt(details) ? { tone: 'warn', text: `${text} – ${t('draft.checkSender')}` } : { tone: 'ok', text };
  }
  else {
    // The search in the stored reservations where it ran, else how well the details should find it.
    const hidden = ticket.reservationSearch?.detailsHidden ?? true;
    const per = requests.map((r, i) => {
      const result = results.find((x) => x.requestIndex === i);
      if (result && result.status !== 'skipped') {
        const doubt = result.status === 'found' && result.sender?.fits === false;
        const verdict = searchVerdict(result, hidden, t);
        return { ok: result.status === 'found' && !doubt, text: doubt ? `${verdict} – ${t('draft.checkSender')}` : verdict };
      }
      return { ok: !!r.lookup?.enough, text: lookupVerdict(r, t).text };
    });
    reservationStep = {
      tone: per.every((p) => p.ok) ? 'ok' : 'warn',
      text: requests.length > 1 ? per.map((p, i) => `${i + 1}. ${p.text}`).join('\n') : per[0].text,
    };
  }

  // One click where the search was sure; otherwise the card with the reservations is where a person decides.
  const rights = ticket.reservationSearch;
  const ready = readyToConfirm(details);
  const undecided = results.filter((r) => !r.confirmed && r.status !== 'skipped');
  let reservationAction: React.ReactNode = null;
  if (rights?.canDecide && undecided.length) {
    if (ready.length === undecided.length) {
      reservationAction = (
        <button
          type="button"
          className={PRIMARY_BTN}
          // Not while saving: leaving the text field saves it, and the same click must still count.
          disabled={busy && !saveMut.isPending}
          onClick={() => decideMut.mutate({ confirm: ready.map((r) => ({ requestIndex: r.requestIndex, reservationId: r.match!.reservationId })) })}
        >
          {decideMut.isPending
            ? t('decide.confirming')
            : ready.length > 1
              ? t('decide.confirmAll', { count: ready.length })
              : t(confirmingFetches(ticket) ? 'decide.confirmFetch' : 'decide.confirm')}
        </button>
      );
    } else {
      const choose = undecided.some((r) => r.status !== 'not_found');
      reservationAction = (
        <button type="button" className={LINK_BTN} onClick={() => document.getElementById(RESERVATION_CARD_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
          {t(choose ? 'decide.choose' : 'decide.enterNumber')}
        </button>
      );
    }
  }
  // Before the confirmation, and without EMMA, there is nothing to fetch.
  const canFetch = draft.invoiceStep === 'FAILED' || (draft.invoiceStep === 'TODO' && !!rights?.fetchesInvoices && !undecided.length);

  let invoiceStep: { tone: StepTone; text: string };
  if (draft.invoiceStep === 'NOT_NEEDED') invoiceStep = { tone: 'none', text: t('draft.invoiceNotNeeded') };
  else if (pdfs.length) invoiceStep = { tone: 'ok', text: t('draft.invoiceAttached', { names: pdfs.map((p) => p.fileName).join(', ') }) };
  else if (draft.invoiceStep === 'RUNNING') invoiceStep = { tone: 'busy', text: t('draft.invoiceRunning') };
  else if (draft.invoiceStep === 'FAILED') invoiceStep = { tone: 'fail', text: draft.invoiceNote || t('draft.state.invoice_failed') };
  else invoiceStep = { tone: 'warn', text: draft.invoiceNote || t('draft.state.needs_invoice') };

  // --- Finished drafts: short and read-only ------------------------------------
  if (!draft.editable) {
    let info: string;
    if (draft.state === 'sent') info = t('draft.sentBy', { name: draft.sent?.byName ?? '–', time: formatDateTimeCompact(draft.sent?.finishedAt ?? null, loc) });
    else if (draft.state === 'sending') info = t('draft.sendingInfo');
    else if (draft.state === 'send_unclear') info = t('draft.unclearInfo');
    else if (draft.state === 'discarded') info = t('draft.discardedBy', { name: draft.closedByName ?? '–', time: formatDateTimeCompact(draft.closedAt, loc) });
    else info = t('draft.supersededInfo');
    const canRedo = (draft.state === 'discarded' || draft.state === 'superseded') && canSend;
    return (
      <section id="puzzel-draft" className="overflow-hidden rounded-lg border border-sidebar-border">
        <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
          <span className="flex items-center gap-2">
            <span className="font-medium text-slate-100">{t('draft.title')}</span>
            <DraftStateChip state={draft.state} />
          </span>
          <span className="flex items-center gap-3">
            <button type="button" className={LINK_BTN} onClick={() => setShowText((v) => !v)}>
              {showText ? t('draft.hideText') : t('draft.showText')}
            </button>
            {canRedo && (
              <button type="button" className={LINK_BTN} disabled={busy} onClick={regenerate}>
                {regenMut.isPending ? t('draft.regenerating') : t('draft.regenerate')}
              </button>
            )}
          </span>
        </header>
        <p className="border-t border-sidebar-border px-4 py-2 text-xs text-sidebar-muted">{info}</p>
        {showText && (
          <div className="whitespace-pre-wrap break-words border-t border-sidebar-border px-4 py-3 text-sm leading-relaxed text-slate-300">{draft.text}</div>
        )}
        {error ? <p className="border-t border-sidebar-border px-4 py-2 text-xs text-[#E08A8A]">{apiErrorText(error, t('actionFailed'))}</p> : null}
      </section>
    );
  }

  // --- Open draft: check, adjust, send --------------------------------------
  return (
    <section id="puzzel-draft" className="overflow-hidden rounded-lg border border-[#2C4767] bg-[#141E2D]">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-sidebar-border px-4 py-2.5 text-sm">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-slate-100">{t('draft.title')}</span>
          <DraftStateChip state={draft.state} />
          <span className="text-xs text-sidebar-muted">
            {t(`draft.kind.${draft.kind}`)}
            {language ? ` · ${language}` : ''}
          </span>
        </span>
        <span className="text-xs text-sidebar-muted">{t('detail.replyNote')}</span>
      </header>

      {draft.state === 'outdated' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warning/30 bg-warning/10 px-4 py-2 text-sm text-[#F3D19B]">
          <span>{t('draft.outdatedHint')}</span>
          {canSend && (
            <button type="button" className={LINK_BTN} disabled={busy} onClick={regenerate}>
              {regenMut.isPending ? t('draft.regenerating') : t('draft.regenerate')}
            </button>
          )}
        </div>
      )}
      {draft.state === 'send_failed' && draft.sent?.error && (
        <p className="border-b border-danger/30 bg-danger/10 px-4 py-2 text-sm text-[#F0A3A3]">{draft.sent.error}</p>
      )}

      <ol className="divide-y divide-sidebar-border/60 border-b border-sidebar-border">
        <Step tone={requestStep.tone} title={t('draft.step.request')} text={requestStep.text} />
        <Step tone={reservationStep.tone} title={t('draft.step.reservation')} text={reservationStep.text} action={reservationAction} below={ready.length > 0 && ready.length === undecided.length} />
        {decideMut.error != null && (
          <li className="px-4 pb-2">
            <DecisionError error={decideMut.error} />
          </li>
        )}
        <Step
          tone={invoiceStep.tone}
          title={t('draft.step.invoice')}
          text={invoiceStep.text}
          note={pdfs.length ? draft.invoiceNote : null}
          action={
            canSend ? (
              <span className="inline-flex flex-wrap gap-x-4">
                {canFetch && !pdfs.length && (
                  <button type="button" className={LINK_BTN} disabled={busy} onClick={() => invoiceMut.mutate()}>
                    {invoiceMut.isPending ? t('draft.invoiceRunning') : t(draft.invoiceStep === 'FAILED' ? 'draft.retryInvoice' : 'decide.fetchInvoice')}
                  </button>
                )}
                <Link href={`/r/puzzle/${encodeURIComponent(ticket.id)}/rechnung`} className={LINK_BTN}>
                  {t('editor.open')}
                </Link>
              </span>
            ) : null
          }
        />
        <Step
          tone={canSend ? 'none' : 'warn'}
          title={t('draft.step.review')}
          text={canSend ? t('draft.reviewHint', { name: ticket.permissions.signatureName || '–' }) : t('draft.cannotSend')}
        />
      </ol>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        readOnly={!canSend}
        aria-label={t('draft.title')}
        rows={Math.min(18, Math.max(7, text.split('\n').length + 1))}
        className="block w-full resize-y bg-transparent px-4 py-3 text-sm leading-relaxed text-slate-100 focus:outline-none"
      />
      <p className="px-4 pb-2 text-xs text-sidebar-muted">
        {saveMut.isPending
          ? t('draft.saving')
          : draft.edited && draft.editedByName
            ? t('draft.editedBy', { name: draft.editedByName, time: formatDateTimeCompact(draft.editedAt, loc) })
            : t('draft.aiWritten')}
      </p>

      {(canSend || draft.attachments.length > 0) && (
        <div className="border-t border-sidebar-border px-4 py-2">
          <AttachmentPicker
            ticketId={ticket.id}
            items={draft.attachments}
            onChange={setFiles}
            loc={loc}
            disabled={!canSend || actionBusy}
            toDraft
          />
        </div>
      )}

      {error ? <p className="border-t border-sidebar-border px-4 py-2 text-xs text-[#E08A8A]">{apiErrorText(error, t('actionFailed'))}</p> : null}

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-sidebar-border px-4 py-2.5">
        <span className="flex flex-wrap items-center gap-4">
          {canSend && (
            <>
              <button type="button" className={LINK_BTN} disabled={busy} onClick={regenerate}>
                {regenMut.isPending ? t('draft.regenerating') : t('draft.regenerate')}
              </button>
              {(draft.edited || dirty) && (
                <button
                  type="button"
                  className={LINK_BTN}
                  disabled={busy}
                  onClick={() => {
                    setText(draft.aiText);
                    saveMut.mutate(draft.aiText);
                  }}
                >
                  {t('draft.resetText')}
                </button>
              )}
              <button
                type="button"
                className={LINK_BTN}
                disabled={busy}
                onClick={() => {
                  if (window.confirm(t('draft.discardConfirm'))) discardMut.mutate();
                }}
              >
                {t('draft.discard')}
              </button>
            </>
          )}
        </span>
        <span className="flex items-center gap-2">
          <CopyButton text={text} />
          {canSend && (
            <button
              type="button"
              className={PRIMARY_BTN}
              disabled={busy || actionBusy || !text.trim()}
              onClick={() => {
                // The text says the invoice is attached; don't let that go out without it by accident.
                if (draft.invoiceStep !== 'NOT_NEEDED' && !pdfs.length && !window.confirm(t('draft.noInvoiceConfirm'))) return;
                setSending(true);
              }}
            >
              {t('draft.sendChecked')}
            </button>
          )}
        </span>
      </footer>

      {sending && (
        <ReplySendDialog
          ticket={ticket}
          text={text}
          attachments={draft.attachments}
          draftId={draft.id}
          loc={loc}
          onClose={() => setSending(false)}
          onSent={() => {
            setSending(false);
            refresh();
          }}
        />
      )}
    </section>
  );
}

/** below: a button gets its own line, a link stays in the text. note: something to look at, although the step is done. */
function Step({ tone, title, text, note, action, below }: { tone: StepTone; title: string; text: string; note?: string | null; action?: React.ReactNode; below?: boolean }) {
  return (
    <li className="grid grid-cols-[1.25rem_7.5rem_minmax(0,1fr)] items-start gap-x-2 px-4 py-2 text-sm">
      <StepIcon tone={tone} />
      <span className="text-sidebar-muted">{title}</span>
      <span className="min-w-0 text-slate-200">
        <span className={clsx('whitespace-pre-line', tone === 'warn' && 'text-[#F3D19B]', tone === 'fail' && 'text-[#F0A3A3]')}>{text}</span>
        {note && <span className="block text-[#F3D19B]">{note}</span>}
        {/* A space instead of a margin, so a link that wraps starts at the left edge. */}
        {action && !below && !note && '\u2002'}
        {action && <span className={below ? 'mb-1 mt-2 block' : note ? 'block' : undefined}>{action}</span>}
      </span>
    </li>
  );
}

function StepIcon({ tone }: { tone: StepTone }) {
  const common = 'mt-0.5 h-4 w-4';
  if (tone === 'ok')
    return (
      <svg viewBox="0 0 24 24" className={clsx(common, 'text-[#5DCAA5]')} fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden>
        <path d="M5 12l5 5L19 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (tone === 'warn')
    return (
      <svg viewBox="0 0 24 24" className={clsx(common, 'text-[#F3D19B]')} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
        <path d="M12 8v5M12 16.5v.5" strokeLinecap="round" />
        <circle cx="12" cy="12" r="9" />
      </svg>
    );
  if (tone === 'fail')
    return (
      <svg viewBox="0 0 24 24" className={clsx(common, 'text-[#F0A3A3]')} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
        <path d="M8 8l8 8M16 8l-8 8" strokeLinecap="round" />
        <circle cx="12" cy="12" r="9" />
      </svg>
    );
  if (tone === 'busy')
    return (
      <svg viewBox="0 0 24 24" className={clsx(common, 'animate-spin text-slate-300')} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
        <path d="M12 3a9 9 0 1 0 9 9" strokeLinecap="round" />
      </svg>
    );
  return <span className="mt-2 block h-0.5 w-3 rounded bg-white/25" aria-hidden />;
}

function CopyButton({ text }: { text: string }) {
  const t = useTranslations('puzzle');
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={BTN}
      disabled={!text.trim()}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? t('detail.copied') : t('detail.copy')}
    </button>
  );
}
