import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ChatUiStrings } from '@/lib/chat-ui';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;
const MORE_EMOJIS = [
  '👍', '👎', '❤️', '🔥', '😂', '😮', '😢', '🙏', '👏', '🎉',
  '✅', '👀', '⁉️', '💯', '🤝', '💪', '😅', '🤔', '😴', '🙌',
  '⭐', '🍀', '☕', '🍕',
] as const;

/** Reactions and actions for one message, at the pointer. */
export function MessageMenu({
  open,
  x,
  y,
  canReact,
  canDelete,
  onReact,
  onReply,
  copy,
  onDelete,
  onClose,
  ui,
}: {
  open: boolean;
  x: number;
  y: number;
  canReact: boolean;
  canDelete: boolean;
  onReact: (emoji: string) => void;
  /** Missing when nothing can be written here. */
  onReply?: () => void;
  copy?: { label: string; onCopy: () => void };
  onDelete: () => void;
  onClose: () => void;
  ui: ChatUiStrings;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [showMore, setShowMore] = useState(false);

  useEffect(() => {
    if (!open) setShowMore(false);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const el = panelRef.current;
    if (!el) {
      setPos({ left: x, top: y });
      return;
    }
    const pad = 8;
    const rect = el.getBoundingClientRect();
    setPos({
      left: Math.max(pad, Math.min(x - rect.width / 2, window.innerWidth - rect.width - pad)),
      top: Math.max(pad, Math.min(y - rect.height - 6, window.innerHeight - rect.height - pad)),
    });
  }, [open, x, y, showMore]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node | null;
      if (t && panelRef.current?.contains(t)) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown, { passive: true });
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[80]">
      <div
        ref={panelRef}
        role="menu"
        className="pointer-events-auto absolute min-w-[200px] overflow-hidden rounded-xl border border-white/15 bg-sidebar shadow-lift"
        style={{ left: pos.left, top: pos.top }}
      >
        {canReact && (
          <div className="border-b border-white/10 px-1.5 py-1.5">
            {!showMore ? (
              <div className="flex flex-wrap items-center gap-0.5">
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-base hover:bg-white/10"
                    onClick={() => onReact(emoji)}
                  >
                    {emoji}
                  </button>
                ))}
                <button
                  type="button"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-sidebar-muted hover:bg-white/10"
                  onClick={() => setShowMore(true)}
                  title={ui.more}
                  aria-label={ui.moreEmojis}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path
                      d="M12 5v14M5 12h14"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>
            ) : (
              <div>
                <div className="mb-1 flex items-center justify-between px-1">
                  <span className="text-[11px] font-semibold text-sidebar-muted">{ui.emojis}</span>
                  <button
                    type="button"
                    className="text-[11px] text-sky-300"
                    onClick={() => setShowMore(false)}
                  >
                    {ui.back}
                  </button>
                </div>
                <div className="grid max-h-36 grid-cols-6 gap-0.5 overflow-y-auto">
                  {MORE_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-base hover:bg-white/10"
                      onClick={() => onReact(emoji)}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        <div className="py-0.5">
          {onReply && (
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11px] text-slate-100 hover:bg-white/10"
              onClick={onReply}
            >
              {ui.reply}
            </button>
          )}
          {copy && (
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11px] text-slate-100 hover:bg-white/10"
              onClick={copy.onCopy}
            >
              {copy.label}
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11px] text-red-300 hover:bg-white/10"
              onClick={onDelete}
            >
              {ui.delete}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
