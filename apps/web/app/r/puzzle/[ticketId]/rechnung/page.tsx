'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { AppPageChrome, AppPageBody } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { InvoiceEditor } from '@/components/puzzle/InvoiceEditor';
import type { PuzzelTicketDetail } from '@/lib/puzzel';

/** The invoice editor of a ticket. ?datei=<file name> opens that invoice right away. */
export default function PuzzelInvoicePage() {
  return (
    <Suspense>
      <InvoicePage />
    </Suspense>
  );
}

function InvoicePage() {
  const t = useTranslations('puzzle');
  const ticketId = String(useParams().ticketId ?? '');
  const wanted = useSearchParams().get('datei');
  const ticket = useQuery({
    queryKey: ['puzzle', 'ticket', ticketId],
    queryFn: () => api<PuzzelTicketDetail>(`/puzzle/tickets/${encodeURIComponent(ticketId)}`),
    enabled: Boolean(ticketId),
  }).data;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={t('editor.title')}
        description={ticket ? `#${ticket.reference} · ${ticket.subject}` : undefined}
        actions={
          <>
            <Link
              href={`/r/puzzle/${encodeURIComponent(ticketId)}`}
              className="inline-flex items-center gap-1.5 rounded-btn border border-sidebar-border bg-transparent px-3 py-1.5 text-sm text-white hover:bg-white/10"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="hidden sm:inline">{t('editor.back')}</span>
            </Link>
            <AppChromeTools />
          </>
        }
      />
      <AppPageBody>
        <InvoiceEditor key={ticketId} ticketId={ticketId} wanted={wanted} />
      </AppPageBody>
    </div>
  );
}
