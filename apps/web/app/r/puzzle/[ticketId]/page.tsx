'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { intlLocale } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { useLocale } from '@/lib/locale-context';
import { AppPageChrome, AppPageBody } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { AttachmentPicker, ReplySendDialog, TicketActionPanel, assignedByName } from '@/components/puzzle/TicketActions';
import { TicketThread } from '@/components/puzzle/TicketThread';
import { RelatedCard, ReservationCard, TaskCard, TicketInfoCard } from '@/components/puzzle/TicketSidebar';
import { PreparedReply } from '@/components/puzzle/PreparedReply';
import {
  PUZZEL_LIST_URL_KEY,
  apiErrorText,
  isActionBusy,
  languageName,
  type PuzzelAttachmentMeta,
  type PuzzelOverview,
  type PuzzelTicketDetail,
} from '@/lib/puzzel';

const ACTIVE = ['OPEN', 'PENDING', 'ON_HOLD'];
const LINK_BTN = 'text-sm text-[#85B7EB] hover:underline disabled:opacity-50 disabled:no-underline';
const CHROME_BTN =
  'inline-flex items-center gap-1.5 rounded-btn border border-sidebar-border bg-transparent px-3 py-1.5 text-sm text-white hover:bg-white/10';

export default function PuzzelTicketPage() {
  const ticketId = String(useParams().ticketId ?? '');
  // From one ticket to a related one: start afresh, so no text or file of the first ends up in the second.
  return <PuzzelTicketView key={ticketId} ticketId={ticketId} />;
}

function PuzzelTicketView({ ticketId }: { ticketId: string }) {
  const t = useTranslations('puzzle');
  const { locale } = useLocale();
  const loc = intlLocale(locale);
  const queryClient = useQueryClient();

  const [backHref, setBackHref] = useState('/r/puzzle');
  useEffect(() => {
    const saved = sessionStorage.getItem(PUZZEL_LIST_URL_KEY);
    if (saved?.startsWith('/r/puzzle')) setBackHref(saved);
  }, []);

  const detailKey = ['puzzle', 'ticket', ticketId];
  const ticketQuery = useQuery({
    queryKey: detailKey,
    queryFn: () => api<PuzzelTicketDetail>(`/puzzle/tickets/${encodeURIComponent(ticketId)}`),
    enabled: Boolean(ticketId),
    // Poll quickly while an action is waiting or running in Puzzel.
    refetchInterval: (query) => (query.state.data?.actions?.some(isActionBusy) ? 2_000 : 60_000),
  });
  const overviewQuery = useQuery({
    queryKey: ['puzzle', 'overview'],
    queryFn: () => api<PuzzelOverview>('/puzzle/overview'),
  });
  const ticket = ticketQuery.data;
  const aiConfigured = overviewQuery.data?.aiConfigured ?? false;

  const refreshMut = useMutation({
    mutationFn: () => api<PuzzelTicketDetail>(`/puzzle/tickets/${encodeURIComponent(ticketId)}/refresh`, { method: 'POST' }),
    onSuccess: (next) => {
      // Keep fields the answer may lack (e.g. permissions from an older API).
      queryClient.setQueryData<PuzzelTicketDetail>(detailKey, (prev) => (prev ? { ...prev, ...next } : next));
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
    },
  });
  const [replyOpen, setReplyOpen] = useState(false);
  const [sendText, setSendText] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<PuzzelAttachmentMeta[]>([]);

  // When an action finishes, the list shows the new status too.
  const actionBusy = ticket?.actions.some(isActionBusy) ?? false;
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !actionBusy) void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
    wasBusy.current = actionBusy;
  }, [actionBusy, queryClient]);

  // Emails of closed tickets are not synced; load them once when the ticket is opened.
  const autoLoaded = useRef(false);
  useEffect(() => {
    if (ticket && !ticket.messagesLoadedAt && !autoLoaded.current) {
      autoLoaded.current = true;
      refreshMut.mutate();
    }
  }, [ticket, refreshMut]);

  // Older tickets are not analysed by the sync: do it when someone opens one,
  // once per set of emails, and only if there is no fitting analysis yet.
  const autoAnalyzeMut = useMutation({
    mutationFn: () => api(`/puzzle/tickets/${encodeURIComponent(ticketId)}/analysis?ifDue=1`, { method: 'POST' }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: detailKey });
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
    },
  });
  const analyzedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!ticket?.analysisDue || !aiConfigured || refreshMut.isPending || autoAnalyzeMut.isPending) return;
    const key = ticket.messagesLoadedAt ?? '';
    if (analyzedFor.current === key) return;
    analyzedFor.current = key;
    autoAnalyzeMut.mutate();
  }, [ticket, aiConfigured, refreshMut.isPending, autoAnalyzeMut]);

  if (ticketQuery.isError) {
    return (
      <Shell title={t('detail.title')} backHref={backHref} backLabel={t('detail.back')}>
        <p className="p-6 text-sm text-[#E08A8A]">
          {/"statusCode":\s*403/.test(String(ticketQuery.error)) ? t('detail.noAccess') : apiErrorText(ticketQuery.error, t('detail.notFound'))}
        </p>
      </Shell>
    );
  }
  if (!ticket) {
    return (
      <Shell title={t('detail.title')} backHref={backHref} backLabel={t('detail.back')}>
        <p className="p-6 text-sm text-sidebar-muted">{t('loading')}</p>
      </Shell>
    );
  }

  const details = ticket.analysis?.details ?? null;
  const messages = ticket.messages;
  const loadingEmails = refreshMut.isPending;
  const canSend = ticket.permissions.enabled && ticket.permissions.canAct && ACTIVE.concat('RESOLVED').includes(ticket.status);
  const takenOverBy = assignedByName(ticket);
  const draft = ticket.draft ?? null;
  // A legacy analysis (before prepared replies) still offers its suggestion in the manual editor.
  const legacySuggestion =
    !draft && !autoAnalyzeMut.isPending && details?.replyKind == null ? (ticket.analysis?.suggestedReply ?? null) : null;
  const openReply = () => {
    if (!draft?.editable) setReplyOpen(true);
    const target = draft?.editable ? 'puzzel-draft' : 'puzzel-reply';
    setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
  };

  return (
    <Shell
      title={ticket.subject}
      description={`#${ticket.reference} · ${t(`status.${ticket.status}`)}${ticket.team ? ` · ${ticket.team.name}` : ''}`}
      backHref={backHref}
      backLabel={t('detail.back')}
      actions={
        <a href={ticket.ticketUrl} target="_blank" rel="noopener noreferrer" className={CHROME_BTN}>
          <span className="hidden sm:inline">{t('detail.openInPuzzel')}</span>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
            <path d="M12 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6M11 13l9-9M15 4h5v5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      }
    >
      <div className="grid min-h-full lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-3 p-4 md:p-6">
          {ticket.messagesStale && !loadingEmails && (
            <Banner>
              {t('detail.staleHint')}{' '}
              <button type="button" className={LINK_BTN} onClick={() => refreshMut.mutate()}>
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
          {refreshMut.isError && <Banner tone="warn">{apiErrorText(refreshMut.error, t('actionFailed'))}</Banner>}

          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-sm font-medium text-slate-100">
              {t('detail.history')}
              <span className="ml-2 font-normal text-sidebar-muted">{t('detail.emailCount', { count: messages.length })}</span>
            </h2>
            <button type="button" className={LINK_BTN} disabled={loadingEmails} onClick={() => refreshMut.mutate()}>
              {loadingEmails ? t('detail.loadingEmails') : t('detail.reloadEmails')}
            </button>
          </div>

          {messages.length === 0 ? (
            <p className="rounded-lg border border-sidebar-border px-4 py-6 text-sm text-sidebar-muted">
              {loadingEmails ? t('detail.loadingEmails') : t('detail.noEmails')}
            </p>
          ) : (
            <TicketThread messages={messages} ticketSubject={ticket.subject} loc={loc} />
          )}

          {!draft && autoAnalyzeMut.isPending && (
            <p className="rounded-lg border border-sidebar-border px-4 py-3 text-sm text-sidebar-muted">{t('draft.preparing')}</p>
          )}
          {draft && (
            <PreparedReply
              key={`${draft.id}:${draft.updatedAt}`}
              ticket={ticket}
              draft={draft}
              canSend={canSend}
              actionBusy={actionBusy}
              loc={loc}
            />
          )}
          {(legacySuggestion || (replyOpen && !draft?.editable)) && (
            <ReplyDraft
              key={ticket.analysis?.updatedAt ?? 'empty'}
              text={legacySuggestion ?? ''}
              language={legacySuggestion ? languageName(details?.guestLanguage, loc) : null}
              onSend={canSend && !actionBusy ? setSendText : undefined}
              attachmentSlot={
                canSend ? (
                  <AttachmentPicker
                    ticketId={ticket.id}
                    items={attachments}
                    onChange={setAttachments}
                    loc={loc}
                    disabled={actionBusy}
                  />
                ) : null
              }
            />
          )}
          {sendText !== null && (
            <ReplySendDialog
              ticket={ticket}
              text={sendText}
              attachments={attachments}
              loc={loc}
              onClose={() => setSendText(null)}
              onSent={() => {
                setSendText(null);
                // The files now belong to that reply.
                setAttachments([]);
              }}
            />
          )}
        </div>

        <aside className="space-y-3 border-t border-sidebar-border bg-[#141C28] p-4 text-sm md:p-5 lg:border-l lg:border-t-0">
          <TicketActionPanel ticket={ticket} loc={loc} onReply={openReply} />
          <TaskCard
            ticket={ticket}
            aiConfigured={aiConfigured}
            analyzing={autoAnalyzeMut.isPending}
            analyzeError={autoAnalyzeMut.error}
            loc={loc}
          />
          <ReservationCard ticket={ticket} found={draft?.reservations ?? null} analyzing={autoAnalyzeMut.isPending} loc={loc} />
          <RelatedCard ticket={ticket} loc={loc} />
          <TicketInfoCard ticket={ticket} takenOverBy={takenOverBy} loc={loc} />
        </aside>
      </div>
    </Shell>
  );
}

function Shell({
  title,
  description,
  backHref,
  backLabel,
  actions,
  children,
}: {
  title: string;
  description?: string;
  backHref: string;
  backLabel: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={title}
        description={description}
        actions={
          <>
            <Link href={backHref} className={CHROME_BTN}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="hidden sm:inline">{backLabel}</span>
            </Link>
            {actions}
            <AppChromeTools />
          </>
        }
      />
      <AppPageBody>{children}</AppPageBody>
    </div>
  );
}

function ReplyDraft({
  text,
  language,
  onSend,
  attachmentSlot,
}: {
  text: string;
  language: string | null;
  onSend?: (text: string) => void;
  attachmentSlot?: React.ReactNode;
}) {
  const t = useTranslations('puzzle');
  const [value, setValue] = useState(text);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <section id="puzzel-reply" className="overflow-hidden rounded-lg border border-sidebar-border">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-sidebar-border px-4 py-2 text-sm">
        <span className="font-medium text-slate-100">{text ? t('detail.replyDraft') : t('actions.replyTitle')}</span>
        <span className="text-xs text-sidebar-muted">
          {language ? `${language} · ` : ''}
          {onSend ? t('actions.replyNoteSend') : t('detail.replyNote')}
        </span>
      </header>
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        rows={Math.min(16, Math.max(6, value.split('\n').length + 1))}
        className="block w-full resize-y bg-transparent px-4 py-3 text-sm leading-relaxed text-slate-200 focus:outline-none"
      />
      {attachmentSlot && <div className="border-t border-sidebar-border px-4 py-2">{attachmentSlot}</div>}
      <footer className="flex items-center justify-end gap-3 border-t border-sidebar-border px-4 py-2">
        {value !== text && (
          <button type="button" className={LINK_BTN} onClick={() => setValue(text)}>
            {t('detail.resetDraft')}
          </button>
        )}
        <button
          type="button"
          onClick={copy}
          disabled={!value.trim()}
          className="rounded-btn border border-sidebar-border px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:opacity-50"
        >
          {copied ? t('detail.copied') : t('detail.copy')}
        </button>
        {onSend && (
          <button
            type="button"
            onClick={() => onSend(value)}
            disabled={!value.trim()}
            className="rounded-btn bg-action px-3 py-1.5 text-sm font-medium text-white hover:bg-action/90 disabled:opacity-50"
          >
            {t('actions.sendInPuzzel')}
          </button>
        )}
      </footer>
    </section>
  );
}

function Banner({ tone = 'info', children }: { tone?: 'info' | 'warn'; children: React.ReactNode }) {
  return (
    <p
      className={clsx(
        'rounded-lg border px-4 py-2.5 text-sm',
        tone === 'warn' ? 'border-warning/30 bg-warning/10 text-[#F3D19B]' : 'border-sidebar-border bg-sidebar-hover/40 text-slate-300',
      )}
    >
      {children}
    </p>
  );
}
