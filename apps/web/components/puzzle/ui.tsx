'use client';

/** Small parts the Puzzel pages share: buttons, the Enter key, state chips. */

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import type { DraftState, PuzzelTicketRow } from '@/lib/puzzel';
import { workStateOf } from '@/lib/puzzel-filters';
import { meansNextStep } from '@/lib/puzzel-review';

export const LINK_BTN = 'text-sm text-[#85B7EB] hover:underline disabled:opacity-50 disabled:no-underline';
export const BTN =
  'inline-flex items-center justify-center gap-1.5 rounded-btn border border-sidebar-border px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50';
export const CHROME_BTN =
  'inline-flex min-h-[40px] items-center gap-1.5 rounded-btn border border-sidebar-border bg-transparent px-3 text-sm text-white hover:bg-white/10 disabled:opacity-50';
/** The one button that leads on, top right on every step. */
const NEXT_BTN =
  'inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-btn bg-[#3F7DB8] px-4 text-sm font-medium text-white transition-colors hover:bg-[#4A8AC6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B7EB] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-sidebar-muted';

export const SEND_ROW_BTN = NEXT_BTN;

/** Enter anywhere on the page does what the button top right does (see meansNextStep). */
export function useNextStepKey(onNext: () => void, enabled: boolean) {
  const latest = useRef(onNext);
  latest.current = onNext;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      // A dialog of the app (search, notifications) has the keys to itself.
      // The phone menu is a dialog too, and stays in the page while it is closed.
      if (!meansNextStep(e) || document.querySelector(':is([role="dialog"], [aria-modal="true"]):not(.fo-menu:not(.is-open))')) return;
      e.preventDefault();
      latest.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}

function EnterHint({ dim }: { dim?: boolean }) {
  return (
    <kbd aria-hidden className={clsx('hidden items-center rounded border px-1 py-0.5 font-sans text-[11px] leading-none sm:inline-flex', dim ? 'border-white/10 text-sidebar-muted' : 'border-white/30 text-white/85')}>
      Enter
    </kbd>
  );
}

/** The button top right: a link to the next step, or an action. Enter does the same. */
export function NextStepButton({
  label,
  href,
  onClick,
  disabled,
  title,
  busy,
  clickOnly,
}: {
  label: string;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  /** Why it is disabled. */
  title?: string;
  busy?: boolean;
  /** Enter does not do it for now. */
  clickOnly?: boolean;
}) {
  if (href && !disabled) {
    return (
      <Link href={href} className={NEXT_BTN} title={title} aria-keyshortcuts="Enter">
        {label}
        <EnterHint />
      </Link>
    );
  }
  return (
    <button type="button" className={NEXT_BTN} disabled={disabled} title={title} onClick={onClick} aria-keyshortcuts={clickOnly ? undefined : 'Enter'}>
      {busy && <Spinner className="h-4 w-4" />}
      {label}
      {!busy && !clickOnly && <EnterHint dim={disabled} />}
    </button>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={CHROME_BTN} aria-label={label}>
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
        <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="hidden sm:inline">{label}</span>
    </Link>
  );
}

/** On to the next ticket without doing anything about this one. */
export function SkipLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={CHROME_BTN}>
      {label}
    </Link>
  );
}

/** A clicked button keeps the focus, and Enter would press it again instead of going on. */
export const leaveAfterClick = (e: React.MouseEvent<HTMLElement>) => {
  if (e.detail > 0) e.currentTarget.blur();
};

/** The ticket in Puzzel itself. On a phone the header has no room for it. */
export function OpenInPuzzel({ href }: { href: string }) {
  const t = useTranslations('puzzle');
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={clsx(CHROME_BTN, 'max-sm:hidden')} title={t('detail.openInPuzzel')}>
      <span className="hidden xl:inline">{t('detail.openInPuzzel')}</span>
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
        <path d="M12 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6M11 13l9-9M15 4h5v5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </a>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={clsx('animate-spin', className)} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
      <path d="M12 3a9 9 0 1 0 9 9" strokeLinecap="round" />
    </svg>
  );
}

export type StepTone = 'ok' | 'warn' | 'fail' | 'busy' | 'none';

export function StepIcon({ tone }: { tone: StepTone }) {
  const common = 'h-4 w-4 shrink-0';
  if (tone === 'ok')
    return (
      <svg viewBox="0 0 24 24" className={clsx(common, 'text-[#5DCAA5]')} fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden>
        <path d="M5 12l5 5L19 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (tone === 'warn')
    return (
      <svg viewBox="0 0 24 24" className={clsx(common, 'text-[#F3D19B]')} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
        <path d="M12 8v5M12 16.5v.5" strokeLinecap="round" />
        <circle cx="12" cy="12" r="9" />
      </svg>
    );
  if (tone === 'fail')
    return (
      <svg viewBox="0 0 24 24" className={clsx(common, 'text-[#F0A3A3]')} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
        <path d="M8 8l8 8M16 8l-8 8" strokeLinecap="round" />
        <circle cx="12" cy="12" r="9" />
      </svg>
    );
  if (tone === 'busy')
    return (
      <svg viewBox="0 0 24 24" className={clsx(common, 'animate-spin text-slate-300')} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
        <path d="M12 3a9 9 0 1 0 9 9" strokeLinecap="round" />
      </svg>
    );
  return <span className="block h-0.5 w-3 shrink-0 rounded bg-white/25" aria-hidden />;
}

export function Banner({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'fail'; children: React.ReactNode }) {
  return (
    <div
      className={clsx(
        'rounded-lg border px-4 py-2.5 text-sm',
        tone === 'warn' && 'border-warning/30 bg-warning/10 text-[#F3D19B]',
        tone === 'fail' && 'border-danger/30 bg-danger/10 text-[#F0A3A3]',
        tone === 'info' && 'border-sidebar-border bg-sidebar-hover/40 text-slate-300',
      )}
    >
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// State chips
// ---------------------------------------------------------------------------

type ChipTone = 'ok' | 'warn' | 'fail' | 'plain' | 'muted';

const CHIP: Record<ChipTone, string> = {
  ok: 'bg-[#1F3B33] text-[#8FD9BE]',
  warn: 'bg-warning/15 text-[#F3D19B]',
  fail: 'bg-danger/15 text-[#F0A3A3]',
  plain: 'bg-white/[0.08] text-slate-200',
  muted: 'bg-white/[0.05] text-sidebar-muted',
};

const DRAFT_TONE: Record<DraftState, ChipTone> = {
  ready: 'ok',
  needs_invoice: 'warn',
  invoice_running: 'plain',
  invoice_failed: 'fail',
  outdated: 'warn',
  sending: 'plain',
  sent: 'ok',
  send_failed: 'fail',
  send_unclear: 'warn',
  discarded: 'muted',
  superseded: 'muted',
};

function Chip({ tone, children }: { tone: ChipTone; children: React.ReactNode }) {
  return <span className={clsx('inline-block max-w-full truncate rounded px-1.5 py-0.5 text-xs font-medium', CHIP[tone])}>{children}</span>;
}

export function DraftStateChip({ state }: { state: DraftState }) {
  const t = useTranslations('puzzle.draft.state');
  return <Chip tone={DRAFT_TONE[state]}>{t(state)}</Chip>;
}

/**
 * Where a ticket of the list stands. As long as the invoice is missing, the
 * reservation is what counts: the invoice comes by itself once that is clear.
 */
export function WorkChip({ row }: { row: Pick<PuzzelTicketRow, 'draftState' | 'analysis'> }) {
  const t = useTranslations('puzzle');
  const state = row.draftState;
  const reservation = row.analysis?.reservationStatus;
  if (workStateOf(row) === 'forward') return <Chip tone="warn">{t('forward.chip')}</Chip>;
  if (state === 'needs_invoice' && reservation) {
    return <Chip tone={reservation === 'found' ? 'ok' : 'warn'}>{t(`filter.reservationLong.${reservation}`)}</Chip>;
  }
  if (state && state !== 'superseded') return <DraftStateChip state={state} />;
  if (!row.analysis) return <Chip tone="muted">{t('categoryNone')}</Chip>;
  return null;
}
