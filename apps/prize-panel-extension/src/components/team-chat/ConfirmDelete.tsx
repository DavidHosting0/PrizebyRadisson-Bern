import type { ChatUiStrings } from '@/lib/chat-ui';

/** Asks once more before a message is deleted. */
export function ConfirmDelete({
  text,
  ui,
  busy,
  onCancel,
  onDelete,
}: {
  text: string;
  ui: ChatUiStrings;
  busy: boolean;
  onCancel: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-3"
      role="presentation"
      onClick={() => !busy && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ext-chat-delete-title"
        className="w-full max-w-[260px] rounded-xl border border-sidebar-border bg-[#1A2332] p-3 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="ext-chat-delete-title" className="text-[12px] font-semibold text-white">
          {ui.delete}
        </h3>
        <p className="mt-1.5 text-[11px] text-sidebar-muted">{text}</p>
        <div className="mt-3 flex justify-end gap-1.5">
          <button
            type="button"
            disabled={busy}
            className="rounded-md px-2.5 py-1.5 text-[11px] text-sidebar-muted hover:bg-white/10 hover:text-white"
            onClick={onCancel}
          >
            {ui.cancel}
          </button>
          <button
            type="button"
            disabled={busy}
            className="rounded-md bg-rose-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-rose-500"
            onClick={onDelete}
          >
            {ui.delete}
          </button>
        </div>
      </div>
    </div>
  );
}
