'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import {
  BERN_TICKET_REMAINING_IDS_HEADER,
  type BernTicketDto,
  type BernTicketPdfBody,
  type BernTicketPdfGuest,
} from '@housekeeping/shared';
import { apiResponse } from '@/lib/api';
import { APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { DateInput } from '@/components/ui/DateInput';
import { btError, filenameFrom, needs2FA, saveBlob } from '@/lib/bernticket';
import { BT_BTN_PRIMARY, BT_BTN_SECONDARY, BtAlert, BtDialog, BtField, TwoFactorDialog } from './BtDialog';

const GUEST_DATA_REQUIRED = 'GUEST_DATA_REQUIRED';
const emptyGuest = (): BernTicketPdfGuest => ({ guestFirstName: '', guestName: '', guestBirthDate: '' });

type Outcome = { ok: true } | { ok: false; error: unknown };

/**
 * Ticket PDFs, as in the former gateway: first try to download right away (one
 * PDF per person). When Puma has fewer tickets than persons, ask for first
 * name, name and birth date per ticket; the missing tickets are added first.
 */
export function PdfDialog({ ticket, onClose }: { ticket: BernTicketDto; onClose: () => void }) {
  const t = useTranslations('bernticket');
  const required = Math.max(1, ticket.ticketsAmount || 1);
  const [phase, setPhase] = useState<'direct' | 'guests' | '2fa'>('direct');
  const [guests, setGuests] = useState<BernTicketPdfGuest[]>(() => Array.from({ length: required }, emptyGuest));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lastAttempt = useRef<'direct' | 'guests'>('direct');

  const downloadAll = useCallback(
    async (withGuests: boolean): Promise<Outcome> => {
      const base: BernTicketPdfBody = { desiredTicketCount: required };
      if (withGuests) {
        const entries = guests.map((g) => ({
          guestFirstName: g.guestFirstName.trim(),
          guestName: g.guestName.trim(),
          guestBirthDate: g.guestBirthDate,
        }));
        base.guestEntries = entries;
        Object.assign(base, entries[0]);
      }
      const one = async (extra?: BernTicketPdfBody) => {
        const res = await apiResponse(`/bernticket/tickets/${ticket.id}/pdf`, {
          method: 'POST',
          body: JSON.stringify({ ...base, ...extra }),
        });
        const remaining = (res.headers.get(BERN_TICKET_REMAINING_IDS_HEADER) ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        saveBlob(await res.blob(), filenameFrom(res, `bernticket-${ticket.id}.pdf`));
        return remaining;
      };
      try {
        const remaining = await one();
        // Only the first list: every ticket id is fetched exactly once.
        for (const id of remaining.slice(0, Math.max(0, required - 1))) {
          await one({ ticketIdOverride: id });
        }
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e };
      }
    },
    [guests, required, ticket.id],
  );

  const run = useCallback(
    async (withGuests: boolean) => {
      lastAttempt.current = withGuests ? 'guests' : 'direct';
      setBusy(true);
      setError('');
      const out = await downloadAll(withGuests);
      setBusy(false);
      if (out.ok) {
        onClose();
        return;
      }
      const err = btError(out.error, t('pdf.failed'));
      if (needs2FA(out.error)) {
        setPhase('2fa');
      } else if (err.code === GUEST_DATA_REQUIRED) {
        setPhase('guests');
      } else {
        setError(err.message);
      }
    },
    [downloadAll, onClose, t],
  );

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run(false);
  }, [run]);

  const submitGuests = () => {
    const incomplete = guests.some((g) => !g.guestFirstName.trim() || !g.guestName.trim() || !g.guestBirthDate);
    if (incomplete) {
      setError(t('pdf.guestsIncomplete', { count: required }));
      return;
    }
    void run(true);
  };

  if (phase === '2fa') {
    return (
      <TwoFactorDialog
        onCancel={onClose}
        onDone={() => {
          setPhase(lastAttempt.current);
          void run(lastAttempt.current === 'guests');
        }}
      />
    );
  }

  if (phase === 'direct') {
    return (
      <BtDialog
        title={t('pdf.title')}
        subtitle={ticket.guestName}
        onClose={onClose}
        busy={busy}
        width="max-w-sm"
        footer={
          !busy && error ? (
            <button type="button" className={BT_BTN_SECONDARY} onClick={onClose}>
              {t('close')}
            </button>
          ) : undefined
        }
      >
        {busy ? <p className="text-slate-300">{t('pdf.loading')}</p> : error ? <BtAlert>{error}</BtAlert> : null}
      </BtDialog>
    );
  }

  const update = (i: number, patch: Partial<BernTicketPdfGuest>) =>
    setGuests((prev) => prev.map((g, j) => (j === i ? { ...g, ...patch } : g)));

  return (
    <BtDialog
      title={t('pdf.guestsTitle')}
      subtitle={t('pdf.guestsHint', { count: required })}
      onClose={onClose}
      busy={busy}
      width="max-w-2xl"
      footer={
        <>
          <button type="button" className={BT_BTN_SECONDARY} onClick={onClose} disabled={busy}>
            {t('cancel')}
          </button>
          <button type="submit" form="bt-pdf-guests" className={BT_BTN_PRIMARY} disabled={busy}>
            {busy ? t('pdf.loading') : t('pdf.createAndDownload')}
          </button>
        </>
      }
    >
      <form
        id="bt-pdf-guests"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submitGuests();
        }}
      >
        {guests.map((g, i) => (
          <fieldset key={i} className="rounded-btn border border-sidebar-border/60 p-3">
            <legend className="px-1 text-xs text-sidebar-muted">{t('pdf.ticketN', { n: i + 1 })}</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              <BtField label={t('pdf.firstName')}>
                <input
                  value={g.guestFirstName}
                  onChange={(e) => update(i, { guestFirstName: e.target.value })}
                  className={clsx(APP_DARK_INPUT, 'w-full py-2')}
                />
              </BtField>
              <BtField label={t('pdf.lastName')}>
                <input
                  value={g.guestName}
                  onChange={(e) => update(i, { guestName: e.target.value })}
                  className={clsx(APP_DARK_INPUT, 'w-full py-2')}
                />
              </BtField>
              <BtField label={t('pdf.birthDate')}>
                <DateInput value={g.guestBirthDate} onChange={(e) => update(i, { guestBirthDate: e.target.value })} />
              </BtField>
            </div>
          </fieldset>
        ))}
        {error && <BtAlert>{error}</BtAlert>}
      </form>
    </BtDialog>
  );
}
