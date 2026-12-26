'use client';

import { useEffect, useId, useRef, useState } from 'react';
import clsx from 'clsx';

export type MenuOption = { value: string; label: string; count?: number };

/**
 * One filter of the ticket list: a button with the chosen value, and a small
 * menu to choose another one. Arrow keys, Escape and a click outside work.
 */
export function FilterMenu({
  label,
  value,
  options,
  all,
  onSelect,
  align = 'left',
}: {
  label: string;
  /** Empty: nothing chosen. */
  value: string;
  options: MenuOption[];
  /** The entry that takes the filter away; without it one option is always chosen. */
  all?: { label: string; count: number };
  onSelect: (value: string | null) => void;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const chosen = options.find((o) => o.value === value);
  const entries: (MenuOption & { clear?: boolean })[] = all ? [{ value: '', label: all.label, count: all.count, clear: true }, ...options] : options;

  useEffect(() => {
    if (!open) return;
    const items = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]');
    (Array.from(items ?? []).find((i) => i.getAttribute('aria-checked') === 'true') ?? items?.[0])?.focus();
    const outside = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? []);
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
        className={clsx(
          'inline-flex max-w-[18rem] items-center gap-1.5 whitespace-nowrap rounded-btn border px-2.5 py-1.5 text-[13px] transition-colors',
          chosen && all ? 'border-[#3B6FA0]/70 bg-[#3B6FA0]/20 text-white' : 'border-sidebar-border text-slate-300 hover:bg-white/5',
        )}
      >
        {/* Where one option is always chosen (the order), its name says enough. */}
        <span className={clsx(!all ? 'sr-only' : chosen && 'text-sidebar-muted')}>{label}</span>
        {chosen && <span className={clsx('truncate', all ? 'font-medium text-slate-100' : 'text-slate-300')}>{chosen.label}</span>}
        <svg viewBox="0 0 24 24" className={clsx('h-3.5 w-3.5 shrink-0 text-sidebar-muted transition-transform', open && 'rotate-180')} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onKeyDown}
          className={clsx(
            'absolute top-full z-30 mt-1.5 max-h-80 min-w-[13rem] overflow-y-auto rounded-btn border border-sidebar-border bg-[#1E293A] p-1 shadow-lift',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {entries.map((o) => {
            const active = o.clear ? !value : o.value === value;
            return (
              <button
                key={o.value || 'all'}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  onSelect(o.clear ? null : o.value);
                  close();
                }}
                className={clsx(
                  'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] focus:bg-white/10 focus:outline-none',
                  active ? 'text-white' : 'text-slate-300 hover:bg-white/5',
                )}
              >
                <svg viewBox="0 0 24 24" className={clsx('h-3.5 w-3.5 shrink-0 text-[#85B7EB]', !active && 'invisible')} fill="none" stroke="currentColor" strokeWidth={2.6} aria-hidden>
                  <path d="M5 12l5 5L19 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="min-w-0 flex-1 whitespace-nowrap">{o.label}</span>
                {o.count !== undefined && <span className="tabular-nums text-sidebar-muted">{o.count}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
