import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SHIFT_HANDOVER_NOTE_MAX_LENGTH, type ShiftHandoverNoteDto, type ShiftHandoverStateDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { useI18n } from '@/i18n';
import { Avatar } from './Avatar';
import { NoteText } from './ui/NoteText';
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
    <section className="mb-2.5">
      <SectionLabel
        className="!px-1"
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
            <li key={note.id} className="flex gap-2.5 rounded-[15px] border border-p-line bg-p-surface p-2.5 shadow-soft">
              <Avatar name={note.createdBy?.name ?? '?'} size={30} />
              <div className="min-w-0 flex-1">
                <NoteText className="text-[13.5px] font-medium leading-[20px] text-p-text">{note.text}</NoteText>
                <p className="mt-1 truncate text-[11px] leading-[15px] text-p-muted">
                  {note.createdBy?.name}, {new Date(note.createdAt).toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
              {note.canDelete && (
                <button
                  type="button"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-[9px] text-p-muted transition hover:bg-p-hover hover:text-p-red disabled:opacity-50"
                  aria-label={m.notes.delete}
                  title={m.notes.delete}
                  disabled={removing === note.id}
                  onClick={() => remove.mutate(note.id)}
                >
                  <Icon name="trash" size={16} />
                </button>
              )}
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
