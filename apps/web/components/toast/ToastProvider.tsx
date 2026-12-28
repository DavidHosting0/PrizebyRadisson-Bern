'use client';

import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';

type ToastItem = {
  id: string;
  message: string;
  /** A card with its own look instead of the message, e.g. a notification. */
  card?: ReactNode;
  tone?: 'default' | 'success' | 'warning';
  /** Auto-dismiss delay in ms; 0 = stay until dismissed. Default 4200. */
  durationMs?: number;
};

type ToastCtx = {
  push: (message: string, tone?: ToastItem['tone'], durationMs?: number) => void;
  /** Shows a card until it is closed or `durationMs` is over. It replaces an earlier card with the same id. */
  pushCard: (id: string, card: ReactNode, durationMs: number) => void;
  dismiss: (id: string) => void;
};

/** More cards at once would cover the page. */
const MAX_CARDS = 3;

const Ctx = createContext<ToastCtx | null>(null);

export function useToast() {
  const v = useContext(Ctx);
  if (!v) return { push: () => {}, pushCard: () => {}, dismiss: () => {} };
  return v;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const tToast = useTranslations('toast');
  const [items, setItems] = useState<ToastItem[]>([]);
  const baseId = useId();
  const cardTimers = useRef(new Map<string, number>());

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (message: string, tone: ToastItem['tone'] = 'default', durationMs = 4200) => {
      const id = `${baseId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev, { id, message, tone, durationMs }]);
      if (durationMs > 0) {
        window.setTimeout(() => {
          setItems((prev) => prev.filter((t) => t.id !== id));
        }, durationMs);
      }
    },
    [baseId],
  );

  const pushCard = useCallback(
    (id: string, card: ReactNode, durationMs: number) => {
      setItems((prev) => {
        const others = prev.filter((t) => t.id !== id);
        const cards = others.filter((t) => t.card);
        const tooMany = cards.slice(0, Math.max(0, cards.length + 1 - MAX_CARDS));
        return [...others.filter((t) => !tooMany.includes(t)), { id, message: '', card }];
      });
      window.clearTimeout(cardTimers.current.get(id));
      cardTimers.current.set(
        id,
        window.setTimeout(() => {
          cardTimers.current.delete(id);
          dismiss(id);
        }, durationMs),
      );
    },
    [dismiss],
  );

  const value = useMemo(() => ({ push, pushCard, dismiss }), [push, pushCard, dismiss]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed left-3 right-3 top-3 z-[100] flex flex-col items-end gap-2 sm:left-auto sm:right-4 sm:top-4">
        {items.map((t) =>
          t.card ? (
            <div key={t.id} role="status" className="flex w-full justify-end">
              {t.card}
            </div>
          ) : (
            <div
              key={t.id}
              role="status"
              className={clsx(
                'pointer-events-auto flex max-w-sm items-start gap-2 rounded-card border px-4 py-3 text-sm shadow-lift transition-opacity duration-300',
                t.tone === 'success' && 'border-success/30 bg-success-muted text-ink',
                t.tone === 'warning' && 'border-warning/30 bg-warning-muted text-ink',
                (!t.tone || t.tone === 'default') && 'border-border bg-surface text-ink',
              )}
            >
              <p className="min-w-0 flex-1 whitespace-pre-wrap break-words">{t.message}</p>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="shrink-0 rounded p-0.5 text-ink/50 transition hover:bg-black/5 hover:text-ink"
                aria-label={tToast('dismiss')}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          ),
        )}
      </div>
    </Ctx.Provider>
  );
}
