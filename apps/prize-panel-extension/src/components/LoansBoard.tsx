import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LoanCatalogItemDto, RoomLoanDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { interpolate, useI18n } from '@/i18n';
import { usePermission } from '@/lib/auth-context';
import { DarkSelect } from './ui/DarkSelect';
import {
  AddButton,
  AreaHeader,
  EmptyState,
  FieldError,
  Icon,
  LoadingRows,
  Sheet,
  SheetTitle,
  btnOutlineSmall,
  btnPrimary,
  btnSecondary,
  type IconName,
} from './ui/panel-ui';

type RoomOpt = { id: string; roomNumber: string };

function formatChf(cents: number, intl: string) {
  return new Intl.NumberFormat(intl, { style: 'currency', currency: 'CHF' }).format(cents / 100);
}

function sameLocalDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** A fitting picture for the item name, a box otherwise. */
function itemIcon(name: string): IconName {
  const n = name.toLowerCase();
  if (/kabel|lade|adapter|charger|cable|stecker|plug/.test(n)) return 'plug';
  if (/schirm|umbrella/.test(n)) return 'umbrella';
  return 'box';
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
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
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
          <ul className="px-3 py-1">
            {loans.map((loan) => {
              const at = new Date(loan.loanedAt);
              const when = sameLocalDay(at, now)
                ? `${m.panel.today.toLocaleLowerCase(intl)} ${at.toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' })}`
                : at.toLocaleDateString(intl, { day: 'numeric', month: 'short' });
              const returning = returnMut.isPending && returnMut.variables === loan.id;
              return (
                <li key={loan.id} className="flex items-center gap-2.5 border-b border-[#243044] py-2.5 last:border-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#212C3D] text-[#9FB0C4]">
                    <Icon name={itemIcon(loan.catalogItem.name)} size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-medium text-[#E8EDF4]">{loan.catalogItem.name}</span>
                    <span className="block text-[11px] leading-[15px] text-sidebar-muted">
                      {interpolate(m.complaints.roomLabel, { room: loan.room.roomNumber })} ·{' '}
                      {interpolate(m.panel.depositShort, { amount: formatChf(loan.depositCents, intl) })} · {when}
                    </span>
                  </span>
                  {canWrite && (
                    <button
                      type="button"
                      className={btnOutlineSmall}
                      disabled={returning}
                      onClick={() => returnMut.mutate(loan.id)}
                    >
                      <Icon name="undo" size={12} />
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
              <p className="text-[11px] text-sidebar-muted">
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
