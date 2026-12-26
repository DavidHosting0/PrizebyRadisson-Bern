'use client';

import { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { AppPageChrome, AppPageBody } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { InvoiceEditor } from '@/components/puzzle/InvoiceEditor';
import { BackLink } from '@/components/puzzle/ui';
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
            <BackLink href={`/r/puzzle/${encodeURIComponent(ticketId)}/antwort`} label={t('editor.back')} />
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
