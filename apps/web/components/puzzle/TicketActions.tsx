'use client';

/**
 * Assign and status change for one Puzzel ticket, and what the reply on the
 * check page needs: its recipients and files. The API queues each request and
 * carries it out in Puzzel; the panel shows the queue's state.
 */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import {
  ATTACHMENT_ACCEPT,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  SETTABLE_STATUSES,
  apiErrorText,
  formatBytes,
  formatDateTimeShort,
  isActionBusy,
  newDedupeKey,
  type PuzzelAction,
  type PuzzelAttachmentMeta,
  type PuzzelSettableStatus,
  type PuzzelTicketDetail,
} from '@/lib/puzzel';
import { statusByHand } from '@/lib/puzzel-review';
import { SideCard } from '@/components/puzzle/TicketSidebar';
import { BTN, Spinner, leaveAfterClick } from '@/components/puzzle/ui';

const isSettable = (s: string): s is PuzzelSettableStatus => (SETTABLE_STATUSES as readonly string[]).includes(s);

/** Check page: the ticket's status in Puzzel, to change without sending anything. */
export function StatusControl({
  ticket,
  picked,
  onPick,
  onChanged,
}: {
  ticket: PuzzelTicketDetail;
  /** Chosen, but not yet the ticket's status. The page must not send meanwhile. */
  picked: PuzzelSettableStatus | null;
  onPick: (status: PuzzelSettableStatus | null) => void;
  onChanged: (status: PuzzelSettableStatus) => void;
}) {
  const t = useTranslations('puzzle.actions');
  const tp = useTranslations('puzzle');
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: (status: PuzzelSettableStatus) =>
      api<PuzzelAction>(`/puzzle/tickets/${encodeURIComponent(ticket.id)}/status`, {
        method: 'POST',
        body: JSON.stringify({ status, seenStatus: ticket.status, dedupeKey: newDedupeKey() }),
      }),
    onSuccess: (_, status) => {
      onChanged(status);
      return queryClient.invalidateQueries({ queryKey: ['puzzle', 'ticket', ticket.id] });
    },
  });
  const changing = change.isPending || statusByHand(ticket) === 'running';
  const busy = changing || ticket.actions.some(isActionBusy);
  const canChange = ticket.permissions.enabled && ticket.permissions.canAct && isSettable(ticket.status);
  const apply = () => {
    if (picked && !busy) change.mutate(picked);
  };
  return (
    <div className="flex shrink-0 items-center gap-2.5 px-4 text-sm max-sm:py-2 md:px-5">
      <span className="text-sidebar-muted">{tp('review.status')}</span>
      {canChange ? (
        <select
          value={picked ?? ticket.status}
          disabled={busy}
          aria-label={t('statusLabel')}
          onChange={(e) => {
            const next = e.target.value as PuzzelSettableStatus;
            onPick(next === ticket.status ? null : next);
          }}
          // It keeps the focus: Enter right after choosing means this status, never the reply.
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !picked) return;
            e.preventDefault();
            apply();
            e.currentTarget.blur();
          }}
          className={`${APP_DARK_INPUT} cursor-pointer px-2 py-1 text-sm`}
        >
          {SETTABLE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {tp(`status.${s}`)}
            </option>
          ))}
        </select>
      ) : (
        <span className="text-slate-100">{tp(`status.${ticket.status}`)}</span>
      )}
      {changing ? (
        <Spinner className="h-4 w-4 text-slate-300" />
      ) : (
        canChange &&
        picked && (
          <button type="button" className={clsx(BTN, '!px-2.5 !py-1')} disabled={busy} onClick={(e) => (leaveAfterClick(e), apply())}>
            {t('statusApply')}
          </button>
        )
      )}
      {change.isError && <span className="text-xs text-[#E08A8A]">{apiErrorText(change.error, tp('actionFailed'))}</span>}
    </div>
  );
}

/** Ticket view: the "In Puzzel" section of the sidebar. */
export function TicketActionPanel({ ticket, loc }: { ticket: PuzzelTicketDetail; loc: string }) {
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

  return (
    <SideCard title={t('section')}>
      {!enabled ? (
        <p className="text-sidebar-muted">{tp('sendingOff')}</p>
      ) : !canAct ? (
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
            <label className="sr-only" htmlFor="puzzel-status">
              {t('statusLabel')}
            </label>
            <select
              id="puzzel-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as PuzzelSettableStatus)}
              disabled={busy}
              className={`${APP_DARK_INPUT} min-w-0 flex-1 basis-32 cursor-pointer px-2 py-1.5 text-sm`}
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
    </SideCard>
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
    if (a.payload?.forward === true) return t('type.FORWARD', { to: Array.isArray(a.payload.to) ? a.payload.to.join(', ') : '', status: statusText });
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
  const lastReply = ticket.actions.find((a) => a.type === 'REPLY' && a.payload?.forward !== true);
  const r = lastReply?.status === 'FAILED' ? lastReply.result : null;
  if (r?.recipientMismatch && Array.isArray(r.puzzelTo) && !(Array.isArray(r.puzzelBcc) && r.puzzelBcc.length)) {
    return { to: r.puzzelTo.map(String), cc: Array.isArray(r.puzzelCc) ? r.puzzelCc.map(String) : [], fromPuzzel: true };
  }
  const lastInbound = [...ticket.messages]
    .filter((m) => m.direction === 'INBOUND' && m.fromAddress)
    .sort((a, b) => b.puzzelEmailId - a.puzzelEmailId)[0];
  return { to: lastInbound?.fromAddress ? [lastInbound.fromAddress.toLowerCase()] : [], cc: [], fromPuzzel: false };
}

/** The one line under a file: who the invoice is made out to now. */
function FileDetail({ file, loc }: { file: PuzzelAttachmentMeta; loc: string }) {
  const t = useTranslations('puzzle');
  const on = file.invoice;
  if (!on) {
    return (
      <span className="block text-xs text-sidebar-muted">
        {formatBytes(file.size, loc)}
        {file.source === 'INVOICE' && ` · ${t('actions.attachments.fromInvoiceStep')}`}
      </span>
    );
  }
  return (
    <span className="block truncate text-xs text-sidebar-muted">
      {on.name && (
        <>
          {t('review.madeOutTo')} <span className={on.before ? 'text-[#8FD9BE]' : 'text-slate-300'}>{on.name}</span>
          {' · '}
        </>
      )}
      {t(on.before ? 'review.adjusted' : on.name ? 'review.asInEmma' : 'review.unchanged')}
    </span>
  );
}

/** The files of a reply: uploads right away, shows the list, removes again. What is in them, the preview shows. */
export function AttachmentPicker({
  ticketId,
  items,
  onChange,
  loc,
  disabled,
  toDraft,
  onShow,
}: {
  ticketId: string;
  items: PuzzelAttachmentMeta[];
  onChange: (next: PuzzelAttachmentMeta[]) => void;
  loc: string;
  disabled?: boolean;
  /** Files belong to the ticket's prepared reply (kept until it is sent). */
  toDraft?: boolean;
  /** Show a file in the preview. */
  onShow: (id: string) => void;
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

  const remove = async (item: PuzzelAttachmentMeta) => {
    setError(null);
    setBusy(true);
    try {
      // First on the server: the list is read again right after, and would bring the file back.
      await api(`/puzzle/attachments/${encodeURIComponent(item.id)}`, { method: 'DELETE' }).catch((e) => {
        if (!/"statusCode":\s*404/.test(String(e))) throw e;
      });
      onChange(current.current.filter((a) => a.id !== item.id));
    } catch (e) {
      setError(`${item.fileName}: ${apiErrorText(e, tp('actionFailed'))}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5">
      {items.length > 0 && (
        <ul className="space-y-1">
          {items.map((a) => (
            <li key={a.id} className="flex items-start gap-2 text-sm">
              <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0 text-sidebar-muted" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M21 12.5l-8.5 8.5a5 5 0 0 1-7-7L14 5.5a3.5 3.5 0 0 1 5 5L10.5 19a2 2 0 0 1-3-3L15 8.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {/* On a narrow screen the links go below the name. */}
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
                <span className="min-w-[10rem] flex-1">
                  <button type="button" className="block max-w-full truncate text-left text-slate-100 hover:underline" title={a.fileName} onClick={(e) => (leaveAfterClick(e), onShow(a.id))}>
                    {a.fileName}
                  </button>
                  {/* A long list keeps to one line each, so the text below stays near. */}
                  {items.length < 5 && <FileDetail file={a} loc={loc} />}
                  {/* Always: the preview shows only one of the files. */}
                  {a.invoice?.hint && <span className="block text-xs text-[#F3D19B]">{a.invoice.hint}</span>}
                </span>
                <button
                  type="button"
                  className="shrink-0 text-xs text-[#85B7EB] hover:underline disabled:opacity-50"
                  disabled={disabled || busy}
                  onClick={() => void remove(a)}
                >
                  {t('remove')}
                </button>
              </span>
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
        onClick={(e) => {
          leaveAfterClick(e);
          inputRef.current?.click();
        }}
      >
        {busy ? t('uploading') : t('add')}
      </button>
      <span className="ml-2 text-xs text-sidebar-muted">{t('hint')}</span>
      {error && <p className="text-xs text-[#E08A8A]">{error}</p>}
    </div>
  );
}
