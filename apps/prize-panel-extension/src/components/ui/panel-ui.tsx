import { createContext, useContext, type ReactNode } from 'react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import type { Look } from '@/lib/topics';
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
  tone?: 'ghost' | 'line' | 'action';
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
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] transition duration-tap disabled:opacity-40',
        tone === 'action' && 'bg-p-action text-white hover:bg-p-action-hover',
        tone === 'line' && 'border border-p-line bg-p-surface text-p-text hover:bg-p-hover',
        tone === 'ghost' && 'text-p-muted hover:bg-p-tile hover:text-p-text',
      )}
    >
      {children}
    </button>
  );
}

/** Folds the panel away: the same sign as the fold button of the website's sidebar, mirrored to the right edge. */
export function CollapseButton() {
  const { m } = useI18n();
  const nav = usePanelNav();
  return (
    <HeaderButton label={m.nav.collapse} onClick={nav.collapse}>
      <Icon name="panel" size={19} />
    </HeaderButton>
  );
}

/** "+" in the area header. */
export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <HeaderButton label={label} onClick={onClick} tone="action">
      <Icon name="plus" size={14} />
    </HeaderButton>
  );
}

/** Header of an area, on the page background without a line: back · picture · title + subline · actions · collapse. */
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
  const back = onBack ?? nav.back;
  return (
    <header className="flex h-[54px] shrink-0 items-center gap-1.5 pl-2.5 pr-2">
      {back && (
        <HeaderButton label={m.nav.back} onClick={back} tone="line">
          <Icon name="back" size={14} />
        </HeaderButton>
      )}
      {lead}
      <div className="min-w-0 flex-1 pl-1">
        <h2 className={clsx('text-[14px] font-semibold tracking-[-0.012em] text-p-text', sub ? 'truncate leading-[18px]' : 'line-clamp-2 leading-[16.5px]')}>{title}</h2>
        {sub ? <p className="truncate text-[11px] leading-[14px] text-p-muted">{sub}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-1.5 pl-1">{actions}</div> : null}
      <CollapseButton />
    </header>
  );
}

/** White (or navy) card on the page background. */
export const card = 'rounded-[14px] border border-p-line bg-p-surface shadow-soft';

/** Icon on its small tile, like in the sidebars of the website. */
export function IconTile({ name, size = 32, tone = 'plain', className }: { name: IconName; size?: number; tone?: 'plain' | 'strong' | PillTone; className?: string }) {
  return (
    <span
      className={clsx(
        'grid shrink-0 place-items-center',
        tone === 'strong' ? 'bg-p-strong text-p-on-strong [&_.pb-duo]:opacity-40' : tone === 'plain' || tone === 'neutral' ? 'bg-p-tile text-[color:var(--p-icon)]' : PILL_TONES[tone],
        className,
      )}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.31) }}
    >
      <Icon name={name} size={Math.round(size * 0.6)} />
    </span>
  );
}

/** Picture on a coloured tile. */
export function TintTile({ look, size = 36, className }: { look: Look; size?: number; className?: string }) {
  return (
    <span
      className={clsx('grid shrink-0 place-items-center', `t-${look.tint}`, className)}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.31) }}
    >
      <Icon name={look.icon} size={Math.round(size * 0.6)} />
    </span>
  );
}

/** Square button that ticks something off; green once it is done. */
export function TickButton({ done, label, disabled, onClick }: { done?: boolean; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={done}
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border transition duration-tap',
        done
          ? 'note-done border-transparent bg-[color:var(--p-done)] text-white'
          : 'border-p-ring bg-transparent text-[color:var(--p-icon)] hover:border-transparent hover:bg-[color:var(--p-done)] hover:text-white',
      )}
    >
      <Icon name="check" size={14} />
    </button>
  );
}

/** Number at the end of a row: black (blue in the dark look) for work to do, quiet for plain information. */
export function Count({ children, info }: { children: ReactNode; info?: boolean }) {
  return (
    <span
      className={clsx(
        'grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-[11px] font-semibold leading-none tabular-nums',
        info ? 'bg-p-tile text-p-muted' : 'bg-p-action text-white',
      )}
    >
      {children}
    </span>
  );
}

export type PillTone = 'neutral' | 'amber' | 'blue' | 'green' | 'red';

export const PILL_TONES: Record<PillTone, string> = {
 neutral: 'bg-p-tile text-p-muted',
  amber: 'bg-p-amber-bg text-p-amber',
  blue: 'bg-p-blue-bg text-p-blue',
  green: 'bg-p-green-bg text-p-green',
  red: 'bg-p-red-bg text-p-red',
};

export function Pill({ tone = 'neutral', children, className }: { tone?: PillTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-[7px] px-[7px] py-[2px] text-[11px] font-semibold leading-4',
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
    <span aria-label={label} className="grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full bg-p-action px-1.5 text-[10.5px] font-semibold leading-none tabular-nums text-white">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export function SectionLabel({ children, right, className }: { children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={clsx('flex items-center justify-between gap-2 px-3.5 pb-1.5 pt-3.5', className)}>
      <span className="text-[11.5px] font-semibold text-p-text">{children}</span>
      {right}
    </div>
  );
}

export function EmptyState({ icon, text, children }: { icon: IconName; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-5 py-8 text-center">
      <IconTile name={icon} size={42} className="mb-3" />
      <p className="text-[12px] text-p-muted">{text}</p>
      {children}
    </div>
  );
}

export function LoadingRows({ rows = 4 }: { rows?: number }) {
  return (
    <ul className="mx-2.5 px-1" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-2.5 border-b border-p-line py-2.5 last:border-0">
          <span className="h-7 w-7 shrink-0 animate-pulse rounded-[8px] bg-p-tile" />
          <span className="flex-1 space-y-1.5">
            <span className="block h-2.5 w-2/3 animate-pulse rounded bg-p-tile" />
            <span className="block h-2 w-1/3 animate-pulse rounded bg-p-tile" />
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
      className={clsx(raised ? 'absolute bottom-full mb-2' : 'fixed bottom-2.5', 'pointer-events-none inset-x-2.5 z-40 flex items-center gap-2.5 rounded-[14px] border border-p-line bg-p-surface py-2 pl-2 pr-3 text-[12px] font-medium text-p-text shadow-lift')}
    >
      <IconTile name={kind === 'success' ? 'done' : 'alert'} size={30} tone={kind === 'success' ? 'green' : 'amber'} />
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
    <div className={clsx('flex gap-[3px] rounded-[11px] bg-[color:var(--p-seg-bg)] p-[3px] [:root:not([data-theme=light])_&]:shadow-[inset_0_0_0_1px_var(--p-line)]', className)} role="tablist">
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className={clsx(
            'min-w-0 flex-1 truncate rounded-[8px] px-2 py-[6px] text-[12px] font-medium leading-4 transition duration-tap',
            value === id ? 'bg-[color:var(--p-seg)] font-semibold text-p-text shadow-[0_1px_3px_rgb(10_16_26/0.14)]' : 'text-p-muted hover:text-p-text',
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
        'inline-flex h-[26px] min-w-[44px] shrink-0 items-center justify-center rounded-[8px] bg-p-tile px-1.5 text-[12.5px] font-semibold tabular-nums text-p-text',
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
        on ? 'bg-p-action' : 'bg-p-track',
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

/** Title row inside a bottom sheet. */
export function SheetTitle({ title, sub, onClose, closeLabel }: { title: string; sub?: string; onClose: () => void; closeLabel: string }) {
  return (
    <div className="mb-3 flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <h3 className="text-[15px] font-semibold leading-5 tracking-[-0.012em] text-p-text">{title}</h3>
        {sub && <p className="mt-0.5 text-[11.5px] text-p-muted">{sub}</p>}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        className="-mr-1 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-p-muted transition hover:bg-p-hover hover:text-p-text"
      >
        <Icon name="x" size={14} />
      </button>
    </div>
  );
}

export const btnPrimary =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-p-action px-3 text-[12.5px] font-semibold text-white transition duration-tap hover:bg-p-action-hover disabled:cursor-not-allowed disabled:opacity-50';

export const btnSecondary =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-p-edge bg-p-surface px-3 text-[12.5px] font-semibold text-p-text transition duration-tap hover:bg-p-hover disabled:opacity-50';

export const btnOutlineSmall =
  'inline-flex h-7 shrink-0 items-center gap-1 rounded-[9px] border border-p-edge bg-p-surface px-2.5 text-[11.5px] font-semibold text-p-text transition duration-tap hover:border-p-ring hover:bg-p-hover disabled:opacity-50';

export const composeInput =
  'h-9 min-w-0 flex-1 border-0 bg-transparent px-1.5 text-[13px] text-p-text placeholder:text-p-muted focus:outline-none';

/** The message field as one floating card at the bottom. */
export const composeBox =
  'mx-2.5 mb-2.5 shrink-0 rounded-[15px] border border-p-line bg-p-surface p-1 shadow-[0_1px_2px_rgb(27_37_51/0.05),0_10px_28px_-14px_rgb(27_37_51/0.22)] transition focus-within:border-p-focus';

export function SendButton({ label, disabled, icon = 'send' }: { label: string; disabled?: boolean; icon?: IconName }) {
  return (
    <button
      type="submit"
      aria-label={label}
      title={label}
      disabled={disabled}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-p-action text-white transition duration-tap hover:bg-p-action-hover disabled:bg-p-tile disabled:text-p-muted"
    >
      <Icon name={icon} size={18} />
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
        'rounded-[9px] border px-2.5 py-[5px] text-[12px] font-medium transition duration-tap',
        active
          ? 'border-[color:var(--p-on-line)] bg-[color:var(--p-on)] text-white'
          : 'border-p-edge bg-p-field text-p-text hover:bg-p-hover',
      )}
    >
      {children}
    </button>
  );
}
