import { createContext, useContext, type ReactNode } from 'react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { Icon, type IconName } from './Icon';

/* Shared building blocks for every area of the side panel (300px wide, dark). */

export { Icon, type IconName } from './Icon';
export { Alert, FieldError, FieldLabel, Sheet, Spinner, btInput as fieldInput } from '@/components/bernticket/bt-ui';

type PanelNav = { back: () => void; collapse: () => void };

const PanelNavContext = createContext<PanelNav>({ back: () => undefined, collapse: () => undefined });

export const PanelNavProvider = PanelNavContext.Provider;

export function usePanelNav(): PanelNav {
  return useContext(PanelNavContext);
}

export function HeaderButton({
  label,
  onClick,
  children,
  tone = 'ghost',
  disabled,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  tone?: 'ghost' | 'action';
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      disabled={disabled}
      className={clsx(
        'inline-flex shrink-0 items-center justify-center transition duration-tap disabled:opacity-40',
        tone === 'action'
          ? 'h-7 w-7 rounded-[9px] bg-action text-white shadow-sm hover:bg-[#4a82b5]'
          : 'h-8 w-8 rounded-[9px] text-sidebar-muted hover:bg-white/[0.06] hover:text-white',
      )}
    >
      {children}
    </button>
  );
}

/** "+" in the area header. */
export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <HeaderButton label={label} onClick={onClick} tone="action">
      <Icon name="plus" size={15} />
    </HeaderButton>
  );
}

/** 46px header of an area: back · picture · title + subline · actions · collapse. */
export function AreaHeader({
  title,
  sub,
  lead,
  actions,
  onBack,
}: {
  title: string;
  sub?: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  onBack?: () => void;
}) {
  const nav = usePanelNav();
  const { m } = useI18n();
  return (
    <header className="flex h-[46px] shrink-0 items-center gap-0.5 border-b border-[#243044] pl-1 pr-1">
      <HeaderButton label={m.nav.back} onClick={onBack ?? nav.back}>
        <Icon name="back" size={16} />
      </HeaderButton>
      {lead}
      <div className={clsx('min-w-0 flex-1', lead ? 'pl-2' : 'pl-0.5')}>
        <h2 className="truncate text-[13px] font-semibold leading-4 text-[#E8EDF4]">{title}</h2>
        {sub ? <p className="truncate text-[10.5px] leading-[14px] text-sidebar-muted">{sub}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-1 pl-1">{actions}</div> : null}
      <HeaderButton label={m.nav.collapse} onClick={nav.collapse}>
        <Icon name="chevronRight" size={16} />
      </HeaderButton>
    </header>
  );
}

export type PillTone = 'neutral' | 'amber' | 'blue' | 'green' | 'red';

export const PILL_TONES: Record<PillTone, string> = {
  neutral: 'bg-[#243044] text-[#B9C6D6]',
  amber: 'bg-[#3A3222] text-[#F2D49B]',
  blue: 'bg-[#22344A] text-[#9CC3E6]',
  green: 'bg-[#22382F] text-[#A9DDBF]',
  red: 'bg-[#3A2B35] text-[#F0B4B4]',
};

export function Pill({ tone = 'neutral', children, className }: { tone?: PillTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-[2px] text-[10.5px] font-medium leading-4',
        PILL_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Number of unread messages. */
export function CountBadge({ count, label }: { count: number; label?: string }) {
  if (count <= 0) return null;
  return (
    <span
      title={label}
      className="inline-flex h-[17px] min-w-[17px] shrink-0 items-center justify-center rounded-full bg-action px-[5px] text-[10.5px] font-semibold tabular-nums text-white"
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

export function SectionLabel({ children, right, className }: { children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={clsx('flex items-center justify-between gap-2 px-3 pb-1.5 pt-3', className)}>
      <span className="text-[11px] font-medium text-sidebar-muted">{children}</span>
      {right}
    </div>
  );
}

export function EmptyState({ icon, text, children }: { icon: IconName; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-5 py-8 text-center">
      <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.05] text-sidebar-muted">
        <Icon name={icon} size={18} />
      </span>
      <p className="text-[12px] text-sidebar-muted">{text}</p>
      {children}
    </div>
  );
}

export function LoadingRows({ rows = 4 }: { rows?: number }) {
  return (
    <ul className="px-3 py-2" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-2.5 border-b border-[#243044] py-2.5 last:border-0">
          <span className="h-7 w-7 shrink-0 animate-pulse rounded-[8px] bg-white/[0.06]" />
          <span className="flex-1 space-y-1.5">
            <span className="block h-2.5 w-2/3 animate-pulse rounded bg-white/[0.07]" />
            <span className="block h-2 w-1/3 animate-pulse rounded bg-white/[0.05]" />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Short message at the bottom of the panel (success or warning). */
export function Notice({
  kind = 'success',
  raised,
  children,
}: {
  kind?: 'success' | 'warning';
  /** On top of the element around it, for a message field at the bottom. */
  raised?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      className={clsx(
        'pointer-events-none inset-x-3 z-40 flex items-center gap-2 rounded-xl border px-3 py-2 text-[12px] shadow-lift',
        raised ? 'absolute bottom-full mb-2' : 'fixed bottom-3',
        kind === 'success'
          ? 'border-[#2F5443] bg-[#1F332B] text-[#CDEBDA]'
          : 'border-[#5A4A2C] bg-[#33291B] text-[#F2D49B]',
      )}
    >
      <Icon name={kind === 'success' ? 'check' : 'alert'} size={14} className={kind === 'success' ? 'text-[#7FCFA0]' : 'text-[#E0B25C]'} />
      <span className="min-w-0">{children}</span>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: readonly (readonly [T, ReactNode])[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={clsx('flex rounded-[10px] bg-white/[0.05] p-[3px]', className)} role="tablist">
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className={clsx(
            'min-w-0 flex-1 truncate rounded-[8px] px-2 py-[5px] text-[11.5px] font-medium transition duration-tap',
            value === id ? 'bg-[#2A3850] text-white shadow-sm' : 'text-sidebar-muted hover:text-white',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Room number chip, same family as the BernTicket chips. */
export function RoomBadge({ number, className }: { number: string; className?: string }) {
  return (
    <span
      className={clsx(
        'inline-flex h-[26px] min-w-[44px] shrink-0 items-center justify-center rounded-[8px] border border-[#2F4766] bg-[#1F2C40] px-1.5 text-[12px] font-semibold tabular-nums text-[#CFE0F1]',
        className,
      )}
    >
      {number}
    </span>
  );
}

/** Only the picture of a switch; the button around it carries role and state. */
export function Switch({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={clsx(
        'relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors duration-tap',
        on ? 'bg-action' : 'bg-[#3A4A62]',
      )}
    >
      <span
        className={clsx(
          'absolute h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-tap',
          on ? 'translate-x-[16px]' : 'translate-x-[2px]',
        )}
      />
    </span>
  );
}

/** Round check for tasks and notes. */
export function RoundCheck({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={clsx(
        'inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition duration-tap disabled:opacity-60',
        checked
          ? 'border-success bg-success text-white'
          : 'border-[#4A5A70] text-transparent hover:border-[#7F93AD]',
      )}
    >
      <Icon name="check" size={11} className={checked ? '' : 'opacity-0'} />
    </button>
  );
}

/** Title row inside a bottom sheet. */
export function SheetTitle({ title, sub, onClose, closeLabel }: { title: string; sub?: string; onClose: () => void; closeLabel: string }) {
  return (
    <div className="mb-3 flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <h3 className="text-[14px] font-semibold text-white">{title}</h3>
        {sub && <p className="mt-0.5 text-[11.5px] text-sidebar-muted">{sub}</p>}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        className="-mr-1 -mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-sidebar-muted transition hover:bg-white/10 hover:text-white"
      >
        <Icon name="x" size={14} />
      </button>
    </div>
  );
}

export const btnPrimary =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-action px-3 text-[12px] font-semibold text-white transition duration-tap hover:bg-[#4a82b5] disabled:cursor-not-allowed disabled:opacity-50';

export const btnSecondary =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-white/[0.12] bg-white/[0.04] px-3 text-[12px] text-slate-100 transition duration-tap hover:bg-white/[0.09] disabled:opacity-50';

export const btnOutlineSmall =
  'inline-flex h-7 shrink-0 items-center gap-1 rounded-[8px] border border-[#3A4A62] px-2.5 text-[11.5px] font-medium text-[#CFE0F1] transition duration-tap hover:border-[#5A7290] hover:bg-white/[0.04] disabled:opacity-50';

export const composeInput =
  'h-9 min-w-0 flex-1 rounded-full border border-white/[0.1] bg-white/[0.05] px-3.5 text-[12px] text-white placeholder:text-sidebar-muted/80 transition focus:border-sky-400/45 focus:outline-none focus:ring-1 focus:ring-sky-400/25';

export function SendButton({ label, disabled, icon = 'send' }: { label: string; disabled?: boolean; icon?: IconName }) {
  return (
    <button
      type="submit"
      aria-label={label}
      title={label}
      disabled={disabled}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-action text-white shadow-sm transition duration-tap hover:bg-[#4a82b5] disabled:bg-[#2A3850] disabled:text-sidebar-muted"
    >
      <Icon name={icon} size={16} />
    </button>
  );
}

/** Chip toggle (breakfast tags, complaint category). */
export function ChoiceChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        'rounded-full border px-2.5 py-1 text-[11.5px] transition duration-tap',
        active
          ? 'border-[#3B6FA0] bg-[#22344A] font-medium text-[#CFE0F1]'
          : 'border-white/[0.12] text-slate-300 hover:border-white/25 hover:text-white',
      )}
    >
      {children}
    </button>
  );
}
