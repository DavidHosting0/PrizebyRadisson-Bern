import { useEffect, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { isTicketClosed, type BtTicket } from '@/lib/bernticket-api';
import { Icon, type IconName } from '@/components/ui/Icon';

export { Icon, type IconName } from '@/components/ui/Icon';

/** open = usable code, redeemed = guest activated it, expired / closed = no longer valid. */
export type Tone = 'open' | 'redeemed' | 'expired' | 'closed';

export function toneOf(t: BtTicket): Tone {
  if (isTicketClosed(t)) return 'closed';
  if (t.platformState === 'REDEEMED') return 'redeemed';
  if (t.platformState === 'EXPIRED') return 'expired';
  return 'open';
}

const TONE_CODE: Record<Tone | 'copied', string> = {
  open: 'border-transparent bg-p-tile text-p-text hover:bg-p-hover',
  redeemed: 'border-transparent bg-p-green-bg text-p-green',
  copied: 'border-transparent bg-p-green-bg text-p-green',
  expired: 'border-transparent bg-p-tile text-p-muted',
  closed: 'border-transparent bg-p-tile text-p-muted',
};

function useCopied(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);
  return [
    copied,
    (text: string) => {
      void navigator.clipboard
        .writeText(text)
        .catch(() => undefined)
        .then(() => {
          setCopied(true);
          if (timer.current) window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setCopied(false), 1200);
        });
    },
  ];
}

/** Big code in the open ticket: click copies, turns green for a moment. */
export function CodeButton({
  code,
  tone,
  copyLabel,
  copiedLabel,
}: {
  code: string;
  tone: Tone;
  copyLabel: string;
  copiedLabel: string;
}) {
  const { m } = useI18n();
  const [copied, copy] = useCopied();
  return (
    <button
      type="button"
      onClick={() => copy(code)}
      title={copyLabel}
      aria-label={`${copyLabel}: ${code}`}
      className={clsx(
        'flex w-full items-center justify-between gap-2 rounded-[11px] border px-3 py-2 transition-colors duration-tap',
        TONE_CODE[copied ? 'copied' : tone],
      )}
    >
      <span className={clsx('text-[22px] font-semibold leading-7 tracking-[0.02em]', tone === 'closed' && 'line-through')}>{code}</span>
      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold">
        <Icon name={copied ? 'done' : 'copy'} size={17} />
        {copied ? copiedLabel : m.bernticket.copy}
      </span>
    </button>
  );
}

export const btInput =
  'h-9 w-full min-w-0 rounded-[10px] border border-p-edge bg-p-field px-2.5 text-[12.5px] text-p-text placeholder:text-p-muted transition hover:border-p-ring focus:border-p-focus focus:outline-none focus:ring-[3px] focus:ring-p-hover disabled:opacity-60';

export function FieldLabel({ children, htmlFor, extra }: { children: ReactNode; htmlFor?: string; extra?: ReactNode }) {
  return (
    <div className="mb-1 flex items-baseline justify-between gap-2">
      <label htmlFor={htmlFor} className="text-[12px] font-semibold text-p-text">
        {children}
      </label>
      {extra}
    </div>
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p className="mt-1 text-[11px] text-p-red">{children}</p>;
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-[10px] bg-p-red-bg px-2.5 py-2 text-[11.5px] text-p-red">
      <Icon name="alert" size={14} className="mt-px text-p-red" />
      <span className="min-w-0">{children}</span>
    </div>
  );
}

/**
 * Bottom sheet over the panel. Escape and the backdrop close it unless `busy`.
 * Sheets that open from another sheet pass a higher `layer`.
 */
export function Sheet({
  children,
  onClose,
  busy,
  label,
  layer = 0,
}: {
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  label: string;
  layer?: number;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  return (
    <div className="fixed inset-0 flex items-end p-2" style={{ zIndex: 50 + layer }} role="dialog" aria-modal aria-label={label}>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        className="absolute inset-0 cursor-default bg-p-scrim"
        onClick={() => !busy && onClose()}
      />
      <div className="panel-scroll-hidden relative max-h-[88%] w-full overflow-y-auto overscroll-contain rounded-[18px] border border-p-line bg-p-surface p-4 shadow-lift">
        {children}
      </div>
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={clsx('inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent opacity-80', className)}
      aria-hidden
    />
  );
}
