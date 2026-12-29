'use client';

import { useId, useRef, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { IconX } from '@/components/nav/duotone-icons';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import './form-dialog.css';

/** Form above the page: a sheet from below on the phone, a card in the middle on the PC. */
export function FormDialog({
  open,
  onClose,
  icon,
  title,
  subtitle,
  submitLabel,
  busy,
  onSubmit,
  cancelable = true,
  children,
}: {
  open: boolean;
  onClose: () => void;
  icon: ReactNode;
  title: string;
  subtitle?: string;
  submitLabel: string;
  busy: boolean;
  onSubmit: () => void;
  /** Off when there is nothing left to cancel. */
  cancelable?: boolean;
  children: ReactNode;
}) {
  const tCommon = useTranslations('common');
  const titleId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  useOverlayKeyboard({ open, onClose, containerRef: cardRef });

  if (!open) return null;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!busy) onSubmit();
    // Something is missing: go to the first field that says so.
    requestAnimationFrame(() => {
      const field = cardRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      const target = field?.matches('input, textarea') ? field : field?.querySelector<HTMLElement>('input');
      target?.focus({ preventScroll: true });
      field?.closest('.fd-field')?.scrollIntoView({ block: 'nearest' });
    });
  }

  function onClick(e: MouseEvent) {
    // The form can stand in front of another window, which must not take the click for one beside it.
    e.stopPropagation();
    if (e.target === e.currentTarget) onClose();
  }

  return (
    <div className="fd" onClick={onClick} role="presentation">
      <div ref={cardRef} className="fd-card" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="fd-head">
          <span className="fd-badge">{icon}</span>
          <div className="min-w-0">
            {/* On the phone the keyboard stays away until somebody taps a field. */}
            <h2 id={titleId} tabIndex={-1} data-autofocus={window.matchMedia('(pointer: coarse)').matches || undefined}>
              {title}
            </h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="fd-x" aria-label={tCommon('close')} onClick={onClose}>
            <IconX />
          </button>
        </div>
        <form className="fd-form" onSubmit={submit} noValidate>
          <div className="fd-body">{children}</div>
          <div className="fd-foot">
            {cancelable && (
              <button type="button" className="fd-cancel" onClick={onClose}>
                {tCommon('cancel')}
              </button>
            )}
            <Button type="submit" variant="action" disabled={busy}>
              {submitLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
