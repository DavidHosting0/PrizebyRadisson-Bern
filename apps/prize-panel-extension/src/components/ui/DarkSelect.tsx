import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';

export type DarkSelectOption = {
  value: string;
  label: string;
  hint?: string;
};

type Props = {
  value: string;
  onChange: (value: string) => void;
  options: DarkSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  /** Max height of the open list (px). Default 168 ≈ ~7 rows. */
  maxListHeight?: number;
  className?: string;
  /** List pushes the content down instead of floating (inside bottom sheets). */
  inline?: boolean;
};

export function DarkSelect({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  maxListHeight = 168,
  className,
  inline,
}: Props) {
  const { m } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.hint?.toLowerCase().includes(q) ?? false),
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  function pick(next: string) {
    onChange(next);
    setOpen(false);
    setQuery('');
  }

  return (
    <div ref={rootRef} className={clsx('relative', className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
          setQuery('');
        }}
        className={clsx(
          'flex h-9 w-full items-center gap-2 rounded-[10px] border px-2.5 text-left text-[12px] transition',
          disabled
            ? 'cursor-not-allowed border-p-line bg-p-tile text-p-muted'
            : open
              ? 'border-p-focus bg-p-tile text-p-text ring-1 ring-p-focus'
              : 'border-p-edge bg-p-field text-p-text hover:border-p-ring',
        )}
      >
        <span className={clsx('min-w-0 flex-1 truncate', !selected && 'text-p-muted')}>
          {selected ? (
            <>
              {selected.label}
              {selected.hint ? (
                <span className="text-p-muted"> · {selected.hint}</span>
              ) : null}
            </>
          ) : (
            placeholder ?? m.common.choose
          )}
        </span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className={clsx('shrink-0 text-p-muted transition', open && 'rotate-180')}
          aria-hidden
        >
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className={clsx(inline ? 'relative' : 'absolute left-0 right-0 z-40', 'mt-1 overflow-hidden rounded-[10px] border border-p-line bg-p-surface shadow-[0_12px_32px_rgba(0,0,0,0.45)]')}>
          <div className="border-b border-p-line p-1.5">
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={m.common.search}
              className="w-full rounded-lg border border-p-edge bg-p-field px-2 py-1.5 text-[11px] text-p-text placeholder:text-p-muted focus:border-p-focus focus:outline-none"
            />
          </div>
          <ul
            className="overflow-y-auto overscroll-contain py-1"
            style={{ maxHeight: maxListHeight }}
            role="listbox"
          >
            {filtered.length === 0 && (
              <li className="px-2.5 py-2 text-[10px] text-p-muted">{m.common.noResults}</li>
            )}
            {filtered.map((o) => {
              const active = o.value === value;
              return (
                <li key={o.value}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => pick(o.value)}
                    className={clsx(
                      'flex w-full items-baseline gap-2 px-2.5 py-1.5 text-left text-[12px] transition',
                      active
                        ? 'bg-p-pick text-p-text'
                        : 'text-p-text hover:bg-p-hover',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate font-medium">{o.label}</span>
                    {o.hint && (
                      <span className="shrink-0 text-[10.5px] text-p-muted">{o.hint}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
