'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { LINK_BTN, leaveAfterClick } from '@/components/puzzle/ui';
import {
  blocksLength,
  blocksSnippet,
  bodyOf,
  emailSrcDoc,
  formatDateTimeShort,
  type EmailBlock,
  type PuzzelMessage,
} from '@/lib/puzzel';

/** Longer emails are folded to this height until opened. */
const FOLD_CHARS = 1600;

/** Guest emails stand out; hotel replies stay quiet. */
const CARD = {
  guest: { card: 'border-[#2C4767] bg-[#17243A]', fade: 'from-[#17243A]', text: 'text-slate-100' },
  hotel: { card: 'border-sidebar-border bg-[#151E2B]', fade: 'from-[#151E2B]', text: 'text-slate-300' },
} as const;

/**
 * The conversation, oldest first unless newestFirst. The newest email and the
 * newest guest email are open; older ones are folded to one line.
 */
export function TicketThread({ messages, ticketSubject, loc, newestFirst = false }: { messages: PuzzelMessage[]; ticketSubject: string; loc: string; newestFirst?: boolean }) {
  const sorted = [...messages].sort((a, b) => a.puzzelEmailId - b.puzzelEmailId);
  const lastId = sorted.at(-1)?.id;
  const lastGuestId = [...sorted].reverse().find((m) => m.direction === 'INBOUND')?.id;
  const openByDefault = (m: PuzzelMessage) => sorted.length <= 2 || m.id === lastId || m.id === lastGuestId;
  return (
    <div className="space-y-2.5">
      {(newestFirst ? sorted.reverse() : sorted).map((m) => (
        <MessageCard key={m.id} message={m} ticketSubject={ticketSubject} loc={loc} defaultOpen={openByDefault(m)} />
      ))}
    </div>
  );
}

function MessageCard({
  message: m,
  ticketSubject,
  loc,
  defaultOpen,
}: {
  message: PuzzelMessage;
  ticketSubject: string;
  loc: string;
  defaultOpen: boolean;
}) {
  const t = useTranslations('puzzle');
  const [open, setOpen] = useState(defaultOpen);
  const [unfolded, setUnfolded] = useState(false);
  const [showQuoted, setShowQuoted] = useState(false);
  const [showNotice, setShowNotice] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const htmlQuery = useQuery({
    queryKey: ['puzzle', 'message-html', m.id],
    queryFn: () => api<{ id: string; html: string }>(`/puzzle/messages/${encodeURIComponent(m.id)}/html`),
    enabled: showOriginal,
    staleTime: Infinity,
  });

  const guest = m.direction === 'INBOUND';
  const style = guest ? CARD.guest : CARD.hotel;
  const body = bodyOf(m);
  const name = m.fromName || m.fromAddress || '–';
  const address = m.fromName && m.fromAddress && m.fromName !== m.fromAddress ? m.fromAddress : null;
  const date = m.sentAt ? formatDateTimeShort(m.sentAt, loc) : (m.sentAtText ?? '–');
  const foldable = blocksLength(body.blocks) > FOLD_CHARS;
  const otherSubject = m.subject && m.subject.trim() !== ticketSubject.trim() ? m.subject : null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('detail.openEmail')}
        className={clsx(
          'flex w-full items-center gap-3 rounded-lg border px-4 py-2.5 text-left text-sm transition-colors hover:bg-white/[0.04]',
          style.card,
        )}
      >
        {/* A width of its own, so that names and texts stand below each other. */}
        <span className="flex w-14 shrink-0">
          <SenderTag guest={guest} />
        </span>
        <span className="min-w-0 truncate font-medium text-slate-200 max-sm:flex-1 sm:w-36 sm:shrink-0">{name}</span>
        <span className="min-w-0 flex-1 truncate text-sidebar-muted max-sm:hidden">{blocksSnippet(body.blocks)}</span>
        {m.attachmentCount > 0 && <PaperclipIcon className="h-3.5 w-3.5 shrink-0 text-sidebar-muted" />}
        <span className="shrink-0 text-xs tabular-nums text-sidebar-muted">{date}</span>
      </button>
    );
  }

  return (
    <article className={clsx('overflow-hidden rounded-lg border', style.card)}>
      <header className="flex items-start gap-3 px-5 pb-3 pt-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <SenderTag guest={guest} />
            <span className="font-medium text-slate-100">{name}</span>
            {address && <span className="text-sm text-sidebar-muted">{address}</span>}
          </div>
          {(m.toText || m.ccText) && (
            <p className="mt-1 text-xs text-sidebar-muted">
              {m.toText && t('detail.to', { to: m.toText })}
              {m.ccText && <span> · CC {m.ccText}</span>}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-sidebar-muted">
          <span className="tabular-nums">{date}</span>
          {m.attachmentCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <PaperclipIcon className="h-3.5 w-3.5" />
              {t('detail.attachments', { count: m.attachmentCount })}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={t('detail.foldEmail')}
          title={t('detail.foldEmail')}
          className="-mr-1 rounded p-1 text-sidebar-muted hover:bg-white/10 hover:text-slate-200"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
            <path d="M6 15l6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </header>

      {body.notices.length > 0 && !showOriginal && (
        <div className="mx-5 mb-3 rounded-md bg-black/20 px-3 py-1.5 text-xs text-sidebar-muted">
          <span className="inline-flex items-center gap-1.5">
            <ShieldIcon className="h-3.5 w-3.5" />
            {t('detail.externalNotice')}
          </span>{' '}
          <button type="button" className="text-[#85B7EB] hover:underline" onClick={() => setShowNotice((v) => !v)}>
            {showNotice ? t('detail.hideNotice') : t('detail.showNotice')}
          </button>
          {showNotice && <p className="mt-1.5 leading-relaxed">{body.notices.join(' ')}</p>}
        </div>
      )}

      <div className="px-5 pb-4">
        {otherSubject && <p className="mb-3 text-sm font-medium text-slate-200">{t('detail.subject', { subject: otherSubject })}</p>}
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
          <>
            <div className={clsx('relative', foldable && !unfolded && 'max-h-[30rem] overflow-hidden')}>
              <EmailBlocks blocks={body.blocks} className={style.text} />
              {foldable && !unfolded && (
                <div className={clsx('pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t', style.fade)} />
              )}
            </div>
            {body.blocks.length === 0 && <p className="text-sm italic text-sidebar-muted">{t('detail.emptyEmail')}</p>}
            {body.quoted.length > 0 && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={(e) => {
                    leaveAfterClick(e);
                    setShowQuoted((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-sidebar-border px-2 py-0.5 text-xs text-sidebar-muted hover:bg-white/5 hover:text-slate-200"
                >
                  <span aria-hidden>•••</span>
                  {showQuoted ? t('detail.hideQuoted') : t('detail.showQuoted')}
                </button>
                {showQuoted && (
                  <div className="mt-3 border-l-2 border-sidebar-border pl-4">
                    <EmailBlocks blocks={body.quoted} className="text-sm text-slate-400" />
                  </div>
                )}
              </div>
            )}
          </>
        )}
        <div className="mt-3 flex gap-4">
          {!showOriginal && foldable && (
            <button
              type="button"
              className={LINK_BTN}
              onClick={(e) => {
                leaveAfterClick(e);
                setUnfolded((v) => !v);
              }}
            >
              {unfolded ? t('detail.showLess') : t('detail.showMore')}
            </button>
          )}
          <button
            type="button"
            className={LINK_BTN}
            onClick={(e) => {
              leaveAfterClick(e);
              setShowOriginal((v) => !v);
            }}
          >
            {showOriginal ? t('detail.showText') : t('detail.showOriginal')}
          </button>
        </div>
      </div>
    </article>
  );
}

/** Renders the API's blocks as plain React elements; no email HTML is inserted. */
export function EmailBlocks({ blocks, className }: { blocks: EmailBlock[]; className?: string }) {
  return (
    <div className={clsx('max-w-[46rem] space-y-3 break-words text-[14.5px] leading-relaxed', className)}>
      {blocks.map((b, i) => {
        if (b.kind === 'heading') {
          return (
            <p key={i} className="pt-1 font-semibold text-slate-100">
              {b.text}
            </p>
          );
        }
        if (b.kind === 'list') {
          const List = b.ordered ? 'ol' : 'ul';
          return (
            <List key={i} className={clsx('space-y-1 pl-5 marker:text-sidebar-muted', b.ordered ? 'list-decimal' : 'list-disc')}>
              {b.items.map((item, j) => (
                <li key={j}>{item}</li>
              ))}
            </List>
          );
        }
        if (b.kind === 'table') return <EmailTable key={i} rows={b.rows} />;
        return (
          <p key={i} className="whitespace-pre-line">
            {b.text}
          </p>
        );
      })}
    </div>
  );
}

/** The first row is a header when it holds labels rather than values. */
function EmailTable({ rows }: { rows: string[][] }) {
  const header = rows.length > 1 && !rows[0].some((c) => /\d{3,}/.test(c));
  const body = header ? rows.slice(1) : rows;
  return (
    <div className="overflow-x-auto rounded-md border border-sidebar-border">
      <table className="min-w-full border-collapse text-sm">
        {header && (
          <thead>
            <tr className="bg-white/[0.04] text-left text-xs text-sidebar-muted">
              {rows[0].map((c, j) => (
                <th key={j} className="whitespace-nowrap px-3 py-2 font-medium">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {body.map((r, i) => (
            <tr key={i} className="border-t border-sidebar-border first:border-t-0">
              {r.map((c, j) => (
                <td key={j} className="px-3 py-2 align-top tabular-nums">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SenderTag({ guest }: { guest: boolean }) {
  const t = useTranslations('puzzle');
  return (
    <span
      className={clsx(
        'shrink-0 rounded px-1.5 py-px text-xs font-medium',
        guest ? 'bg-[#2B5A8C]/40 text-[#9CC5F0]' : 'bg-white/[0.07] text-slate-400',
      )}
    >
      {guest ? t('detail.fromGuest') : t('detail.fromHotel')}
    </span>
  );
}

function PaperclipIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
      <path
        d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l9.2-9.2a3.7 3.7 0 0 1 5.2 5.2l-9.2 9.2a1.8 1.8 0 0 1-2.6-2.6l8.5-8.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
      <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" strokeLinejoin="round" />
    </svg>
  );
}
