'use client';

/**
 * Prepared replies one after the other: started from the list, each one is
 * looked at and sent with Enter, and the next one is there at once. Sending
 * goes on in the background; what fails is named in the bar and in the list.
 */

import Link from 'next/link';
import { useQueries } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { fileQuery } from '@/components/puzzle/ReviewPreview';
import { LINK_BTN, Spinner } from '@/components/puzzle/ui';
import { useAutoPrepare, useOutbox, usePuzzelTicket } from '@/components/puzzle/usePuzzelTicket';
import type { PuzzelOutbox, PuzzelTicketDetail } from '@/lib/puzzel';
import { pdfsOf, type RowPosition } from '@/lib/puzzel-review';

/** Above the check page: how far the row is, and how the replies sent so far are doing. */
export function SendRowBar({ row, ticketHref }: { row: RowPosition | null; ticketHref: string }) {
  const t = useTranslations('puzzle');
  const outbox = useOutbox();
  return (
    <div className="flex min-h-[40px] shrink-0 flex-wrap items-center gap-x-5 gap-y-1 border-b border-sidebar-border bg-[#161f2c] px-4 py-2 text-[13px] text-sidebar-muted md:px-5">
      {row && (
        <span className="flex items-center gap-3">
          <span className="whitespace-nowrap tabular-nums text-slate-200">{t('row.position', { at: row.at, total: row.total })}</span>
          <span aria-hidden className="h-1 w-28 overflow-hidden rounded-full bg-white/10 max-sm:hidden">
            <span className="block h-full rounded-full bg-[#5DCAA5]" style={{ width: `${((row.at - 1) / row.total) * 100}%` }} />
          </span>
        </span>
      )}
      <Link href={ticketHref} className="text-[#85B7EB] hover:underline">
        {t('row.readTicket')}
      </Link>
      {outbox && (
        <span role="status" className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
          {outbox.sending > 0 && (
            <span className="flex items-center gap-1.5">
              <Spinner className="h-3.5 w-3.5" />
              {t('row.sending', { count: outbox.sending })}
            </span>
          )}
          {outbox.sentToday > 0 && <span>{t('row.sentToday', { count: outbox.sentToday })}</span>}
          <NotSent problems={outbox.problems} />
        </span>
      )}
    </div>
  );
}

/** The replies that did not go out, each a link to its check page. */
export function NotSent({ problems, className }: { problems: PuzzelOutbox['problems']; className?: string }) {
  const t = useTranslations('puzzle');
  const groups = [
    { key: 'row.notSent', list: problems.filter((p) => !p.unclear) },
    { key: 'row.unclear', list: problems.filter((p) => p.unclear) },
  ];
  return groups.map(
    ({ key, list }) =>
      list.length > 0 && (
        <span key={key} className={clsx('text-[#F3D19B]', className)}>
          {t(key, { count: list.length })}{' '}
          {list.map((p, i) => (
            <span key={p.ticketId}>
              {i > 0 && ', '}
              {/* A forward starts on the ticket page, a reply on the check page. */}
              <Link href={`/r/puzzle/${encodeURIComponent(p.ticketId)}${p.forward ? '' : '/antwort'}`} title={[p.subject, p.error].filter(Boolean).join('\n')} className={clsx(LINK_BTN, '!text-inherit text-[length:inherit] tabular-nums')}>
                #{p.reference}
              </Link>
            </span>
          ))}
        </span>
      ),
  );
}

/**
 * Gets the next ticket ready while the person looks at this one: emails and
 * analysis, and in a row also the invoices. Shows nothing and sends nothing.
 */
export function PrepareAhead({ ticketId, reply }: { ticketId: string; reply: boolean }) {
  const { ticket, loadingEmails, analyzing } = usePuzzelTicket(ticketId, { ahead: true });
  return reply && ticket ? <ReplyAhead ticket={ticket} waiting={loadingEmails || analyzing} /> : null;
}

function ReplyAhead({ ticket, waiting }: { ticket: PuzzelTicketDetail; waiting: boolean }) {
  useAutoPrepare(ticket, { off: false, waiting, keepFiles: false });
  useQueries({ queries: pdfsOf(ticket.draft?.attachments ?? []).map((f) => fileQuery(f.id)) });
  return null;
}
