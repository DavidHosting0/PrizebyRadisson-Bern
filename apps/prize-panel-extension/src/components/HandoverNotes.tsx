import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SHIFT_HANDOVER_NOTE_MAX_LENGTH, type ShiftHandoverNoteDto, type ShiftHandoverStateDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { useI18n } from '@/i18n';
import { Icon, SectionLabel, btnOutlineSmall, btnPrimary, btnSecondary, fieldInput } from './ui/panel-ui';

/** Special events of the running shift. They go onto the printed handover sheet. */
export function HandoverNotes({
  notes,
  draft,
  onDraft,
  onError,
}: {
  notes: ShiftHandoverNoteDto[];
  /** Null: nobody is writing. Kept by the board, which warns when the shift is handed over with it. */
  draft: string | null;
  onDraft: (draft: string | null) => void;
  onError: (error: Error) => void;
}) {
  const { m, intl } = useI18n();
  const t = m.handover;
  const qc = useQueryClient();
  const [removing, setRemoving] = useState<string | null>(null);
  const show = (state: ShiftHandoverStateDto) => qc.setQueryData(['shift-handover'], state);

  const add = useMutation({
    mutationFn: (body: string) => api<ShiftHandoverStateDto>('/shift-handover/notes', { method: 'POST', body: JSON.stringify({ body }) }),
    onSuccess: (state) => {
      show(state);
      onDraft(null);
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api<ShiftHandoverStateDto>(`/shift-handover/notes/${id}`, { method: 'DELETE' }),
    onMutate: setRemoving,
    onSuccess: show,
    onError: (error: Error) => {
      onError(error);
      void qc.invalidateQueries({ queryKey: ['shift-handover'] });
    },
    onSettled: () => setRemoving(null),
  });

  return (
    <section className="mx-1.5 mb-2.5">
      <SectionLabel
        className="!px-0.5"
        right={
          draft === null && (
            <button type="button" className={btnOutlineSmall} onClick={() => onDraft('')}>
              <Icon name="plus" size={12} />
              {t.noteAdd}
            </button>
          )
        }
      >
        {t.notesTitle}
      </SectionLabel>

      {notes.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {notes.map((note) => (
            <li key={note.id} className="rounded-[12px] border border-[#2D3A4F] bg-[#1F2938] px-2.5 py-2">
              <div className="flex items-baseline gap-1.5 text-[11px]">
                <span className="min-w-0 truncate font-medium text-[#E8EDF4]">{note.createdBy?.name}</span>
                <span className="shrink-0 text-[#6B7C93]">
                  {new Date(note.createdAt).toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' })}
                </span>
                {note.canDelete && (
                  <button
                    type="button"
                    className="-my-1 -mr-1 ml-auto inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] text-[#6B7C93] transition hover:bg-white/[0.05] hover:text-[#F0B4B4] disabled:opacity-50"
                    aria-label={m.notes.delete}
                    title={m.notes.delete}
                    disabled={removing === note.id}
                    onClick={() => remove.mutate(note.id)}
                  >
                    <Icon name="trash" size={12} />
                  </button>
                )}
              </div>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-[12.5px] leading-[18px] text-[#DCE4EE]">{note.text}</p>
            </li>
          ))}
        </ul>
      )}

      {draft !== null && (
        <form
          className="mt-1.5 space-y-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) add.mutate(draft.trim());
          }}
        >
          <textarea
            rows={3}
            autoFocus
            className={`${fieldInput} !h-auto resize-y py-2`}
            value={draft}
            maxLength={SHIFT_HANDOVER_NOTE_MAX_LENGTH}
            placeholder={t.notePlaceholder}
            aria-label={t.notesTitle}
            disabled={add.isPending}
            onChange={(e) => onDraft(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={btnSecondary} disabled={add.isPending} onClick={() => onDraft(null)}>
              {m.common.cancel}
            </button>
            <button type="submit" className={btnPrimary} disabled={add.isPending || !draft.trim()}>
              {m.notes.save}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
