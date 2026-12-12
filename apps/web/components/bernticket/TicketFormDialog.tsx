'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import type { BernTicketDto, BernTicketType } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { DateInput } from '@/components/ui/DateInput';
import { btError, todayIso } from '@/lib/bernticket';
import { BT_BTN_PRIMARY, BT_BTN_SECONDARY, BtAlert, BtDialog, BtField, useTwoFactorGate } from './BtDialog';

/**
 * New ticket (no `ticket`) or edit. Creating shows the activation code after
 * Puma accepted it, with the PDF as the next step (as in the former gateway).
 */
export function TicketFormDialog({
  ticket,
  onClose,
  onSaved,
  onPdf,
}: {
  ticket?: BernTicketDto;
  onClose: () => void;
  onSaved: (t: BernTicketDto) => void;
  onPdf?: (t: BernTicketDto) => void;
}) {
  const t = useTranslations('bernticket');
  const editing = Boolean(ticket);
  const gate = useTwoFactorGate();

  const [guestName, setGuestName] = useState(ticket?.guestName ?? '');
  const [bookingNumber, setBookingNumber] = useState(ticket?.bookingNumber ?? '');
  const [otaNumber, setOtaNumber] = useState(ticket?.otaNumber ?? '');
  const [validFrom, setValidFrom] = useState(ticket?.validFrom ?? todayIso());
  const [validTo, setValidTo] = useState(ticket?.validTo ?? todayIso(1));
  const [amount, setAmount] = useState(String(ticket?.ticketsAmount ?? 1));
  const [ticketType, setTicketType] = useState<BernTicketType>('SINGLE');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<BernTicketDto | null>(null);

  const ticketsAmount = Math.max(1, parseInt(amount, 10) || 1);

  const save = async () => {
    setError('');
    if (!guestName.trim()) {
      setError(t('form.nameRequired'));
      return;
    }
    if (!editing && !bookingNumber.trim() && !otaNumber.trim()) {
      setError(t('form.numberRequired'));
      return;
    }
    if (validFrom && validTo && validTo < validFrom) {
      setError(t('form.dateOrder'));
      return;
    }
    setBusy(true);
    try {
      const saved = editing
        ? await api<BernTicketDto>(`/bernticket/tickets/${ticket!.id}`, {
            method: 'PUT',
            body: JSON.stringify({
              guestName: guestName.trim(),
              bookingNumber: bookingNumber.trim() || undefined,
              validFrom,
              validTo,
              ticketsAmount,
              ticketType,
            }),
          })
        : await api<BernTicketDto>('/bernticket/tickets', {
            method: 'POST',
            body: JSON.stringify({
              guestName: guestName.trim(),
              bookingNumber: bookingNumber.trim() || undefined,
              otaNumber: otaNumber.trim() || undefined,
              validFrom,
              validTo,
              ticketsAmount,
            }),
          });
      onSaved(saved);
      if (editing) onClose();
      else setCreated(saved);
    } catch (e) {
      if (!gate.guard(e, () => void save())) setError(btError(e, t('form.saveFailed')).message);
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <BtDialog
        title={t('form.createdTitle')}
        subtitle={created.guestName}
        onClose={onClose}
        footer={
          <>
            <button type="button" className={BT_BTN_SECONDARY} onClick={onClose}>
              {t('close')}
            </button>
            {onPdf && (
              <button type="button" className={BT_BTN_PRIMARY} onClick={() => onPdf(created)}>
                {t('action.pdf')}
              </button>
            )}
          </>
        }
      >
        <div className="space-y-3">
          <BtAlert tone="success">{t('form.createdText')}</BtAlert>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <dt className="text-sidebar-muted">{t('col.activationCode')}</dt>
            <dd className="font-mono text-base text-white">{created.activationCode ?? '–'}</dd>
            <dt className="text-sidebar-muted">{t('col.booking')}</dt>
            <dd className="text-slate-200">{created.bookingNumber ?? created.otaNumber ?? '–'}</dd>
            <dt className="text-sidebar-muted">{t('col.persons')}</dt>
            <dd className="text-slate-200">{created.ticketsAmount}</dd>
          </dl>
        </div>
      </BtDialog>
    );
  }

  return (
    <>
      <BtDialog
        title={editing ? t('form.editTitle') : t('form.newTitle')}
        subtitle={editing ? t('form.editHint') : t('form.newHint')}
        onClose={onClose}
        busy={busy}
        width="max-w-xl"
        footer={
          <>
            <button type="button" className={BT_BTN_SECONDARY} onClick={onClose} disabled={busy}>
              {t('cancel')}
            </button>
            <button type="submit" form="bt-ticket-form" className={BT_BTN_PRIMARY} disabled={busy}>
              {busy ? t('saving') : editing ? t('save') : t('form.create')}
            </button>
          </>
        }
      >
        <form
          id="bt-ticket-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <BtField label={t('form.guestName')}>
            <input
              autoFocus
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Max Mustermann"
              className={clsx(APP_DARK_INPUT, 'w-full py-2')}
            />
          </BtField>
          <div className="grid gap-4 sm:grid-cols-2">
            <BtField label={t('form.bookingNumber')}>
              <input
                value={bookingNumber}
                onChange={(e) => setBookingNumber(e.target.value)}
                placeholder="15123528"
                className={clsx(APP_DARK_INPUT, 'w-full py-2')}
              />
            </BtField>
            {editing ? (
              <BtField label={t('form.ticketType')}>
                <select
                  value={ticketType}
                  onChange={(e) => setTicketType(e.target.value as BernTicketType)}
                  className={clsx(APP_DARK_INPUT, 'w-full py-2')}
                >
                  <option value="SINGLE">{t('type.SINGLE')}</option>
                  <option value="GROUP">{t('type.GROUP')}</option>
                </select>
              </BtField>
            ) : (
              <BtField label={t('form.otaNumber')}>
                <input
                  value={otaNumber}
                  onChange={(e) => setOtaNumber(e.target.value)}
                  placeholder="OTA-67890"
                  className={clsx(APP_DARK_INPUT, 'w-full py-2')}
                />
              </BtField>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6rem]">
            <BtField label={t('form.validFrom')}>
              <DateInput value={validFrom} onChange={(e) => setValidFrom(e.target.value)} />
            </BtField>
            <BtField label={t('form.validTo')}>
              <DateInput value={validTo} min={validFrom} onChange={(e) => setValidTo(e.target.value)} />
            </BtField>
            <BtField label={t('form.persons')}>
              <input
                type="number"
                min={1}
                max={50}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={clsx(APP_DARK_INPUT, 'w-full py-2 tabular-nums')}
              />
            </BtField>
          </div>
          {error && <BtAlert>{error}</BtAlert>}
        </form>
      </BtDialog>
      {gate.dialog}
    </>
  );
}
