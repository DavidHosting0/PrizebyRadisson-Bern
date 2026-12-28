import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import {
  HOTEL_TIME_ZONE,
  intlLocale,
  SHIFT_HANDOVER_NOTE_MAX_LENGTH,
  type ShiftHandoverNoteDto,
  type ShiftHandoverStateDto,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { useLocale } from '@/lib/locale-context';
import { Button } from '@/components/ui/Button';
import { APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';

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
  const t = useTranslations('shiftHandover');
  const tCommon = useTranslations('common');
  const intl = intlLocale(useLocale().locale);
  const qc = useQueryClient();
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
    onSuccess: show,
    onError: (error: Error) => {
      onError(error);
      void qc.invalidateQueries({ queryKey: ['shift-handover'] });
    },
  });
  const quiet = 'min-h-[44px] border-sidebar-border bg-transparent text-white hover:bg-white/10';

  return (
    <section className={clsx(APP_DARK_CARD, 'px-4 py-3')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-white">{t('notesTitle')}</h2>
        {draft === null && (
          <Button type="button" variant="secondary" className={quiet} onClick={() => onDraft('')}>
            {t('noteAdd')}
          </Button>
        )}
      </div>

      {notes.length > 0 && (
        <ul className="mt-2 divide-y divide-sidebar-border/60">
          {notes.map((note) => (
            <li key={note.id} className="flex items-start gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-wrap break-words text-sm text-white">{note.text}</p>
                <p className="mt-1 text-xs text-sidebar-muted">
                  {[
                    note.createdBy?.name,
                    new Date(note.createdAt).toLocaleTimeString(intl, { timeZone: HOTEL_TIME_ZONE, hour: '2-digit', minute: '2-digit' }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              {note.canDelete && (
                <Button
                  type="button"
                  variant="ghostOnDark"
                  className="min-h-[44px] shrink-0 text-red-400"
                  disabled={remove.isPending && remove.variables === note.id}
                  onClick={() => remove.mutate(note.id)}
                >
                  {tCommon('delete')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {draft !== null && (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) add.mutate(draft.trim());
          }}
        >
          <textarea
            rows={3}
            autoFocus
            className={clsx(APP_DARK_INPUT, 'w-full resize-y py-2')}
            value={draft}
            maxLength={SHIFT_HANDOVER_NOTE_MAX_LENGTH}
            placeholder={t('notePlaceholder')}
            aria-label={t('notesTitle')}
            disabled={add.isPending}
            onChange={(e) => onDraft(e.target.value)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" className={quiet} disabled={add.isPending} onClick={() => onDraft(null)}>
              {t('cancel')}
            </Button>
            <Button type="submit" variant="action" className="min-h-[44px]" disabled={add.isPending || !draft.trim()}>
              {tCommon('save')}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
