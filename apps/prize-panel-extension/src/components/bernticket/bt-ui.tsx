import { useEffect, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import type { BernTicketStatus } from '@housekeeping/shared';
import { isTicketClosed, type BtTicket } from '@/lib/bernticket-api';
import { Icon, type IconName } from '@/components/ui/Icon';

export { Icon, type IconName } from '@/components/ui/Icon';

/** Same colours as the website's BernTicket list. */
export const STATUS_DOT: Record<BernTicketStatus, string> = {
  CREATED: 'bg-action',
  PRINTED: 'bg-success',
  IMPORTED: 'bg-[#8B7CF6]',
  INVALIDATED: 'bg-slate-500',
};

export const PLATFORM_DOT: Record<string, string> = {
  CREATED: 'bg-action',
  REDEEMED: 'bg-success',
  CANCELLED: 'bg-danger',
  EXPIRED: 'bg-sidebar-muted',
};

export function Dot({ className }: { className: string }) {
  return <span className={clsx('inline-block h-[7px] w-[7px] shrink-0 rounded-full', className)} aria-hidden />;
}

/** open = usable code, redeemed = guest activated it, expired / closed = no longer valid. */
export type Tone = 'open' | 'redeemed' | 'expired' | 'closed';

export function toneOf(t: BtTicket): Tone {
  if (isTicketClosed(t)) return 'closed';
  if (t.platformState === 'REDEEMED') return 'redeemed';
  if (t.platformState === 'EXPIRED') return 'expired';
  return 'open';
}

const TONE_CODE: Record<Tone | 'copied', string> = {
  open: 'border-[#553844] bg-[#3A2B35] text-[#F3CFCF] hover:bg-[#43303C]',
  redeemed: 'border-[#2F5443] bg-[#22382F] text-[#A9DDBF] hover:bg-[#274134]',
  copied: 'border-[#2F5443] bg-[#22382F] text-[#A9DDBF]',
  expired: 'border-sidebar-border bg-white/[0.03] text-[#8291A5]',
  closed: 'border-sidebar-border bg-white/[0.03] text-[#7D8A9C]',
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
  const [copied, copy] = useCopied();
  return (
    <button
      type="button"
      onClick={() => copy(code)}
      title={copyLabel}
      aria-label={`${copyLabel}: ${code}`}
      className={clsx(
        'flex w-full items-center justify-between gap-2 rounded-[10px] border px-3 py-2 transition-colors duration-tap',
        TONE_CODE[copied ? 'copied' : tone],
      )}
    >
      {copied ? (
        <span className="text-[13px] font-semibold">{copiedLabel}</span>
      ) : (
        <span className={clsx('font-mono text-[19px] font-semibold tracking-[0.14em]', tone === 'closed' && 'line-through')}>
          {code}
        </span>
      )}
      <Icon name={copied || tone === 'redeemed' ? 'check' : 'copy'} size={15} className={copied ? '' : 'opacity-60'} />
    </button>
  );
}

/** Small code in a list row. */
export function CodeChip({ code, tone }: { code: string; tone: Tone }) {
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center rounded-[7px] border px-1.5 py-[2px] font-mono text-[11px] font-semibold tracking-[0.06em]',
        TONE_CODE[tone],
        tone === 'closed' && 'line-through',
      )}
    >
      {code}
    </span>
  );
}

export const btInput =
  'h-9 w-full min-w-0 rounded-[10px] border border-white/[0.12] bg-white/[0.05] px-2.5 text-[12px] text-white placeholder:text-sidebar-muted/70 transition hover:border-white/20 focus:border-sky-400/45 focus:outline-none focus:ring-1 focus:ring-sky-400/25 disabled:opacity-60';

export function FieldLabel({ children, htmlFor, extra }: { children: ReactNode; htmlFor?: string; extra?: ReactNode }) {
  return (
    <div className="mb-1 flex items-baseline justify-between gap-2">
      <label htmlFor={htmlFor} className="text-[11px] font-medium text-sidebar-muted">
        {children}
      </label>
      {extra}
    </div>
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p className="mt-1 text-[11px] text-rose-300">{children}</p>;
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-[10px] border border-rose-400/20 bg-rose-500/10 px-2.5 py-2 text-[11px] text-rose-100">
      <Icon name="alert" size={14} className="mt-px text-rose-300" />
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
        className="absolute inset-0 cursor-default bg-[#0A0F18]/60"
        onClick={() => !busy && onClose()}
      />
      <div className="panel-scroll-hidden relative max-h-[88%] w-full overflow-y-auto overscroll-contain rounded-2xl border border-sidebar-border bg-[#202A39] p-4 shadow-lift">
        {children}
      </div>
    </div>
  );
}

export function Medal({ icon, tone }: { icon: IconName; tone: 'danger' | 'info' }) {
  return (
    <span
      className={clsx(
        'mb-2.5 flex h-10 w-10 items-center justify-center rounded-full',
        tone === 'danger' ? 'bg-[#3A2B35] text-[#E3A0A0]' : 'bg-[#25374D] text-sky-200',
      )}
    >
      <Icon name={icon} size={19} />
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={clsx('inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white', className)}
      aria-hidden
    />
  );
}
