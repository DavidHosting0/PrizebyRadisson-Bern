import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { interpolate, useI18n } from '@/i18n';
import { DarkDateInput } from '@/components/ui/DarkDateInput';
import {
  BT_GUEST_DATA_REQUIRED,
  BtApiError,
  btComplete2fa,
  btDownloadPdfs,
  needs2fa,
  type BtPdfGuest,
  type BtTicket,
} from '@/lib/bernticket-api';
import { Alert, Icon, Medal, Sheet, Spinner, btInput } from './bt-ui';

const secondaryBtn =
  'inline-flex h-9 flex-1 items-center justify-center rounded-[10px] border border-white/[0.12] bg-white/[0.04] text-[12px] text-slate-100 transition hover:bg-white/[0.09] disabled:opacity-50';
const primaryBtn =
  'inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-[10px] bg-action text-[12px] font-semibold text-white transition hover:bg-[#4a82b5] disabled:opacity-60';

/** "Annullieren?" — Puma cancels the code for good. */
export function CancelSheet({
  ticket,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  ticket: BtTicket;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { m } = useI18n();
  const b = m.bernticket;
  return (
    <Sheet onClose={onClose} busy={busy} label={b.cancelTitle}>
      <Medal icon="ban" tone="danger" />
      <h3 className="text-[14px] font-semibold text-white">{b.cancelTitle}</h3>
      <p className="mt-1 text-[12px] leading-relaxed text-sidebar-muted">
        {ticket.activationCode
          ? interpolate(b.cancelText, { name: ticket.guestName, code: ticket.activationCode })
          : interpolate(b.cancelTextNoCode, { name: ticket.guestName })}
      </p>
      {error && (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      )}
      <div className="mt-4 flex gap-2">
        <button type="button" className={secondaryBtn} onClick={onClose} disabled={busy} autoFocus>
          {b.cancelNo}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-[10px] bg-danger text-[12px] font-semibold text-white transition hover:bg-[#b34f4f] disabled:opacity-60"
        >
          {busy && <Spinner />}
          {busy ? b.cancelling : b.cancelYes}
        </button>
      </div>
    </Sheet>
  );
}

/** Puma asks for the 2FA code (sent by mail); any signed-in user may enter it. */
export function TwoFaSheet({ onDone, onClose }: { onDone: () => void | Promise<void>; onClose: () => void }) {
  const { m } = useI18n();
  const b = m.bernticket;
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setPending(true);
    setErr(null);
    try {
      await btComplete2fa(code);
    } catch (ex) {
      setPending(false);
      setErr(ex instanceof Error && ex.message ? ex.message : b.twoFaError);
      return;
    }
    setPending(false);
    await onDone();
  }

  return (
    <Sheet onClose={onClose} busy={pending} label={b.twoFaTitle} layer={10}>
      <form onSubmit={(e) => void submit(e)}>
        <Medal icon="lock" tone="info" />
        <h3 className="text-[14px] font-semibold text-white">{b.twoFaTitle}</h3>
        <p className="mt-1 text-[12px] leading-relaxed text-sidebar-muted">{b.twoFaDescription}</p>
        <input
          className={clsx(btInput, 'mt-3 h-11 text-center font-mono text-[18px] tracking-[0.3em]')}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={b.twoFaCodePlaceholder}
          autoComplete="one-time-code"
          inputMode="numeric"
          autoFocus
          disabled={pending}
        />
        {err && (
          <div className="mt-2.5">
            <Alert>{err}</Alert>
          </div>
        )}
        <div className="mt-4 flex gap-2">
          <button type="button" className={secondaryBtn} onClick={onClose} disabled={pending}>
            {m.common.cancel}
          </button>
          <button type="submit" className={primaryBtn} disabled={pending || !code.trim()}>
            {pending && <Spinner />}
            {b.twoFaConfirm}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

const emptyGuest = (): BtPdfGuest => ({ guestFirstName: '', guestName: '', guestBirthDate: '' });

/**
 * Ticket PDFs, as on the website: download right away (one PDF per person).
 * When Puma has fewer tickets than persons it needs first name, name and birth
 * date per ticket; the missing tickets are added first.
 */
export function PdfSheet({
  ticket,
  onNeedTwoFa,
  onDone,
  onClose,
}: {
  ticket: BtTicket;
  /** Puma wants a 2FA code first; `retry` runs the same download again afterwards. */
  onNeedTwoFa: (retry: () => void) => void;
  onDone: () => void;
  onClose: () => void;
}) {
  const { m } = useI18n();
  const b = m.bernticket;
  const required = Math.max(1, ticket.ticketsAmount || 1);
  const [phase, setPhase] = useState<'loading' | 'guests' | 'error'>('loading');
  const [guests, setGuests] = useState<BtPdfGuest[]>(() => Array.from({ length: required }, emptyGuest));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const guestsRef = useRef(guests);
  guestsRef.current = guests;

  const run = useCallback(
    async (withGuests: boolean) => {
      setBusy(true);
      setError(null);
      if (!withGuests) setPhase('loading');
      try {
        await btDownloadPdfs(ticket, withGuests ? guestsRef.current : undefined);
        setBusy(false);
        onDone();
      } catch (e) {
        setBusy(false);
        if (needs2fa(e)) {
          onNeedTwoFa(() => void run(withGuests));
          return;
        }
        if (e instanceof BtApiError && e.code === BT_GUEST_DATA_REQUIRED) {
          setPhase('guests');
          if (withGuests) setError(e.message || b.pdfFailed);
          return;
        }
        if (!withGuests) setPhase('error');
        setError(e instanceof Error && e.message ? e.message : b.pdfFailed);
      }
    },
    [b.pdfFailed, onDone, onNeedTwoFa, ticket],
  );

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run(false);
  }, [run]);

  const update = (i: number, patch: Partial<BtPdfGuest>) =>
    setGuests((prev) => prev.map((g, j) => (j === i ? { ...g, ...patch } : g)));

  function submitGuests(e: FormEvent) {
    e.preventDefault();
    if (guests.some((g) => !g.guestFirstName.trim() || !g.guestName.trim() || !g.guestBirthDate)) {
      setError(b.pdfGuestsIncomplete);
      return;
    }
    void run(true);
  }

  if (phase !== 'guests') {
    return (
      <Sheet onClose={onClose} busy={busy} label={b.pdfTitle}>
        <Medal icon="file" tone="info" />
        <h3 className="text-[14px] font-semibold text-white">{b.pdfTitle}</h3>
        <p className="mt-0.5 truncate text-[12px] text-sidebar-muted">{ticket.guestName}</p>
        {phase === 'loading' ? (
          <p className="mt-3 flex items-center gap-2 text-[12px] text-slate-300" role="status">
            <Spinner />
            {b.pdfLoading}
          </p>
        ) : (
          <>
            <div className="mt-3">
              <Alert>{error ?? b.pdfFailed}</Alert>
            </div>
            <div className="mt-4 flex gap-2">
              <button type="button" className={secondaryBtn} onClick={onClose}>
                {b.close}
              </button>
              <button type="button" className={primaryBtn} onClick={() => void run(false)}>
                <Icon name="refresh" size={13} />
                {m.common.retry}
              </button>
            </div>
          </>
        )}
      </Sheet>
    );
  }

  return (
    <Sheet onClose={onClose} busy={busy} label={b.pdfGuestsTitle}>
      <form onSubmit={submitGuests} noValidate>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[14px] font-semibold text-white">{b.pdfGuestsTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={b.close}
            className="-mr-1.5 -mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sidebar-muted transition hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <Icon name="x" size={14} />
          </button>
        </div>
        <p className="mt-1 text-[12px] leading-relaxed text-sidebar-muted">
          {required === 1 ? b.pdfGuestsHintOne : interpolate(b.pdfGuestsHint, { count: required })}
        </p>
        <div className="mt-3 space-y-2.5">
          {guests.map((g, i) => (
            <fieldset key={i} className="rounded-xl border border-sidebar-border p-2.5" disabled={busy}>
              {required > 1 && (
                <legend className="px-1 text-[11px] text-sidebar-muted">{interpolate(b.pdfTicketN, { n: i + 1 })}</legend>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  className={btInput}
                  placeholder={b.firstName}
                  aria-label={b.firstName}
                  value={g.guestFirstName}
                  onChange={(e) => update(i, { guestFirstName: e.target.value })}
                  autoFocus={i === 0}
                />
                <input
                  className={btInput}
                  placeholder={b.lastName}
                  aria-label={b.lastName}
                  value={g.guestName}
                  onChange={(e) => update(i, { guestName: e.target.value })}
                />
              </div>
              <div className="mt-1.5">
                <span className="mb-0.5 block text-[11px] text-sidebar-muted">{b.birthDate}</span>
                <DarkDateInput
                  size="md"
                  value={g.guestBirthDate}
                  onChange={(e) => update(i, { guestBirthDate: e.target.value })}
                  aria-label={b.birthDate}
                  title={b.birthDate}
                />
              </div>
            </fieldset>
          ))}
        </div>
        {error && (
          <div className="mt-2.5">
            <Alert>{error}</Alert>
          </div>
        )}
        <div className="sticky -bottom-4 -mx-4 -mb-4 mt-3 bg-[#202A39] px-4 pb-4 pt-2.5">
          <button type="submit" className={clsx(primaryBtn, 'w-full')} disabled={busy}>
            {busy ? <Spinner /> : <Icon name="download" size={13} />}
            {busy ? b.pdfLoading : b.pdfCreateAndDownload}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
