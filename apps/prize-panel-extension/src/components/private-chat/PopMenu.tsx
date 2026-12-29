import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from '@/components/ui/panel-ui';

const WIDTH = 214;
const ROW = 36;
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
        className="absolute rounded-[15px] border border-p-line bg-p-raised p-1 shadow-lift"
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
            className="flex w-full items-center gap-2.5 rounded-[11px] px-2.5 text-left text-[12.5px] font-medium text-p-text transition hover:bg-p-hover"
          >
            <Icon name={icon} size={18} className="text-[color:var(--p-icon)]" />
            <span className="min-w-0 truncate">{label}</span>
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
