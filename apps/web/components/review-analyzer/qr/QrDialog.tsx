'use client';

import { useId, useRef, type ReactNode } from 'react';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import { APP_DARK_INPUT } from '@/components/nav/AppPageChrome';

export function QrDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  useOverlayKeyboard({ open: true, onClose, containerRef: panel });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-card border border-sidebar-border bg-sidebar p-5 text-white shadow-lift"
      >
        <h2 id={titleId} className="text-base font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-[13px] text-white">
      {label}
      <span className="mt-1 block">{children}</span>
      {hint ? <span className="mt-1 block text-xs text-sidebar-muted">{hint}</span> : null}
    </label>
  );
}

export const FIELD_INPUT = `${APP_DARK_INPUT} min-h-[42px] w-full bg-[#121a26]`;
