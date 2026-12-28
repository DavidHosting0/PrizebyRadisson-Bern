import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from '@/components/ui/panel-ui';

const WIDTH = 196;
const ROW = 32;
const PAD = 8;

export type PopItem = { icon: IconName; label: string; onClick: () => void };

/** Small menu at the pointer or under a button. */
export function PopMenu({ x, y, items, onClose }: { x: number; y: number; items: PopItem[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const height = items.length * ROW + PAD;
  return createPortal(
    <div
      className="fixed inset-0 z-[80]"
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        role="menu"
        className="absolute rounded-xl border border-sidebar-border bg-[#202A39] p-1 shadow-lift"
        style={{
          width: WIDTH,
          left: Math.max(PAD, Math.min(x, window.innerWidth - WIDTH - PAD)),
          top: Math.max(PAD, Math.min(y, window.innerHeight - height - PAD)),
        }}
      >
        {items.map(({ icon, label, onClick }) => (
          <button
            key={label}
            type="button"
            role="menuitem"
            onClick={onClick}
            style={{ height: ROW }}
            className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 text-left text-[12px] text-[#E8EDF4] transition hover:bg-white/[0.06]"
          >
            <Icon name={icon} size={15} className="text-sidebar-muted" />
            <span className="min-w-0 truncate">{label}</span>
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
