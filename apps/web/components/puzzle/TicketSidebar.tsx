'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import {
  STATUS_DOT,
  apiErrorText,
  formatDateTimeCompact,
  parseLooseDate,
  relativeTime,
  type PuzzelAnalysisDetails,
  type PuzzelTicketDetail,
} from '@/lib/puzzel';

const ACTIVE = ['OPEN', 'PENDING', 'ON_HOLD'];

/** A titled box in the ticket sidebar. */
export function SideCard({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-sidebar-border bg-[#1A2332]">
      <header className="flex items-center justify-between gap-2 px-4 pb-1 pt-3">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">{title}</h3>
        {aside}
      </header>
      <div className="px-4 pb-4 pt-1">{children}</div>
    </section>
  );
}

/** What the guest wants and what is to do, from the automatic assessment. */
export function TaskCard({ ticket, aiConfigured, loc }: { ticket: PuzzelTicketDetail; aiConfigured: boolean; loc: string }) {
  const t = useTranslations('puzzle');
  const queryClient = useQueryClient();
  const analyzeMut = useMutation({
    mutationFn: () => api(`/puzzle/tickets/${encodeURIComponent(ticket.id)}/analysis`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'ticket', ticket.id] });
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
    },
  });
  const a = ticket.analysis;
  const urgency = a?.details?.urgency;

  return (
    <SideCard title={t('detail.task')}>
      {a ? (
        <>
          <p className="text-[15px] font-medium leading-snug text-slate-100">{a.details?.issueLabel || t(`category.${a.category}`)}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Chip>{t(`category.${a.category}`)}</Chip>
            {urgency && (
              <Chip tone={urgency === 'critical' ? 'danger' : urgency === 'high' ? 'warn' : urgency === 'low' ? 'muted' : 'neutral'}>
                {t('detail.urgency')}: {t(`urgency.${urgency}`)}
              </Chip>
            )}
          </div>
          {a.summary && <p className="mt-3 text-sm leading-relaxed text-slate-300">{a.summary}</p>}
        </>
      ) : (
        <p className="text-sm text-sidebar-muted">{aiConfigured ? t('detail.notAssessed') : t('detail.aiNotConfigured')}</p>
      )}
      {aiConfigured && (
        <div className="mt-3 border-t border-sidebar-border pt-2 text-xs text-sidebar-muted">
          {a && <span>{t('detail.assessedAt', { time: formatDateTimeCompact(a.updatedAt, loc) })} · </span>}
          <button
            type="button"
            className="text-[#85B7EB] hover:underline disabled:opacity-50"
            disabled={analyzeMut.isPending || ticket.messages.length === 0}
            onClick={() => analyzeMut.mutate()}
          >
            {analyzeMut.isPending ? t('detail.assessing') : a ? t('detail.reassess') : t('detail.assess')}
          </button>
          {analyzeMut.isError && <p className="mt-1 text-[#E08A8A]">{apiErrorText(analyzeMut.error, t('actionFailed'))}</p>}
        </div>
      )}
    </SideCard>
  );
}

/** Guest, booking and invoice details the assessment read from the emails. */
export function GuestCard({ details, loc }: { details: PuzzelAnalysisDetails | null; loc: string }) {
  const t = useTranslations('puzzle');
  if (!details) return null;
  const b = details.booking ?? {};
  const company = details.companyBilling;
  const companyName = company?.extracted?.companyName ?? null;
  const other = details.otherDetails ?? [];

  const rows: { label: string; value: React.ReactNode }[] = [];
  if (b.guestName) rows.push({ label: t('detail.guestName'), value: <span className="font-medium text-slate-100">{b.guestName}</span> });
  if (b.reservationNumber) rows.push({ label: t('detail.reservation'), value: <CopyValue value={b.reservationNumber} /> });
  const stay = stayText(b.checkInDate, b.checkOutDate, loc);
  if (stay) {
    rows.push({
      label: t('detail.stay'),
      value: (
        <>
          {stay.text}
          {stay.nights !== null && <span className="text-sidebar-muted"> · {t('detail.nights', { count: stay.nights })}</span>}
        </>
      ),
    });
  }
  if (b.roomNumber) rows.push({ label: t('detail.room'), value: b.roomNumber });
  if (b.invoiceNumber) rows.push({ label: t('detail.invoiceNumber'), value: <CopyValue value={b.invoiceNumber} /> });
  if (b.bookingPlatform) rows.push({ label: t('detail.bookingPlatform'), value: b.bookingPlatform });
  if (company?.intent && company.intent !== 'not_mentioned') {
    rows.push({
      label: t('detail.company'),
      value:
        company.intent === 'yes' && companyName ? (
          <span className="text-slate-100">{companyName}</span>
        ) : (
          [t(`detail.companyIntent.${company.intent}`), companyName].filter(Boolean).join(' · ')
        ),
    });
  }
  if (!rows.length && !other.length) return null;

  return (
    <SideCard title={t('detail.sectionGuest')}>
      {rows.length > 0 && <Rows rows={rows} />}
      {other.length > 0 && (
        <div className={clsx(rows.length > 0 && 'mt-3 border-t border-sidebar-border pt-3')}>
          <p className="mb-1 text-xs text-sidebar-muted">{t('detail.otherDetails')}</p>
          <ul className="list-disc space-y-0.5 pl-4 text-sm text-slate-300 marker:text-sidebar-muted">
            {other.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        </div>
      )}
    </SideCard>
  );
}

/** Status, deadlines and where the ticket sits in Puzzel. */
export function TicketInfoCard({ ticket, takenOverBy, loc }: { ticket: PuzzelTicketDetail; takenOverBy: string | null; loc: string }) {
  const t = useTranslations('puzzle');
  const active = ACTIVE.includes(ticket.status);
  const rows: { label: string; value: React.ReactNode }[] = [
    {
      label: t('detail.assigned'),
      value: (
        <>
          {ticket.assignedName ?? <span className="text-sidebar-muted">{t('detail.unassigned')}</span>}
          {takenOverBy && ticket.assignedName && (
            <span className="block text-xs text-sidebar-muted">{t('actions.takenOverBy', { name: takenOverBy })}</span>
          )}
        </>
      ),
    },
  ];
  if (ticket.respondBy) rows.push({ label: t('detail.respondBy'), value: <Deadline iso={ticket.respondBy} active={active} overdue={ticket.slaOverdue} loc={loc} /> });
  if (ticket.resolveBy) rows.push({ label: t('detail.resolveBy'), value: <Deadline iso={ticket.resolveBy} active={active} overdue={false} loc={loc} /> });
  if (ticket.team) rows.push({ label: t('detail.team'), value: ticket.team.name });
  if (ticket.priority) rows.push({ label: t('detail.priority'), value: ticket.priority });
  rows.push({ label: t('detail.opened'), value: formatDateTimeCompact(ticket.openedAt, loc) });
  rows.push({ label: t('detail.lastActivity'), value: formatDateTimeCompact(ticket.lastActivityAt, loc) });

  return (
    <SideCard title={t('detail.sectionTicket')} aside={<span className="text-xs tabular-nums text-sidebar-muted">#{ticket.reference}</span>}>
      <p className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-slate-100">
        <span className={clsx('h-2 w-2 rounded-full', STATUS_DOT[ticket.status])} />
        {t(`status.${ticket.status}`)}
      </p>
      <Rows rows={rows} />
      {ticket.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-sidebar-border pt-3">
          {ticket.tags.map((tag) => (
            <Chip key={tag} tone="muted">
              {tag}
            </Chip>
          ))}
        </div>
      )}
    </SideCard>
  );
}

function Rows({ rows }: { rows: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-[6.75rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
      {rows.map((r) => (
        <div key={r.label} className="contents">
          <dt className="text-sidebar-muted">{r.label}</dt>
          <dd className="break-words text-slate-200">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Deadline({ iso, active, overdue, loc }: { iso: string; active: boolean; overdue: boolean; loc: string }) {
  const t = useTranslations('puzzle');
  const late = active && (overdue || new Date(iso).getTime() < Date.now());
  const rel = active ? relativeTime(iso, loc) : null;
  return (
    <span className={clsx(late && 'text-[#E08A8A]')}>
      {formatDateTimeCompact(iso, loc)}
      {late ? (
        <span className="ml-1.5 rounded bg-danger/15 px-1.5 py-px text-[11px] font-medium">{t('detail.overdue')}</span>
      ) : (
        rel && <span className="block text-xs text-sidebar-muted">{rel}</span>
      )}
    </span>
  );
}

function CopyValue({ value }: { value: string }) {
  const t = useTranslations('puzzle');
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono text-[13px] text-slate-100">{value}</span>
      <button
        type="button"
        title={copied ? t('detail.copied') : t('detail.copy')}
        aria-label={copied ? t('detail.copied') : t('detail.copy')}
        className="rounded p-0.5 text-sidebar-muted hover:bg-white/10 hover:text-slate-200"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden>
            <path d="M5 12l5 5L19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V5a2 2 0 0 1 2-2h8" strokeLinecap="round" />
          </svg>
        )}
      </button>
    </span>
  );
}

function Chip({ tone = 'neutral', children }: { tone?: 'neutral' | 'warn' | 'danger' | 'muted'; children: React.ReactNode }) {
  return (
    <span
      className={clsx(
        'rounded px-1.5 py-0.5 text-xs',
        tone === 'danger' && 'bg-danger/15 text-[#F0A3A3]',
        tone === 'warn' && 'bg-warning/15 text-[#F3D19B]',
        tone === 'muted' && 'bg-white/[0.05] text-sidebar-muted',
        tone === 'neutral' && 'bg-white/[0.08] text-slate-200',
      )}
    >
      {children}
    </span>
  );
}

function stayText(checkIn: string | null | undefined, checkOut: string | null | undefined, loc: string) {
  if (!checkIn && !checkOut) return null;
  const from = parseLooseDate(checkIn);
  const to = parseLooseDate(checkOut);
  const fmt = (d: Date | null, raw: string | null | undefined, withYear: boolean) =>
    d ? d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: withYear ? 'numeric' : undefined }) : (raw ?? '');
  const sameYear = from && to && from.getFullYear() === to.getFullYear();
  const text = [fmt(from, checkIn, !sameYear), fmt(to, checkOut, true)].filter(Boolean).join(' – ');
  const nights = from && to ? Math.round((to.getTime() - from.getTime()) / 86_400_000) : null;
  return { text, nights: nights !== null && nights > 0 && nights < 400 ? nights : null };
}
