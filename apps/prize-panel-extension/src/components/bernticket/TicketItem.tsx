import clsx from 'clsx';
import { interpolate, useI18n } from '@/i18n';
import type { BtTicket } from '@/lib/bernticket-api';
import { btShortName, btWhen } from '@/lib/bt-format';
import { CodeButton, Icon, toneOf, type IconName } from './bt-ui';

const day = (iso: string | null, intl: string, withMonth = true) => {
  const d = iso ? new Date(`${iso.slice(0, 10)}T12:00:00`) : null;
  return d ? d.toLocaleDateString(intl, withMonth ? { day: 'numeric', month: 'long' } : { day: 'numeric' }) : '';
};

/** "28. bis 30. Dezember", in other languages as they write it. */
function stay(t: BtTicket, intl: string): string {
  const same = t.validFrom?.slice(0, 10) === t.validTo?.slice(0, 10);
  if (same) return day(t.validFrom, intl);
  if (!intl.startsWith('de') && t.validFrom && t.validTo) {
    const at = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`);
    return new Intl.DateTimeFormat(intl, { day: 'numeric', month: 'long' }).formatRange(at(t.validFrom), at(t.validTo));
  }
  const oneMonth = t.validFrom?.slice(0, 7) === t.validTo?.slice(0, 7);
  return `${day(t.validFrom, intl, !oneMonth)}${oneMonth && !day(t.validFrom, intl, false).endsWith('.') ? '.' : ''} bis ${day(t.validTo, intl)}`;
}

const STATE_COLOR = { open: 'text-p-muted', redeemed: 'text-p-green', expired: 'text-p-muted', closed: 'text-p-red' } as const;

/** One line in the list: guest, booking and time; the code at the right, its state below only if there is something to say. */
export function TicketRow({ ticket, onOpen, withDay }: { ticket: BtTicket; onOpen: () => void; withDay?: boolean }) {
  const { m, intl } = useI18n();
  const b = m.bernticket;
  const tone = toneOf(ticket);
  const muted = tone === 'closed' || tone === 'expired';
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
  const time = withDay
    ? btWhen(ticket.createdAt, intl, { today: b.today, yesterday: b.yesterday })
    : new Date(ticket.createdAt).toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' });
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 px-3 py-[9px] text-left transition-colors duration-tap hover:bg-p-hover">
        <span className="min-w-0 flex-1">
          <span className={clsx('block truncate text-[12.5px] font-medium leading-[17px]', muted ? 'text-p-muted' : 'text-p-text')}>{ticket.guestName}</span>
          <span className="block truncate text-[11px] leading-[15px] tabular-nums text-p-muted">
            {ticket.bookingNumber || ticket.otaNumber || '–'} · {time}
          </span>
        </span>
        {ticket.activationCode && (
          <span className="shrink-0 text-right">
            <span className={clsx('block text-[12.5px] font-semibold leading-[17px]', muted ? 'text-p-muted line-through' : 'text-p-text')}>{ticket.activationCode}</span>
            {state && <span className={clsx('block text-[11px] leading-[15px] first-letter:uppercase', STATE_COLOR[tone])}>{state}</span>}
          </span>
        )}
      </button>
    </li>
  );
}

function Action({ icon, label, onClick, red }: { icon: IconName; label: string; onClick: () => void; red?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'flex h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[11px] text-[11.5px] font-medium transition',
        red ? 'text-p-red hover:bg-p-red-bg' : 'text-p-text hover:bg-p-hover',
      )}
    >
      <Icon name={icon} size={20} className={red ? '' : 'text-[color:var(--p-icon)]'} />
      <span className="max-w-full truncate">{label}</span>
    </button>
  );
}

/** Open ticket: who and when, the code to copy, what happened with it, and what can be done. */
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
  const when = (iso: string | null) => btWhen(iso, intl, { today: b.today, yesterday: b.yesterday });
  const people = ticket.ticketsAmount === 1 ? b.onePerson : `${ticket.ticketsAmount} ${b.persons}`;
  const state = closed
    ? ticket.status === 'INVALIDATED'
      ? b.status.INVALIDATED
      : b.stateCancelled
    : tone === 'redeemed'
      ? ticket.redeemedAt
        ? interpolate(b.stateRedeemedOn, { date: day(ticket.redeemedAt, intl) })
        : b.stateRedeemed
      : tone === 'expired'
        ? b.stateExpired
        : ticket.status === 'PRINTED'
          ? b.statePrinted
          : b.stateOpen;
  const number = ticket.bookingNumber
    ? interpolate(b.bookingLine, { number: ticket.bookingNumber })
    : ticket.otaNumber
      ? interpolate(b.otaLine, { number: ticket.otaNumber })
      : null;
  return (
    <li>
      <article className="px-3 pb-1.5 pt-3">
        <button type="button" onClick={onCollapse} className="flex w-full items-start gap-2 text-left" disabled={!onCollapse}>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold leading-5 tracking-[-0.012em] text-p-text">{ticket.guestName}</span>
            <span className="block text-[12px] leading-[17px] text-p-muted">
              {stay(ticket, intl)}, {people}
            </span>
          </span>
          {onCollapse && <Icon name="x" size={12} className="mt-1 text-p-muted" />}
        </button>

        <div className="mt-2.5">
          {ticket.activationCode ? (
            <CodeButton code={ticket.activationCode} tone={tone} copyLabel={b.copyCode} copiedLabel={b.copied} />
          ) : (
            <p className="rounded-[11px] bg-p-tile px-3 py-3 text-center text-[12px] text-p-muted">{b.noActivationCode}</p>
          )}
        </div>

        <p
          className={clsx('mt-2.5 text-[12.5px] font-medium leading-[17px]', tone === 'open' || tone === 'expired' ? 'text-p-text' : STATE_COLOR[tone])}
          title={ticket.platformStateUpdatedAt ? `Puma ${interpolate(b.pumaChecked, { time: when(ticket.platformStateUpdatedAt) })}` : undefined}
        >
          {state}
        </p>
        <p className="text-[11.5px] leading-4 text-p-muted">
          {number}
          {number && <br />}
          {interpolate(ticket.source === 'IMPORTED' ? b.importedBy : b.createdBy, { name: btShortName(ticket.createdBy?.name), time: when(ticket.createdAt) })}
        </p>

        {Boolean(ticket.externalId) && !closed && (
          <div className="-mx-1 mt-2 flex gap-1 border-t border-p-line pt-1.5">
            <Action icon="file" label={b.pdf} onClick={onPdf} />
            {canWrite && <Action icon="pencil" label={b.edit} onClick={onEdit} />}
            {canWrite && <Action icon="ban" label={b.cancelTicket} onClick={onCancel} red />}
          </div>
        )}
      </article>
    </li>
  );
}
