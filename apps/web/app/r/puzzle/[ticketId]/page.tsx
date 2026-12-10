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
import {
  PUZZEL_LIST_URL_KEY,
  STATUS_DOT,
  apiErrorText,
  emailSrcDoc,
  formatDateTimeShort,
  isActionBusy,
  languageName,
  type PuzzelAttachmentMeta,
  type PuzzelMessage,
  type PuzzelOverview,
  type PuzzelTicketDetail,
} from '@/lib/puzzel';

const ACTIVE = ['OPEN', 'PENDING', 'ON_HOLD'];
const COLLAPSE_CHARS = 1500;
const LINK_BTN = 'text-sm text-[#85B7EB] hover:underline disabled:opacity-50 disabled:no-underline';
const CHROME_BTN =
  'inline-flex items-center gap-1.5 rounded-btn border border-sidebar-border bg-transparent px-3 py-1.5 text-sm text-white hover:bg-white/10';

export default function PuzzelTicketPage() {
  const params = useParams();
  const ticketId = String(params.ticketId ?? '');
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
      queryClient.setQueryData(detailKey, next);
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
    },
  });
  const analyzeMut = useMutation({
    mutationFn: () => api(`/puzzle/tickets/${encodeURIComponent(ticketId)}/analysis`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: detailKey });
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

  if (ticketQuery.isError) {
    return (
      <Shell title={t('detail.title')} backHref={backHref} backLabel={t('detail.back')}>
        <p className="p-6 text-sm text-[#E08A8A]">{apiErrorText(ticketQuery.error, t('detail.notFound'))}</p>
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

  const active = ACTIVE.includes(ticket.status);
  const details = ticket.analysis?.details ?? null;
  const messages = [...ticket.messages].sort((a, b) => b.puzzelEmailId - a.puzzelEmailId);
  const loadingEmails = refreshMut.isPending;
  const canSend = ticket.permissions.enabled && ticket.permissions.canAct && ACTIVE.concat('RESOLVED').includes(ticket.status);
  const takenOverBy = assignedByName(ticket);
  const openReply = () => {
    setReplyOpen(true);
    setTimeout(() => document.getElementById('puzzel-reply')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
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
      <div className="grid min-h-full lg:grid-cols-[minmax(0,1fr)_21rem]">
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
            messages.map((m) => <MessageCard key={m.id} message={m} ticketSubject={ticket.subject} loc={loc} />)
          )}

          {(ticket.analysis?.suggestedReply || replyOpen) && (
            <ReplyDraft
              key={ticket.analysis?.updatedAt ?? 'empty'}
              text={ticket.analysis?.suggestedReply ?? ''}
              language={ticket.analysis?.suggestedReply ? languageName(details?.guestLanguage, loc) : null}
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

        <aside className="space-y-6 border-t border-sidebar-border bg-[#161f2c] p-4 text-sm md:p-6 lg:border-l lg:border-t-0">
          <TicketActionPanel ticket={ticket} loc={loc} onReply={openReply} />
          <Section title={t('detail.sectionTicket')}>
            <Field label={t('detail.status')}>
              <span className="inline-flex items-center gap-1.5">
                <span className={clsx('h-2 w-2 rounded-full', STATUS_DOT[ticket.status])} />
                {t(`status.${ticket.status}`)}
              </span>
            </Field>
            <Field label={t('detail.assigned')}>
              {ticket.assignedName ?? t('detail.unassigned')}
              {takenOverBy && ticket.assignedName && (
                <span className="block text-xs text-sidebar-muted">{t('actions.takenOverBy', { name: takenOverBy })}</span>
              )}
            </Field>
            {ticket.respondBy && (
              <Field label={t('detail.respondBy')}>
                <span className={clsx(active && ticket.slaOverdue && 'text-[#E08A8A]')}>
                  {formatDateTimeShort(ticket.respondBy, loc)}
                </span>
              </Field>
            )}
            {ticket.resolveBy && <Field label={t('detail.resolveBy')}>{formatDateTimeShort(ticket.resolveBy, loc)}</Field>}
            {ticket.team && <Field label={t('detail.team')}>{ticket.team.name}</Field>}
            {ticket.priority && <Field label={t('detail.priority')}>{ticket.priority}</Field>}
            <Field label={t('detail.opened')}>{formatDateTimeShort(ticket.openedAt, loc)}</Field>
            <Field label={t('detail.lastActivity')}>{formatDateTimeShort(ticket.lastActivityAt, loc)}</Field>
            {ticket.tags.length > 0 && <Field label={t('detail.tags')}>{ticket.tags.join(', ')}</Field>}
          </Section>

          <Section title={t('detail.sectionAssessment')}>
            {ticket.analysis ? (
              <>
                <Field label={t('detail.category')}>{t(`category.${ticket.analysis.category}`)}</Field>
                {details?.urgency && <Field label={t('detail.urgency')}>{t(`urgency.${details.urgency}`)}</Field>}
                {details?.issueLabel && <Field label={t('detail.task')}>{details.issueLabel}</Field>}
                <p className="pt-1 leading-relaxed text-slate-300">{ticket.analysis.summary}</p>
              </>
            ) : (
              <p className="text-sidebar-muted">{aiConfigured ? t('detail.notAssessed') : t('detail.aiNotConfigured')}</p>
            )}
            {aiConfigured && (
              <div className="pt-2 text-xs text-sidebar-muted">
                {ticket.analysis && <span>{t('detail.assessedAt', { time: formatDateTimeShort(ticket.analysis.updatedAt, loc) })} · </span>}
                <button
                  type="button"
                  className="text-[#85B7EB] hover:underline disabled:opacity-50"
                  disabled={analyzeMut.isPending || ticket.messages.length === 0}
                  onClick={() => analyzeMut.mutate()}
                >
                  {analyzeMut.isPending ? t('detail.assessing') : ticket.analysis ? t('detail.reassess') : t('detail.assess')}
                </button>
                {analyzeMut.isError && (
                  <p className="mt-1 text-[#E08A8A]">{apiErrorText(analyzeMut.error, t('actionFailed'))}</p>
                )}
              </div>
            )}
          </Section>

          {details && <ExtractedDetails details={details} />}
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

function MessageCard({ message: m, ticketSubject, loc }: { message: PuzzelMessage; ticketSubject: string; loc: string }) {
  const t = useTranslations('puzzle');
  const [expanded, setExpanded] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const htmlQuery = useQuery({
    queryKey: ['puzzle', 'message-html', m.id],
    queryFn: () => api<{ id: string; html: string }>(`/puzzle/messages/${encodeURIComponent(m.id)}/html`),
    enabled: showOriginal,
    staleTime: Infinity,
  });
  const inbound = m.direction === 'INBOUND';
  const from = m.fromName || m.fromAddress || '–';
  const long = m.bodyText.length > COLLAPSE_CHARS;
  const body = long && !expanded ? `${m.bodyText.slice(0, COLLAPSE_CHARS).trimEnd()} …` : m.bodyText;

  return (
    <article className="overflow-hidden rounded-lg border border-sidebar-border">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-sidebar-border bg-[#1A2332] px-4 py-2 text-sm">
        <div className="min-w-0">
          <span className="mr-2 text-xs text-sidebar-muted">{inbound ? t('detail.fromGuest') : t('detail.fromHotel')}</span>
          <span className="font-medium text-slate-100" title={m.fromAddress ?? undefined}>
            {from}
          </span>
          {m.toText && <span className="ml-2 text-sidebar-muted">{t('detail.to', { to: m.toText })}</span>}
        </div>
        <div className="shrink-0 text-xs text-sidebar-muted tabular-nums">
          {m.sentAt ? formatDateTimeShort(m.sentAt, loc) : (m.sentAtText ?? '–')}
          {m.attachmentCount > 0 && <span> · {t('detail.attachments', { count: m.attachmentCount })}</span>}
        </div>
      </header>
      <div className="px-4 py-3">
        {m.subject && m.subject.trim() !== ticketSubject.trim() && (
          <p className="mb-2 text-xs text-sidebar-muted">{m.subject}</p>
        )}
        {showOriginal ? (
          htmlQuery.data ? (
            <>
              <iframe
                title={t('detail.showOriginal')}
                sandbox=""
                referrerPolicy="no-referrer"
                srcDoc={emailSrcDoc(htmlQuery.data.html)}
                className="h-[28rem] w-full rounded border border-sidebar-border bg-white"
              />
              <p className="mt-1 text-xs text-sidebar-muted">{t('detail.originalNote')}</p>
            </>
          ) : (
            <p className="text-sm text-sidebar-muted">{htmlQuery.isError ? t('actionFailed') : t('loading')}</p>
          )
        ) : (
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-300">{body}</p>
        )}
        <div className="mt-2 flex gap-4">
          {!showOriginal && long && (
            <button type="button" className={LINK_BTN} onClick={() => setExpanded((v) => !v)}>
              {expanded ? t('detail.showLess') : t('detail.showMore')}
            </button>
          )}
          <button type="button" className={LINK_BTN} onClick={() => setShowOriginal((v) => !v)}>
            {showOriginal ? t('detail.showText') : t('detail.showOriginal')}
          </button>
        </div>
      </div>
    </article>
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

function ExtractedDetails({ details }: { details: NonNullable<PuzzelTicketDetail['analysis']>['details'] }) {
  const t = useTranslations('puzzle');
  if (!details) return null;
  const b = details.booking ?? {};
  const stay = [b.checkInDate, b.checkOutDate].filter(Boolean).join(' – ');
  const company = details.companyBilling;
  const companyName = company?.extracted?.companyName ?? null;
  const rows: [string, string | null | undefined][] = [
    [t('detail.guestName'), b.guestName],
    [t('detail.reservation'), b.reservationNumber],
    [t('detail.room'), b.roomNumber],
    [t('detail.stay'), stay || null],
    [t('detail.invoiceNumber'), b.invoiceNumber],
    [t('detail.bookingPlatform'), b.bookingPlatform],
  ];
  if (company?.intent && company.intent !== 'not_mentioned') {
    rows.push([t('detail.company'), [t(`detail.companyIntent.${company.intent}`), companyName].filter(Boolean).join(' · ')]);
  }
  const shown = rows.filter(([, v]) => v);
  const other = details.otherDetails ?? [];
  if (!shown.length && !other.length) return null;
  return (
    <Section title={t('detail.sectionDetails')}>
      {shown.map(([label, value]) => (
        <Field key={label} label={label}>
          {value}
        </Field>
      ))}
      {other.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-4 pt-1 text-slate-300">
          {other.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-xs text-sidebar-muted">{title}</h3>
      <div className="space-y-1.5">{children}</div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2">
      <span className="text-sidebar-muted">{label}</span>
      <span className="break-words text-slate-200">{children}</span>
    </div>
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
