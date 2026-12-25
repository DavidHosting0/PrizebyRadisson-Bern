'use client';

/**
 * Assign, status change and reply for one Puzzel ticket. The API queues each
 * request and carries it out in Puzzel; this panel shows the queue's state.
 */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import {
  ATTACHMENT_ACCEPT,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  SETTABLE_STATUSES,
  apiErrorText,
  formatBytes,
  formatDateTimeShort,
  isActionBusy,
  mentionsAttachment,
  newDedupeKey,
  senderInDoubt,
  type PuzzelAction,
  type PuzzelAttachmentMeta,
  type PuzzelSettableStatus,
  type PuzzelTicketDetail,
} from '@/lib/puzzel';
import { attachmentBlob } from '@/lib/puzzel-invoice';

const BTN =
  'inline-flex items-center justify-center rounded-btn border border-sidebar-border px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50';
const PRIMARY_BTN =
  'inline-flex items-center justify-center rounded-btn bg-action px-3 py-1.5 text-sm font-medium text-white hover:bg-action/90 disabled:cursor-not-allowed disabled:opacity-50';

const isSettable = (s: string): s is PuzzelSettableStatus => (SETTABLE_STATUSES as readonly string[]).includes(s);

/** Ticket view: the "In Puzzel" section of the sidebar. */
export function TicketActionPanel({
  ticket,
  loc,
  onReply,
}: {
  ticket: PuzzelTicketDetail;
  loc: string;
  onReply: () => void;
}) {
  const t = useTranslations('puzzle.actions');
  const tp = useTranslations('puzzle');
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<PuzzelSettableStatus | ''>(isSettable(ticket.status) ? ticket.status : '');
  useEffect(() => setStatus(isSettable(ticket.status) ? ticket.status : ''), [ticket.status]);

  const busy = ticket.actions.some(isActionBusy);
  const changeable = isSettable(ticket.status);
  const detailKey = ['puzzle', 'ticket', ticket.id];

  const request = useMutation({
    mutationFn: (req: { path: string; body: Record<string, unknown> }) =>
      api<PuzzelAction>(`/puzzle/tickets/${encodeURIComponent(ticket.id)}/${req.path}`, {
        method: 'POST',
        body: JSON.stringify({ ...req.body, dedupeKey: newDedupeKey() }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: detailKey }),
  });

  const { enabled, canAct } = ticket.permissions;
  if (!enabled) return null;

  return (
    <section className="rounded-lg border border-sidebar-border bg-[#1A2332] px-4 pb-4 pt-3">
      <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">{t('section')}</h3>
      {!canAct ? (
        <p className="text-sidebar-muted">{t('notAllowed')}</p>
      ) : !changeable ? (
        <p className="text-sidebar-muted">{t('notChangeable')}</p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={BTN}
              disabled={busy || request.isPending}
              onClick={() => request.mutate({ path: 'assign-to-me', body: {} })}
            >
              {t('assign')}
            </button>
            <button type="button" className={BTN} disabled={busy} onClick={onReply}>
              {t('reply')}
            </button>
          </div>
          <div className="flex gap-2">
            <label className="sr-only" htmlFor="puzzel-status">
              {t('statusLabel')}
            </label>
            <select
              id="puzzel-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as PuzzelSettableStatus)}
              disabled={busy}
              className={`${APP_DARK_INPUT} min-w-0 flex-1 cursor-pointer px-2 py-1.5 text-sm`}
            >
              {SETTABLE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {tp(`status.${s}`)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={BTN}
              disabled={busy || request.isPending || !status || status === ticket.status}
              onClick={() => request.mutate({ path: 'status', body: { status, seenStatus: ticket.status } })}
            >
              {t('statusApply')}
            </button>
          </div>
          {request.isError && <p className="text-[#E08A8A]">{apiErrorText(request.error, tp('actionFailed'))}</p>}
        </div>
      )}
      <ActionHistory actions={ticket.actions} loc={loc} />
    </section>
  );
}

function ActionHistory({ actions, loc }: { actions: PuzzelAction[]; loc: string }) {
  const t = useTranslations('puzzle.actions');
  const tp = useTranslations('puzzle');
  const shown = actions.slice(0, 5);
  if (!shown.length) return null;
  const label = (a: PuzzelAction) => {
    if (a.type === 'ASSIGN') return t('type.ASSIGN');
    const target = String((a.type === 'STATUS' ? a.payload?.status : a.payload?.newStatus) ?? '');
    const statusText = isSettable(target) ? tp(`status.${target}`) : target;
    if (a.type === 'STATUS') return t('type.STATUS', { status: statusText });
    const files = Array.isArray(a.payload?.attachmentIds) ? a.payload.attachmentIds.length : 0;
    const reply = t('type.REPLY', { status: statusText });
    return files ? `${reply} · ${t('attachments.count', { count: files })}` : reply;
  };
  return (
    <ul className="mt-3 space-y-2 border-t border-sidebar-border pt-3">
      {shown.map((a) => (
        <li key={a.id} className="text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-slate-200">{label(a)}</span>
            <span
              className={clsx(
                'shrink-0',
                a.status === 'SUCCEEDED' && 'text-[#8FD3A8]',
                a.status === 'FAILED' && 'text-[#E08A8A]',
                a.status === 'UNKNOWN' && 'text-[#F3D19B]',
                isActionBusy(a) && 'text-sidebar-muted',
              )}
            >
              {t(`state.${a.status}`)}
            </span>
          </div>
          <div className="text-sidebar-muted">
            {[a.requestedByName, formatDateTimeShort(a.createdAt, loc)].filter(Boolean).join(' · ')}
          </div>
          {a.error && <p className="mt-0.5 break-words text-sidebar-muted">{a.error}</p>}
        </li>
      ))}
    </ul>
  );
}

/**
 * Name of the app user who last took the ticket over, for "taken over by …".
 * Only while Puzzel still shows the account that action assigned.
 */
export function assignedByName(ticket: PuzzelTicketDetail): string | null {
  const last = ticket.actions.find((a) => a.type === 'ASSIGN' && a.status === 'SUCCEEDED');
  if (!last || ticket.assignedPuzzelUserId === null) return null;
  return String(last.result?.puzzelUserId ?? '') === String(ticket.assignedPuzzelUserId) ? last.requestedByName : null;
}

/**
 * Who Puzzel will answer. Puzzel fills the recipients itself; the API stops if
 * they differ from these. After such a stop, the addresses Puzzel showed are
 * used for the next try.
 */
export function replyRecipients(ticket: PuzzelTicketDetail): { to: string[]; cc: string[]; fromPuzzel: boolean } {
  const lastReply = ticket.actions.find((a) => a.type === 'REPLY');
  const r = lastReply?.status === 'FAILED' ? lastReply.result : null;
  if (r?.recipientMismatch && Array.isArray(r.puzzelTo) && !(Array.isArray(r.puzzelBcc) && r.puzzelBcc.length)) {
    return { to: r.puzzelTo.map(String), cc: Array.isArray(r.puzzelCc) ? r.puzzelCc.map(String) : [], fromPuzzel: true };
  }
  const lastInbound = [...ticket.messages]
    .filter((m) => m.direction === 'INBOUND' && m.fromAddress)
    .sort((a, b) => b.puzzelEmailId - a.puzzelEmailId)[0];
  return { to: lastInbound?.fromAddress ? [lastInbound.fromAddress.toLowerCase()] : [], cc: [], fromPuzzel: false };
}

/** Confirmation before a reply is sent in Puzzel. */
export function ReplySendDialog({
  ticket,
  text,
  attachments,
  draftId,
  loc,
  onClose,
  onSent,
}: {
  ticket: PuzzelTicketDetail;
  text: string;
  attachments: PuzzelAttachmentMeta[];
  /** The prepared reply this text comes from; it is marked as sent by this person. */
  draftId?: string;
  loc: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const t = useTranslations('puzzle.actions');
  const tp = useTranslations('puzzle');
  const queryClient = useQueryClient();
  // One key per dialog: a second click on "send" can never queue a second email.
  const [dedupeKey] = useState(newDedupeKey);
  const [newStatus, setNewStatus] = useState<PuzzelSettableStatus>('PENDING');
  const recipients = replyRecipients(ticket);
  const seenEmailId = ticket.messages.reduce((max, m) => Math.max(max, m.puzzelEmailId), 0) || null;
  const panelRef = useRef<HTMLDivElement>(null);

  const send = useMutation({
    mutationFn: () =>
      api<PuzzelAction>(`/puzzle/tickets/${encodeURIComponent(ticket.id)}/reply`, {
        method: 'POST',
        body: JSON.stringify({
          dedupeKey,
          text,
          to: recipients.to,
          cc: recipients.cc,
          newStatus,
          seenStatus: ticket.status,
          seenEmailId,
          attachmentIds: attachments.map((a) => a.id),
          ...(draftId ? { draftId } : {}),
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'ticket', ticket.id] });
      onSent();
    },
  });

  useEffect(() => {
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !send.isPending) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, send.isPending]);

  // Files (above all invoices) must not go to someone who only knows a guest's name.
  const checkRecipient = attachments.length > 0 && recipients.to.length > 0 && senderInDoubt(ticket.analysis?.details);
  const [recipientChecked, setRecipientChecked] = useState(false);
  const blocked = !recipients.to.length || ticket.messagesStale || !text.trim() || (checkRecipient && !recipientChecked);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="puzzel-send-title"
        className={`${APP_DARK_CARD} flex max-h-[90vh] w-full max-w-xl flex-col shadow-lift focus:outline-none`}
      >
        <div className="border-b border-sidebar-border/60 px-5 py-4">
          <h2 id="puzzel-send-title" className="text-base font-semibold text-white">
            {t('dialog.title')}
          </h2>
          <p className="mt-1 text-sm text-sidebar-muted">#{ticket.reference} · {ticket.subject}</p>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4 text-sm">
          <Row label={t('dialog.to')}>{recipients.to.join(', ') || '–'}</Row>
          <Row label={t('dialog.cc')}>{recipients.cc.join(', ') || '–'}</Row>
          <Row label={t('attachments.label')}>
            {attachments.length
              ? attachments.map((a) => `${a.fileName} (${formatBytes(a.size, loc)})`).join(', ')
              : '–'}
          </Row>
          <p className="text-xs text-sidebar-muted">
            {recipients.fromPuzzel ? t('dialog.recipientsFromPuzzel') : t('dialog.recipientsNote')}
          </p>
          <Row label={t('dialog.statusAfter')}>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as PuzzelSettableStatus)}
              className={`${APP_DARK_INPUT} w-full cursor-pointer px-2 py-1.5 text-sm`}
            >
              {SETTABLE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {tp(`status.${s}`)}
                </option>
              ))}
            </select>
          </Row>
          <div>
            <p className="mb-1 text-sidebar-muted">{t('dialog.text')}</p>
            <div className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded border border-sidebar-border bg-[#161f2c] px-3 py-2 leading-relaxed text-slate-200">
              {text.trim()}
            </div>
            <p className="mt-1 text-xs text-sidebar-muted">
              {ticket.permissions.signatureName
                ? t('signedAs', { name: ticket.permissions.signatureName })
                : t('dialog.puzzelAdds')}
            </p>
          </div>
          {!recipients.to.length && <p className="text-[#E08A8A]">{t('dialog.noRecipient')}</p>}
          {ticket.messagesStale && <p className="text-[#F3D19B]">{t('dialog.stale')}</p>}
          {!attachments.length && mentionsAttachment(text) && (
            <p className="text-[#F3D19B]">{t('attachments.mentionedButMissing')}</p>
          )}
          {checkRecipient && (
            <div className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-[#F3D19B]">
              <p>{t('dialog.senderDoubt')}</p>
              <label className="mt-2 flex cursor-pointer items-start gap-2 text-slate-100">
                <input type="checkbox" className="mt-0.5" checked={recipientChecked} onChange={(e) => setRecipientChecked(e.target.checked)} />
                <span className="min-w-0 break-words">{t('dialog.senderChecked', { address: recipients.to.join(', ') })}</span>
              </label>
            </div>
          )}
          {send.isError && <p className="text-[#E08A8A]">{apiErrorText(send.error, tp('actionFailed'))}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-sidebar-border/60 px-5 py-3">
          <button type="button" className={BTN} disabled={send.isPending} onClick={onClose}>
            {t('dialog.cancel')}
          </button>
          <button type="button" className={PRIMARY_BTN} disabled={blocked || send.isPending} onClick={() => send.mutate()}>
            {send.isPending ? t('dialog.sending') : t('dialog.send')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** "Attach file" in the reply editor: uploads right away, shows the list, removes again. */
export function AttachmentPicker({
  ticketId,
  items,
  onChange,
  loc,
  disabled,
  toDraft,
}: {
  ticketId: string;
  items: PuzzelAttachmentMeta[];
  onChange: (next: PuzzelAttachmentMeta[]) => void;
  loc: string;
  disabled?: boolean;
  /** Files belong to the ticket's prepared reply (kept until it is sent). */
  toDraft?: boolean;
}) {
  const t = useTranslations('puzzle.actions.attachments');
  const tp = useTranslations('puzzle');
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The latest list, also inside the upload loop.
  const current = useRef(items);
  current.current = items;

  const upload = async (files: File[]) => {
    setError(null);
    const room = MAX_ATTACHMENTS - current.current.length;
    if (files.length > room) setError(t('tooMany', { max: MAX_ATTACHMENTS }));
    setBusy(true);
    try {
      for (const file of files.slice(0, Math.max(0, room))) {
        if (file.size > MAX_ATTACHMENT_BYTES) {
          setError(t('tooBig', { name: file.name }));
          continue;
        }
        const body = new FormData();
        body.append('file', file, file.name);
        try {
          const saved = await api<PuzzelAttachmentMeta>(`/puzzle/tickets/${encodeURIComponent(ticketId)}/attachments${toDraft ? '?draft=1' : ''}`, {
            method: 'POST',
            body,
          });
          onChange([...current.current, saved]);
        } catch (e) {
          setError(`${file.name}: ${apiErrorText(e, tp('actionFailed'))}`);
        }
      }
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const view = async (item: PuzzelAttachmentMeta) => {
    setError(null);
    // Opened before the file is there, or the browser takes it for a pop-up.
    const tab = window.open('', '_blank');
    try {
      const url = URL.createObjectURL(await attachmentBlob(item.id));
      if (tab) tab.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      tab?.close();
      setError(apiErrorText(e, tp('actionFailed')));
    }
  };

  const remove = async (item: PuzzelAttachmentMeta) => {
    setError(null);
    onChange(current.current.filter((a) => a.id !== item.id));
    await api(`/puzzle/attachments/${encodeURIComponent(item.id)}`, { method: 'DELETE' }).catch(() => undefined);
  };

  return (
    <div className="space-y-1.5">
      {items.length > 0 && (
        <ul className="space-y-1">
          {items.map((a) => (
            <li key={a.id} className="flex items-center gap-2 text-sm">
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-sidebar-muted" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M21 12.5l-8.5 8.5a5 5 0 0 1-7-7L14 5.5a3.5 3.5 0 0 1 5 5L10.5 19a2 2 0 0 1-3-3L15 8.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="min-w-0 truncate text-slate-200" title={a.fileName}>
                {a.fileName}
              </span>
              <span className="shrink-0 text-xs text-sidebar-muted">
                {formatBytes(a.size, loc)}
                {a.source === 'INVOICE' && ` · ${t('fromInvoiceStep')}`}
              </span>
              <button type="button" className="shrink-0 text-xs text-[#85B7EB] hover:underline" onClick={() => void view(a)}>
                {t('view')}
              </button>
              {toDraft && !disabled && a.mimeType === 'application/pdf' && (
                <Link href={`/r/puzzle/${encodeURIComponent(ticketId)}/rechnung?datei=${encodeURIComponent(a.fileName)}`} className="shrink-0 text-xs text-[#85B7EB] hover:underline">
                  {t('adjust')}
                </Link>
              )}
              <button
                type="button"
                className="shrink-0 text-xs text-[#85B7EB] hover:underline disabled:opacity-50"
                disabled={disabled || busy}
                onClick={() => void remove(a)}
              >
                {t('remove')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={ATTACHMENT_ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => void upload(Array.from(e.target.files ?? []))}
      />
      <button
        type="button"
        className="text-sm text-[#85B7EB] hover:underline disabled:opacity-50 disabled:no-underline"
        disabled={disabled || busy || items.length >= MAX_ATTACHMENTS}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? t('uploading') : t('add')}
      </button>
      <span className="ml-2 text-xs text-sidebar-muted">{t('hint')}</span>
      {error && <p className="text-xs text-[#E08A8A]">{error}</p>}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-2">
      <span className="text-sidebar-muted">{label}</span>
      <span className="break-words text-slate-200">{children}</span>
    </div>
  );
}
