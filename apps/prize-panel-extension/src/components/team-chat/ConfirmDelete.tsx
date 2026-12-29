import clsx from 'clsx';
import { btnPrimary, btnSecondary } from '@/components/ui/panel-ui';
import type { ChatUiStrings } from '@/lib/chat-ui';

/** Asks once more before a message is deleted. */
export function ConfirmDelete({ text, ui, busy, onCancel, onDelete }: { text: string; ui: ChatUiStrings; busy: boolean; onCancel: () => void; onDelete: () => void }) {
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-p-scrim p-3" role="presentation" onClick={() => !busy && onCancel()}>
      <div role="dialog" aria-modal="true" aria-labelledby="ext-chat-delete-title" className="w-full max-w-[264px] rounded-[18px] border border-p-line bg-p-raised p-4 shadow-lift" onClick={(e) => e.stopPropagation()}>
        <h3 id="ext-chat-delete-title" className="text-[15px] font-semibold tracking-[-0.012em] text-p-text">
          {ui.delete}
        </h3>
        <p className="mt-1 text-[12px] leading-[17px] text-p-muted">{text}</p>
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <button type="button" disabled={busy} className={btnSecondary} onClick={onCancel}>
            {ui.cancel}
          </button>
          <button type="button" disabled={busy} className={clsx(btnPrimary, '!bg-p-urgent !text-white hover:opacity-90')} onClick={onDelete}>
            {ui.delete}
          </button>
        </div>
      </div>
    </div>
  );
}
