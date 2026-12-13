import { useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { interpolate, useI18n } from '@/i18n';
import { DarkDateInput } from '@/components/ui/DarkDateInput';
import { btNights } from '@/lib/bt-format';
import { Alert, FieldError, FieldLabel, Icon, Spinner, btInput } from './bt-ui';

export type TicketFormValues = {
  guestName: string;
  bookingNumber: string;
  otaNumber: string;
  /** YYYY-MM-DD */
  validFrom: string;
  /** YYYY-MM-DD */
  validTo: string;
  ticketsAmount: number;
};

type Errors = Partial<Record<'guestName' | 'number' | 'dates', string>>;

/**
 * New or edit ticket, laid out like the EMMA create dialog: name, numbers,
 * stay with the number of nights, persons with − / +. Problems show at the field.
 */
export function TicketForm({
  mode,
  initial,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  mode: 'create' | 'edit';
  initial: TicketFormValues;
  pending: boolean;
  error: string | null;
  onSubmit: (values: TicketFormValues) => void;
  onCancel: () => void;
}) {
  const { m } = useI18n();
  const b = m.bernticket;
  const [v, setV] = useState<TicketFormValues>(initial);
  const [errors, setErrors] = useState<Errors>({});

  const set = <K extends keyof TicketFormValues>(key: K, value: TicketFormValues[K]) => {
    setV((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({
      ...prev,
      ...(key === 'guestName' ? { guestName: undefined } : {}),
      ...(key === 'bookingNumber' || key === 'otaNumber' ? { number: undefined } : {}),
      ...(key === 'validFrom' || key === 'validTo' ? { dates: undefined } : {}),
    }));
  };

  const nights = btNights(v.validFrom, v.validTo);
  const nightsText =
    nights == null || nights < 0
      ? ''
      : nights === 0
        ? m.emmaBt.sameDay
        : nights === 1
          ? m.emmaBt.nightsOne
          : interpolate(m.emmaBt.nightsMany, { count: nights });

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    if (!v.guestName.trim()) next.guestName = b.nameRequired;
    if (mode === 'create' && !v.bookingNumber.trim() && !v.otaNumber.trim()) next.number = b.numberRequired;
    if (!v.validFrom || !v.validTo || (nights != null && nights < 0)) next.dates = b.dateOrder;
    setErrors(next);
    if (Object.keys(next).length) return;
    onSubmit({ ...v, guestName: v.guestName.replace(/\s+/g, ' ').trim(), ticketsAmount: Math.max(1, v.ticketsAmount) });
  }

  return (
    <form onSubmit={submit} noValidate className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-1.5 border-b border-sidebar-border px-2 py-2">
        <button
          type="button"
          onClick={onCancel}
          aria-label={m.common.back}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-sidebar-muted transition hover:bg-sidebar-hover hover:text-white"
        >
          <Icon name="back" size={14} />
        </button>
        <h2 className="text-[13px] font-semibold text-white">{mode === 'create' ? b.newTitle : b.editTitle}</h2>
      </header>

      <div className="panel-scroll-hidden min-h-0 flex-1 space-y-3.5 overflow-y-auto px-3 py-3">
        <div>
          <FieldLabel htmlFor="bt-name">{b.guestName}</FieldLabel>
          <input
            id="bt-name"
            className={clsx(btInput, errors.guestName && 'border-rose-400/50')}
            value={v.guestName}
            onChange={(e) => set('guestName', e.target.value)}
            autoComplete="off"
            spellCheck={false}
            autoFocus
            disabled={pending}
          />
          <FieldError>{errors.guestName}</FieldError>
        </div>

        <div>
          <div className={clsx('grid gap-2', mode === 'create' ? 'grid-cols-2' : 'grid-cols-1')}>
            <div>
              <FieldLabel htmlFor="bt-bnr">{b.bookingNumber}</FieldLabel>
              <input
                id="bt-bnr"
                className={clsx(btInput, 'tabular-nums', errors.number && 'border-rose-400/50')}
                value={v.bookingNumber}
                onChange={(e) => set('bookingNumber', e.target.value)}
                inputMode="numeric"
                autoComplete="off"
                disabled={pending}
              />
            </div>
            {mode === 'create' && (
              <div>
                <FieldLabel htmlFor="bt-ota" extra={<span className="text-[10px] text-sidebar-muted/70">{b.optional}</span>}>
                  {b.otaNumber}
                </FieldLabel>
                <input
                  id="bt-ota"
                  className={clsx(btInput, 'tabular-nums', errors.number && 'border-rose-400/50')}
                  value={v.otaNumber}
                  onChange={(e) => set('otaNumber', e.target.value)}
                  autoComplete="off"
                  disabled={pending}
                />
              </div>
            )}
          </div>
          <FieldError>{errors.number}</FieldError>
        </div>

        <div>
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0">
              <FieldLabel>{b.validFrom}</FieldLabel>
              <DarkDateInput
                size="md"
                value={v.validFrom}
                onChange={(e) => set('validFrom', e.target.value)}
                aria-label={b.validFrom}
                className="!pl-8 !pr-1.5"
                disabled={pending}
              />
            </div>
            <div className="min-w-0">
              <FieldLabel>{b.validTo}</FieldLabel>
              <DarkDateInput
                size="md"
                value={v.validTo}
                onChange={(e) => set('validTo', e.target.value)}
                aria-label={b.validTo}
                className={clsx('!pl-8 !pr-1.5', errors.dates && 'border-rose-400/50')}
                disabled={pending}
              />
            </div>
          </div>
          {errors.dates ? (
            <FieldError>{errors.dates}</FieldError>
          ) : (
            nightsText && <p className="mt-1 text-[11px] text-sidebar-muted">{nightsText}</p>
          )}
        </div>

        <div>
          <FieldLabel htmlFor="bt-pax">{b.persons}</FieldLabel>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label={m.emmaBt.fewer}
              onClick={() => set('ticketsAmount', Math.max(1, v.ticketsAmount - 1))}
              disabled={pending || v.ticketsAmount <= 1}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/[0.12] bg-white/[0.04] text-slate-100 transition hover:bg-white/[0.09] disabled:opacity-40"
            >
              <Icon name="minus" size={14} />
            </button>
            <input
              id="bt-pax"
              className={clsx(btInput, 'w-14 text-center text-[13px] font-semibold tabular-nums')}
              inputMode="numeric"
              value={String(v.ticketsAmount)}
              onChange={(e) => {
                const n = parseInt(e.target.value.replace(/[^\d]/g, ''), 10);
                set('ticketsAmount', Number.isFinite(n) ? Math.min(99, Math.max(1, n)) : 1);
              }}
              disabled={pending}
            />
            <button
              type="button"
              aria-label={m.emmaBt.more}
              onClick={() => set('ticketsAmount', Math.min(99, v.ticketsAmount + 1))}
              disabled={pending}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/[0.12] bg-white/[0.04] text-slate-100 transition hover:bg-white/[0.09] disabled:opacity-40"
            >
              <Icon name="plus" size={14} />
            </button>
          </div>
        </div>

        {error && <Alert>{error}</Alert>}
      </div>

      <footer className="shrink-0 border-t border-sidebar-border px-3 py-2.5">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-[10px] bg-action text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#4a82b5] disabled:opacity-70"
        >
          {pending ? <Spinner /> : <Icon name={mode === 'create' ? 'ticket' : 'check'} size={15} />}
          {pending ? (mode === 'create' ? b.creating : b.saving) : mode === 'create' ? b.create : b.save}
        </button>
        <p className="mt-1.5 text-center text-[11px] text-sidebar-muted">{mode === 'create' ? b.createHint : b.editHint}</p>
      </footer>
    </form>
  );
}
