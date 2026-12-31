'use client';

/** Right half of the check page: the files as the guest gets them, and all emails so far to compare. */

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueries, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { TicketThread } from '@/components/puzzle/TicketThread';
import { Banner, LINK_BTN, Spinner } from '@/components/puzzle/ui';
import { apiErrorText, type PuzzelAttachmentMeta, type PuzzelTicketDetail } from '@/lib/puzzel';
import { attachmentBlob } from '@/lib/puzzel-invoice';

const MAILS = 'mails';
/** More files than this do not fit as tabs: one name with back and forward instead. */
const MAX_TABS = 2;

/** "Rechnung AI0190000001.pdf" as "AI0190000001": several names differ only at the end, and that must not be cut off. */
const shortName = (fileName: string) => fileName.replace(/\.pdf$/i, '').replace(/^Rechnung (?=\S*\d)/, '');

export const fileQuery = (id: string) => ({
  queryKey: ['puzzle', 'attachment', id],
  queryFn: () => attachmentBlob(id),
  staleTime: Infinity,
  // Invoices stay in the browser's memory no longer than needed.
  gcTime: 60_000,
});

export function ReviewPreview({
  files,
  chosen,
  onChoose: setChosen,
  ticket,
  fetching,
  editorHref,
  loc,
}: {
  files: PuzzelAttachmentMeta[];
  /** The file a person picked, or the emails; null: the first file as soon as there is one, else the emails. */
  chosen: string | null;
  onChoose: (id: string | null) => void;
  /** Its emails are the conversation. */
  ticket: Pick<PuzzelTicketDetail, 'messages' | 'messagesComplete' | 'subject' | 'ticketUrl'>;
  /** The invoice is on its way. */
  fetching: boolean;
  /** Opens a PDF in the invoice editor; null when it cannot be changed. */
  editorHref: ((file: PuzzelAttachmentMeta) => string) | null;
  loc: string;
}) {
  const t = useTranslations('puzzle');
  // All at once: the next one is there at a click, and still after sending, when the server drops them.
  useQueries({ queries: files.map((f) => fileQuery(f.id)) });
  const file = chosen === MAILS ? null : (files.find((f) => f.id === chosen) ?? files[0] ?? null);
  const showsWaiting = !file && fetching && chosen !== MAILS;
  const tabs = [...files.map((f) => ({ id: f.id, label: f.fileName })), ...(showsWaiting ? [{ id: 'waiting', label: t('draft.step.invoice') }] : [])];
  const active = file?.id ?? (showsWaiting ? 'waiting' : MAILS);
  // Where the pages stand; kept while the emails are shown.
  const lastAt = useRef(0);
  if (file) lastAt.current = files.indexOf(file);
  const at = Math.min(lastAt.current, Math.max(0, files.length - 1));
  const tabButton = ({ id, label, count }: { id: string; label: string; count?: number }) => (
    <button
      key={id}
      type="button"
      aria-pressed={active === id}
      onClick={(e) => {
        setChosen(id === 'waiting' ? null : id);
        // Clicked with the mouse: Enter should mean "send" again, not this tab.
        if (e.detail > 0) e.currentTarget.blur();
      }}
      className={clsx(
        'shrink-0 whitespace-nowrap border-b-2 py-2.5 text-[13px] transition-colors',
        active === id ? 'border-[#85B7EB] text-white' : 'border-transparent text-sidebar-muted hover:text-slate-200',
      )}
    >
      {label}
      {count ? <span className="ml-1.5 tabular-nums text-sidebar-muted">{count}</span> : null}
    </button>
  );

  return (
    <section aria-label={t('review.preview')} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-5 border-b border-sidebar-border px-4">
        {/* On a phone two names do not fit next to each other either. */}
        {files.length > 1 && (
          <div role="group" className={clsx('flex min-w-0 items-center gap-2', files.length <= MAX_TABS && 'sm:hidden')}>
            <span className="flex min-w-0 overflow-hidden">{tabButton({ id: files[at].id, label: shortName(files[at].fileName) })}</span>
            <PageButton label={t('review.prevFile')} to={files[at - 1]?.id} onGo={setChosen} />
            <span className="whitespace-nowrap text-xs tabular-nums text-sidebar-muted">
              {at + 1} / {files.length}
            </span>
            <PageButton label={t('review.nextFile')} to={files[at + 1]?.id} onGo={setChosen} next />
          </div>
        )}
        {tabs.length > 0 && files.length <= MAX_TABS && (
          <div role="group" className={clsx('sidebar-scroll flex min-w-0 gap-5 overflow-x-auto', files.length > 1 && 'max-sm:hidden')}>
            {tabs.map(tabButton)}
          </div>
        )}
        {tabButton({ id: MAILS, label: t('review.emails'), count: ticket.messages.length })}
      </div>
      {file && <InvoiceStrip on={file.invoice} editorHref={file.mimeType === 'application/pdf' && editorHref ? editorHref(file) : null} />}
      {file ? (
        <FileView key={file.id} file={file} />
      ) : showsWaiting ? (
        <div className="flex min-h-[16rem] flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sm text-sidebar-muted">
          <Spinner className="h-5 w-5" />
          {t('review.previewWaiting')}
        </div>
      ) : null}
      {/* Only hidden while a file is shown: what somebody opened to compare is still open afterwards. */}
      <div className={clsx('sidebar-scroll relative min-h-0 flex-1 space-y-3 overflow-y-auto p-4', active !== MAILS && 'hidden')}>
        {ticket.messages.length ? (
          <TicketThread messages={ticket.messages} ticketSubject={ticket.subject} loc={loc} newestFirst />
        ) : (
          <p className="text-sm text-sidebar-muted">{t('detail.noEmails')}</p>
        )}
        {!ticket.messagesComplete && ticket.messages.length > 0 && (
          <Banner>
            {t('detail.incompleteHint')}{' '}
            <a href={ticket.ticketUrl} target="_blank" rel="noopener noreferrer" className={LINK_BTN}>
              {t('detail.openInPuzzel')}
            </a>
          </Banner>
        )}
      </div>
    </section>
  );
}

/** Who the invoice below is made out to and what was changed, large enough to check at a glance. */
function InvoiceStrip({ on, editorHref }: { on: PuzzelAttachmentMeta['invoice']; editorHref: string | null }) {
  const t = useTranslations('puzzle');
  if (!on && !editorHref) return null;
  // Changed, but who was on it before is only for people who may see reservations.
  const compare = !!on?.before?.length;
  return (
    <div className="shrink-0 border-b border-sidebar-border bg-[#161f2c] px-4 py-2.5 text-[13px]">
      <div className="flex items-baseline justify-between gap-4">
        <p className="min-w-0 text-sidebar-muted">
          {on && <span className="font-medium text-slate-100">{t(on.before ? 'review.recipientChanged' : 'review.unchanged')}</span>}
          {on?.before && <span className="max-sm:block sm:ml-2">{t('review.onlyInPdf')}</span>}
          {on?.name && !compare && (
            <span className="max-sm:block sm:ml-2">
              {t('review.madeOutTo')} <span className="text-slate-200">{on.name}</span>
            </span>
          )}
        </p>
        {editorHref && (
          <Link href={editorHref} className="shrink-0 text-[#85B7EB] hover:underline">
            {t('actions.attachments.adjust')}
          </Link>
        )}
      </div>
      {compare && on?.before && (
        <dl className="mt-2 grid grid-cols-2 gap-x-6 pb-0.5 leading-snug">
          {[
            { title: t('editor.before'), lines: on.before, text: 'text-slate-400' },
            { title: t('editor.after'), lines: on.recipient, text: 'text-slate-100' },
          ].map((side) => (
            <div key={side.title} className="min-w-0">
              <dt className="mb-1 text-xs text-sidebar-muted">{side.title}</dt>
              {side.lines.map((line, i) => (
                <dd key={i} className={clsx('break-words', side.text)}>
                  {line}
                </dd>
              ))}
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function PageButton({ label, to, onGo, next = false }: { label: string; to: string | undefined; onGo: (id: string) => void; next?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={!to}
      onClick={(e) => {
        if (to) onGo(to);
        if (e.detail > 0) e.currentTarget.blur();
      }}
      className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
        <path d={next ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

function FileView({ file }: { file: PuzzelAttachmentMeta }) {
  const t = useTranslations('puzzle');
  const query = useQuery(fileQuery(file.id));
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!query.data) return;
    const next = URL.createObjectURL(new Blob([query.data], { type: file.mimeType }));
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [query.data, file.mimeType]);
  const frame = useRef<HTMLIFrameElement>(null);

  if (query.isError) return <p className="p-5 text-sm text-[#E08A8A]">{apiErrorText(query.error, t('actionFailed'))}</p>;
  if (!url) return <p className="p-5 text-sm text-sidebar-muted">{t('loading')}</p>;
  if (file.mimeType !== 'application/pdf') {
    return (
      <div className="sidebar-scroll min-h-0 flex-1 overflow-auto p-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing to optimise */}
        <img src={url} alt={file.fileName} className="max-w-full rounded" />
      </div>
    );
  }
  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      // A click into the PDF takes the keyboard there; leaving it gives Enter back to the page.
      onMouseLeave={() => {
        if (document.activeElement === frame.current) frame.current?.blur();
      }}
    >
      <iframe ref={frame} src={`${url}#toolbar=0&navpanes=0&view=FitH`} title={file.fileName} className="min-h-[70vh] w-full flex-1 bg-white lg:min-h-0" />
      {/* Phones show no PDF inside a page. */}
      <a href={url} target="_blank" rel="noopener noreferrer" className={clsx(LINK_BTN, 'p-4 lg:hidden')}>
        {t('review.openTab')}
      </a>
    </div>
  );
}
