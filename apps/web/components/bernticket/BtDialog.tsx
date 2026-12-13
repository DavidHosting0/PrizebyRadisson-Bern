'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { btError, needs2FA } from '@/lib/bernticket';

export const BT_BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-btn bg-action px-4 py-2 text-sm font-semibold text-white hover:bg-action/90 disabled:opacity-50';
export const BT_BTN_SECONDARY =
  'inline-flex items-center justify-center gap-1.5 rounded-btn border border-sidebar-border px-4 py-2 text-sm text-slate-200 hover:bg-white/5 disabled:opacity-50';

/** Dark modal shell; Escape and the backdrop close it unless `busy`. */
export function BtDialog({
  title,
  subtitle,
  onClose,
  busy,
  width = 'max-w-lg',
  footer,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  busy?: boolean;
  width?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className={clsx(APP_DARK_CARD, 'flex max-h-[90vh] w-full flex-col shadow-lift focus:outline-none', width)}
      >
        <div className="border-b border-sidebar-border/60 px-5 py-4">
          <h2 className="text-base font-semibold text-white">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-sidebar-muted">{subtitle}</p>}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-sm">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-sidebar-border/60 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function BtField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-sidebar-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-sidebar-muted">{hint}</span>}
    </label>
  );
}

export function BtAlert({ tone = 'error', children }: { tone?: 'error' | 'info' | 'success'; children: ReactNode }) {
  return (
    <p
      className={clsx(
        'rounded-btn border px-3 py-2 text-sm',
        tone === 'error' && 'border-danger/40 bg-danger/10 text-[#F2B8B8]',
        tone === 'info' && 'border-sidebar-border bg-sidebar-hover/40 text-slate-300',
        tone === 'success' && 'border-success/40 bg-success/10 text-[#B7E4C7]',
      )}
    >
      {children}
    </p>
  );
}

/**
 * Puma asked for a 2FA code (e-mail or app). Any user may enter it; the login
 * is then shared by everyone until it expires.
 */
export function TwoFactorDialog({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const t = useTranslations('bernticket');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await api('/bernticket/complete-2fa', { method: 'POST', body: JSON.stringify({ code: code.trim() }) });
      onDone();
    } catch (e) {
      setError(btError(e, t('twoFactor.failed')).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BtDialog
      title={t('twoFactor.title')}
      subtitle={t('twoFactor.subtitle')}
      onClose={onCancel}
      busy={busy}
      width="max-w-sm"
      footer={
        <>
          <button type="button" className={BT_BTN_SECONDARY} onClick={onCancel} disabled={busy}>
            {t('cancel')}
          </button>
          <button type="submit" form="bt-2fa" className={BT_BTN_PRIMARY} disabled={busy || code.trim().length < 4}>
            {busy ? t('twoFactor.checking') : t('twoFactor.confirm')}
          </button>
        </>
      }
    >
      <form
        id="bt-2fa"
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <BtField label={t('twoFactor.code')}>
          <input
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className={clsx(APP_DARK_INPUT, 'w-full py-2 text-center text-lg tracking-[0.3em]')}
            placeholder="123456"
          />
        </BtField>
        {error && <BtAlert>{error}</BtAlert>}
      </form>
    </BtDialog>
  );
}

/**
 * For actions that can hit Puma's 2FA: `guard(error, retry)` opens the code
 * dialog and retries after a valid code. Render `dialog` somewhere.
 */
export function useTwoFactorGate() {
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const guard = (e: unknown, again: () => void): boolean => {
    if (!needs2FA(e)) return false;
    setRetry(() => again);
    return true;
  };
  const dialog = retry ? (
    <TwoFactorDialog
      onCancel={() => setRetry(null)}
      onDone={() => {
        const again = retry;
        setRetry(null);
        again();
      }}
    />
  ) : null;
  return { guard, dialog };
}
