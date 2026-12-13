import type { ReactNode } from 'react';
import clsx from 'clsx';
import { interpolate, useI18n } from '@/i18n';
import type { BtTicket } from '@/lib/bernticket-api';
import { btDateRange, btDayMonth, btNights, btShortName, btWhen } from '@/lib/bt-format';
import { CodeButton, CodeChip, Dot, Icon, PLATFORM_DOT, STATUS_DOT, toneOf } from './bt-ui';

/** Collapsed ticket: one line with status dot, guest, booking and code. */
export function TicketRow({ ticket, onOpen }: { ticket: BtTicket; onOpen: () => void }) {
  const { m, intl } = useI18n();
  const b = m.bernticket;
  const tone = toneOf(ticket);
  const muted = tone === 'closed' || tone === 'expired';
  // What a person needs to know at a glance; "erstellt" is the normal case and says nothing.
  const state =
    tone === 'closed'
      ? ticket.status === 'INVALIDATED'
        ? b.status.INVALIDATED
        : b.platform.CANCELLED
      : tone === 'redeemed'
        ? b.platform.REDEEMED
        : tone === 'expired'
          ? b.platform.EXPIRED
          : ticket.status !== 'CREATED'
            ? b.status[ticket.status]
            : null;
  const extra = state?.toLocaleLowerCase(intl);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-2.5 border-t border-[#243044] px-3 py-2.5 text-left transition-colors duration-tap hover:bg-white/[0.04]"
      >
        <Dot className={STATUS_DOT[ticket.status]} />
        <span className="min-w-0 flex-1">
          <span className={clsx('block truncate text-[12px] font-medium', muted ? 'text-sidebar-muted' : 'text-white')}>
            {ticket.guestName}
          </span>
          <span className="mt-px block truncate text-[11px] tabular-nums text-sidebar-muted">
            {ticket.bookingNumber || ticket.otaNumber || '–'} · {btWhen(ticket.createdAt, intl, { today: b.today, yesterday: b.yesterday })}
            {extra ? ` · ${extra}` : ''}
          </span>
        </span>
        {ticket.activationCode && <CodeChip code={ticket.activationCode} tone={tone} />}
      </button>
    </li>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-sidebar-muted">{label}</dt>
      <dd className="min-w-0 text-slate-200">{children}</dd>
    </>
  );
}

/** Open ticket: code to copy, stay, Puma state, who created it and the actions. */
export function TicketCard({
  ticket,
  canWrite,
  onCollapse,
  onPdf,
  onEdit,
  onCancel,
}: {
  ticket: BtTicket;
  canWrite: boolean;
  onCollapse?: () => void;
  onPdf: () => void;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const { m, intl } = useI18n();
  const b = m.bernticket;
  const tone = toneOf(ticket);
  const closed = tone === 'closed';
  const nights = btNights(ticket.validFrom, ticket.validTo);
  const nightsText =
    nights == null || nights < 0
      ? ''
      : nights === 0
        ? m.emmaBt.sameDay
        : nights === 1
          ? m.emmaBt.nightsOne
          : interpolate(m.emmaBt.nightsMany, { count: nights });
  const when = (iso: string | null) => btWhen(iso, intl, { today: b.today, yesterday: b.yesterday });
  // Annulled here: the Puma sync stops checking it, so an old "offen" would be stale.
  const platform =
    ticket.status === 'INVALIDATED' && ticket.platformState === 'CREATED' ? null : ticket.platformState;
  const actionable = Boolean(ticket.externalId) && !closed;

  return (
    <li className="px-3 pb-2.5 pt-1">
      <article
        className={clsx(
          'rounded-xl border p-3',
          closed ? 'border-sidebar-border/70 bg-white/[0.02]' : 'border-sidebar-border bg-white/[0.045]',
        )}
      >
        <header className="flex items-start justify-between gap-2">
          <button type="button" onClick={onCollapse} className="min-w-0 text-left" disabled={!onCollapse}>
            <span className={clsx('block truncate text-[14px] font-semibold', closed ? 'text-slate-300' : 'text-white')}>
              {ticket.guestName}
            </span>
            <span className="mt-0.5 block truncate text-[11px] tabular-nums text-sidebar-muted">
              {[
                ticket.bookingNumber ? interpolate(b.bookingLine, { number: ticket.bookingNumber }) : null,
                ticket.otaNumber ? interpolate(b.otaLine, { number: ticket.otaNumber }) : null,
              ]
                .filter(Boolean)
                .join(' · ') || '–'}
            </span>
          </button>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/[0.07] px-2 py-0.5 text-[11px] text-slate-200">
            <Dot className={STATUS_DOT[ticket.status]} />
            {b.status[ticket.status]}
          </span>
        </header>

        <div className="mt-2.5">
          {ticket.activationCode ? (
            <CodeButton code={ticket.activationCode} tone={tone} copyLabel={b.copyCode} copiedLabel={b.copied} />
          ) : (
            <p className="rounded-[10px] border border-dashed border-sidebar-border px-3 py-2 text-center text-[11px] text-sidebar-muted">
              {b.noActivationCode}
            </p>
          )}
        </div>

        <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
          <Detail label={b.fieldValid}>
            <span className="tabular-nums">{btDateRange(ticket.validFrom, ticket.validTo, intl)}</span>
            {nightsText && <span className="text-sidebar-muted"> · {nightsText}</span>}
          </Detail>
          <Detail label={b.persons}>
            <span className="tabular-nums">{ticket.ticketsAmount}</span>
          </Detail>
          {platform && (
            <Detail label={b.fieldPuma}>
              <span className="inline-flex flex-wrap items-center gap-x-1.5">
                <Dot className={PLATFORM_DOT[platform] ?? 'bg-sidebar-muted'} />
                <span>{(b.platform as Record<string, string>)[platform] ?? platform}</span>
                {platform === 'REDEEMED' && ticket.redeemedAt && (
                  <span className="tabular-nums">{btDayMonth(ticket.redeemedAt, intl)}</span>
                )}
                {ticket.platformStateUpdatedAt && (
                  <span className="text-sidebar-muted">
                    · {interpolate(b.pumaChecked, { time: when(ticket.platformStateUpdatedAt) })}
                  </span>
                )}
              </span>
            </Detail>
          )}
          <Detail label={b.fieldCreated}>
            <span className="tabular-nums">
              {btShortName(ticket.createdBy?.name)} · {when(ticket.createdAt)}
            </span>
            {ticket.source === 'IMPORTED' && <span className="text-sidebar-muted"> · {b.fromImport}</span>}
          </Detail>
        </dl>

        {actionable && (
          <div className="mt-3 flex gap-1.5">
            <button
              type="button"
              onClick={onPdf}
              className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[9px] border border-white/[0.12] bg-white/[0.04] text-[12px] text-slate-100 transition hover:bg-white/[0.09]"
            >
              <Icon name="file" size={13} />
              {b.pdf}
            </button>
            {canWrite && (
              <>
                <button
                  type="button"
                  onClick={onEdit}
                  className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[9px] border border-white/[0.12] bg-white/[0.04] text-[12px] text-slate-100 transition hover:bg-white/[0.09]"
                >
                  <Icon name="pencil" size={13} />
                  {b.edit}
                </button>
                <button
                  type="button"
                  onClick={onCancel}
                  title={b.cancelTicket}
                  aria-label={b.cancelTicket}
                  className="inline-flex h-8 w-9 items-center justify-center rounded-[9px] border border-white/[0.12] bg-white/[0.04] text-[#E3A0A0] transition hover:border-rose-400/30 hover:bg-rose-500/10"
                >
                  <Icon name="ban" size={14} />
                </button>
              </>
            )}
          </div>
        )}
      </article>
    </li>
  );
}
