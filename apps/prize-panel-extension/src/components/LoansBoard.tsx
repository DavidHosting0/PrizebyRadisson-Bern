import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LoanCatalogItemDto, RoomLoanDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { interpolate, useI18n, type ExtensionMessages } from '@/i18n';
import { usePermission } from '@/lib/auth-context';
import { loanLook } from '@/lib/topics';
import { DarkSelect } from './ui/DarkSelect';
import {
  AddButton,
  AreaHeader,
  EmptyState,
  FieldError,
  Icon,
  LoadingRows,
  RoomBadge,
  Sheet,
  SheetTitle,
  TintTile,
  btnOutlineSmall,
  btnPrimary,
  btnSecondary,
} from './ui/panel-ui';

type RoomOpt = { id: string; roomNumber: string };

function formatChf(cents: number, intl: string) {
  return new Intl.NumberFormat(intl, { style: 'currency', currency: 'CHF', maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
}

function sameLocalDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "Seit heute, 14:05", "Seit gestern", "Seit 3 Tagen": how long it is out, not a date to work out. */
function since(at: Date, now: Date, intl: string, m: ExtensionMessages) {
  if (sameLocalDay(at, now)) return interpolate(m.loans.sinceToday, { time: at.toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' }) });
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  return days === 1 ? m.loans.sinceYesterday : interpolate(m.loans.sinceDays, { count: days });
}

export function LoansBoard() {
  const { m, intl } = useI18n();
  const canWrite = usePermission('LOANS_WRITE');
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [roomId, setRoomId] = useState('');
  const [catalogItemId, setCatalogItemId] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const loansQ = useQuery({
    queryKey: ['loans', 'active'],
    queryFn: () => api<RoomLoanDto[]>('/loans?active=1'),
  });

  const catalogQ = useQuery({
    queryKey: ['loans', 'catalog'],
    queryFn: () => api<LoanCatalogItemDto[]>('/loans/catalog'),
    enabled: showForm,
  });

  const roomsQ = useQuery({
    queryKey: ['rooms', 'list'],
    queryFn: () => api<RoomOpt[]>('/rooms'),
    enabled: showForm,
  });

  const roomOptions = useMemo(
    () =>
      [...(roomsQ.data ?? [])]
        .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, 'de', { numeric: true }))
        .map((r) => ({ value: r.id, label: r.roomNumber })),
    [roomsQ.data],
  );

  const catalogOptions = useMemo(
    () =>
      (catalogQ.data ?? []).map((i) => ({
        value: i.id,
        label: i.name,
        hint: formatChf(i.depositCents, intl),
      })),
    [catalogQ.data, intl],
  );

  const selected = (catalogQ.data ?? []).find((i) => i.id === catalogItemId);

  const closeForm = () => {
    setShowForm(false);
    setErr(null);
  };

  const createMut = useMutation({
    mutationFn: () =>
      api('/loans', {
        method: 'POST',
        body: JSON.stringify({ roomId, catalogItemId }),
      }),
    onSuccess: () => {
      setShowForm(false);
      setRoomId('');
      setCatalogItemId('');
      setErr(null);
      qc.invalidateQueries({ queryKey: ['loans'] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const returnMut = useMutation({
    mutationFn: (id: string) => api(`/loans/${id}/return`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['loans'] }),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!roomId || !catalogItemId) {
      setErr(m.loans.selectRequired);
      return;
    }
    createMut.mutate();
  }

  const loans = loansQ.data ?? [];
  const now = new Date();

  return (
    <div className="flex h-full min-h-0 flex-col bg-p-canvas">
      <AreaHeader
        title={m.nav.loansTitle}
        actions={canWrite ? <AddButton label={m.loans.lend} onClick={() => setShowForm(true)} /> : undefined}
      />

      <div className="panel-scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {loansQ.isLoading ? (
          <LoadingRows rows={3} />
        ) : loans.length === 0 ? (
          <EmptyState icon="box" text={m.loans.empty} />
        ) : (
          <ul className="rows mx-2 mb-2.5">
            {loans.map((loan) => {
              const at = new Date(loan.loanedAt);
              const returning = returnMut.isPending && returnMut.variables === loan.id;
              return (
                <li key={loan.id} className="flex items-center gap-2.5 px-1.5 py-2.5">
                  <TintTile look={loanLook(loan.catalogItem.name)} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold leading-[18px] tracking-[-0.01em] text-p-text">{loan.catalogItem.name}</span>
                    <span className="mt-1 flex items-center gap-1.5">
                      <RoomBadge number={loan.room.roomNumber} className="!h-[22px] !min-w-[38px] !rounded-[7px] !text-[12px]" />
                      <span className="t-green inline-flex h-[22px] items-center gap-1 rounded-[7px] px-1.5 text-[11.5px] font-semibold" title={interpolate(m.loans.deposit, { amount: formatChf(loan.depositCents, intl) })}>
                        <Icon name="coins" size={14} />
                        {formatChf(loan.depositCents, intl)}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-[11px] leading-[14px] text-p-muted" title={at.toLocaleString(intl)}>
                      {since(at, now, intl, m)}
                    </span>
                  </span>
                  {canWrite && (
                    <button type="button" className={btnOutlineSmall} disabled={returning} onClick={() => returnMut.mutate(loan.id)}>
                      <Icon name="undo" size={15} />
                      {m.loans.returnItem}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {showForm && canWrite && (
        <Sheet onClose={closeForm} busy={createMut.isPending} label={m.loans.lend}>
          <SheetTitle title={m.loans.lend} onClose={closeForm} closeLabel={m.panel.close} />
          <form className="space-y-2.5" onSubmit={onSubmit}>
            <DarkSelect value={roomId} onChange={setRoomId} options={roomOptions} placeholder={m.loans.roomPlaceholder} maxListHeight={140} inline />
            <DarkSelect
              value={catalogItemId}
              onChange={setCatalogItemId}
              options={catalogOptions}
              placeholder={m.loans.itemPlaceholder}
              maxListHeight={140} inline
            />
            {selected && (
              <p className="text-[11px] text-p-muted">
                {interpolate(m.loans.deposit, { amount: formatChf(selected.depositCents, intl) })}
              </p>
            )}
            <FieldError>{err}</FieldError>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button type="button" className={btnSecondary} onClick={closeForm}>
                {m.common.cancel}
              </button>
              <button type="submit" className={btnPrimary} disabled={createMut.isPending}>
                {m.loans.save}
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </div>
  );
}
