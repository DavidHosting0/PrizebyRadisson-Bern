import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import type {
  ShiftHandoverStateDto,
  ShiftNoteDaySummaryDto,
  ShiftNoteDto,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { interpolate, useI18n } from '@/i18n';
import { useAuth, usePermission } from '@/lib/auth-context';
import { Avatar } from './Avatar';
import { dateOf } from './ui/Calendar';
import { DateField } from './ui/DarkDateInput';
import { NoteText } from './ui/NoteText';
import {
  AreaHeader,
  Count,
  EmptyState,
  FieldError,
  Icon,
  Segmented,
  SendButton,
  TickButton,
  TintTile,
  btnPrimary,
  composeBox,
  composeInput,
  fieldInput,
} from './ui/panel-ui';

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatTime(iso: string, intl: string) {
  return new Date(iso).toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' });
}

function formatDayShort(dateIso: string, intl: string) {
  const [y, m, d] = dateIso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(intl, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function ShiftNotesBoard() {
  const { user } = useAuth();
  const { m, intl } = useI18n();
  const canWrite = usePermission('SHIFT_NOTES_WRITE');
  const qc = useQueryClient();
  const [mode, setMode] = useState<'today' | 'browse'>('today');
  const [browseDate, setBrowseDate] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [forDate, setForDate] = useState(todayIso);
  const [showSchedule, setShowSchedule] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [err, setErr] = useState<string | null>(null);
  /** Folded today, open on a day one looks up. */
  const [doneChoice, setShowDone] = useState<boolean | null>(null);
  const calendarToday = todayIso();

  const handoverQ = useQuery({
    queryKey: ['shift-handover'],
    queryFn: () => api<ShiftHandoverStateDto>('/shift-handover'),
    staleTime: 60_000,
  });

  const operatingDay = handoverQ.data?.activeDate ?? calendarToday;
  const viewingDate = mode === 'today' ? operatingDay : browseDate;

  useEffect(() => {
    if (handoverQ.data?.activeDate && !showSchedule) {
      setForDate(handoverQ.data.activeDate);
    }
  }, [handoverQ.data?.activeDate, showSchedule]);

  const daysQ = useQuery({
    queryKey: ['shift-notes', 'days'],
    queryFn: () => api<ShiftNoteDaySummaryDto[]>('/shift-notes/days'),
    enabled: mode === 'browse',
    refetchInterval: 30_000,
  });

  const notesQ = useQuery({
    queryKey: ['shift-notes', 'day', viewingDate],
    queryFn: () => api<ShiftNoteDto[]>(`/shift-notes?date=${viewingDate}`),
    enabled: Boolean(viewingDate),
    refetchInterval: mode === 'today' ? 15_000 : 30_000,
  });

  const notes = notesQ.data ?? [];

  const createMut = useMutation({
    mutationFn: (payload: { text: string; date: string }) =>
      api<ShiftNoteDto>('/shift-notes', {
        method: 'POST',
        body: JSON.stringify({ forDate: payload.date, body: payload.text }),
      }),
    onSuccess: (_note, vars) => {
      setBody('');
      setErr(null);
      qc.invalidateQueries({ queryKey: ['shift-notes'] });
      if (vars.date !== operatingDay) {
        setMode('browse');
        setBrowseDate(vars.date);
        setShowSchedule(false);
        setForDate(operatingDay);
      }
    },
    onError: (e: Error) => setErr(e.message),
  });

  const updateMut = useMutation({
    mutationFn: (payload: { id: string; body: string }) =>
      api<ShiftNoteDto>(`/shift-notes/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: payload.body }),
      }),
    onSuccess: () => {
      setEditingId(null);
      setEditBody('');
      setErr(null);
      qc.invalidateQueries({ queryKey: ['shift-notes'] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const toggleCompleteMut = useMutation({
    mutationFn: (payload: { id: string; completed: boolean }) =>
      api<ShiftNoteDto>(`/shift-notes/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: payload.completed }),
      }),
    onMutate: async ({ id, completed }) => {
      await qc.cancelQueries({ queryKey: ['shift-notes', 'day', viewingDate] });
      const key = ['shift-notes', 'day', viewingDate] as const;
      const prev = qc.getQueryData<ShiftNoteDto[]>(key);
      if (prev) {
        qc.setQueryData<ShiftNoteDto[]>(
          key,
          prev
            .map((n) =>
              n.id === id
                ? {
                    ...n,
                    completed,
                    completedAt: completed ? new Date().toISOString() : null,
                    completedBy: completed
                      ? { id: user?.id ?? '', name: user?.name ?? '' }
                      : null,
                  }
                : n,
            )
            .sort((a, b) => {
              if (a.completed !== b.completed) return a.completed ? 1 : -1;
              return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            }),
        );
      }
      return { prev, key };
    },
    onError: (e: Error, _vars, ctx) => {
      if (ctx?.prev && ctx.key) qc.setQueryData(ctx.key, ctx.prev);
      setErr(e.message);
    },
    onSuccess: (note) => {
      const key = ['shift-notes', 'day', note.forDate] as const;
      const prev = qc.getQueryData<ShiftNoteDto[]>(key);
      if (prev) {
        qc.setQueryData(
          key,
          prev
            .map((n) => (n.id === note.id ? note : n))
            .sort((a, b) => {
              if (a.completed !== b.completed) return a.completed ? 1 : -1;
              return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            }),
        );
      } else {
        qc.invalidateQueries({ queryKey: ['shift-notes'] });
      }
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api(`/shift-notes/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shift-notes'] }),
  });

  function send() {
    const text = body.trim();
    if (!text) return;
    createMut.mutate({ text, date: forDate || operatingDay });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send();
  }

  const isFuture = forDate > operatingDay;
  const showComposer = canWrite && mode === 'today';
  const showDayList = mode === 'browse' && !browseDate;
  const loading = showDayList ? daysQ.isLoading : notesQ.isLoading;
  /** Just ticked off: stays where it is for a moment, so that one sees it turn green. */
  const [staying, setStaying] = useState<string[]>([]);
  const keepInPlace = (id: string) => {
    setStaying((old) => [...old, id]);
    window.setTimeout(() => setStaying((old) => old.filter((x) => x !== id)), 900);
  };
  const newestFirst = (a: ShiftNoteDto, b: ShiftNoteDto) => b.createdAt.localeCompare(a.createdAt);
  const showDone = doneChoice ?? (mode === 'browse');
  const openNotes = notes.filter((n) => !n.completed || staying.includes(n.id)).sort(newestFirst);
  const doneNotes = notes.filter((n) => n.completed && !staying.includes(n.id));

  const sub =
    mode === 'today'
      ? `${handoverQ.data?.activeShiftLabel ?? m.common.ellipsis} · ${formatDayShort(operatingDay, intl)}`
      : browseDate
        ? formatDayShort(browseDate, intl)
        : m.notes.daysWithNotes;

  const small = 'grid h-6 w-6 place-items-center rounded-[7px] text-p-muted transition hover:bg-p-tile';

  const noteCard = (n: ShiftNoteDto) => {
    const editable = n.automatic || user?.id === n.createdBy.id;
    const editing = editingId === n.id;
    const toggle = () => {
      const completed = !n.completed;
      if (completed) keepInPlace(n.id);
      toggleCompleteMut.mutate({ id: n.id, completed });
    };
    return (
      <li
        key={n.id}
        className={clsx(
          'flex gap-2.5 rounded-[15px] border p-2.5 transition-colors duration-300',
          n.completed ? 'border-[color:var(--p-done-line)] bg-[color:var(--p-done-card)]' : 'border-p-line bg-p-surface shadow-soft',
        )}
      >
        {n.automatic ? (
          <TintTile look={{ icon: 'robot', tint: 'violet' }} size={30} className="!rounded-full" />
        ) : (
          <Avatar name={n.createdBy.name} size={30} />
        )}
        <div className="min-w-0 flex-1">
          {editing ? (
            <div className="space-y-1.5">
              <textarea
                rows={4}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                className={`${fieldInput} !h-auto resize-none py-2 !text-[13.5px] !leading-[20px]`}
                autoFocus
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className={clsx(btnPrimary, '!h-8')}
                  disabled={updateMut.isPending || !editBody.trim()}
                  onClick={() => updateMut.mutate({ id: n.id, body: editBody.trim() })}
                >
                  {m.notes.save}
                </button>
                <button
                  type="button"
                  className="h-8 rounded-[10px] px-2.5 text-[12px] font-medium text-p-muted transition hover:bg-p-hover hover:text-p-text"
                  onClick={() => {
                    setEditingId(null);
                    setEditBody('');
                  }}
                >
                  {m.common.cancel}
                </button>
              </div>
            </div>
          ) : (
            <>
              <NoteText className={clsx('text-[13.5px] leading-[20px]', n.completed ? 'text-p-soft' : 'font-medium text-p-text')} quiet={n.completed}>
                {n.body}
              </NoteText>
              <div className="mt-1 flex min-h-6 items-center text-[11px] leading-[15px] text-p-muted">
                <span className="min-w-0 truncate">
                  {n.completed && n.completedBy && n.completedAt ? (
                    <span className="font-medium text-p-green">
                      {interpolate(m.notes.doneBy, { name: n.completedBy.name.split(' ')[0], time: formatTime(n.completedAt, intl) })}
                    </span>
                  ) : (
                    <>
                      {n.automatic ? m.notes.automaticAuthor.split(' · ')[0] : n.createdBy.name}, {formatTime(n.createdAt, intl)}
                      {n.updatedAt !== n.createdAt && !n.automatic ? ` ${m.notes.editedSuffix}` : ''}
                    </>
                  )}
                </span>
                {canWrite && editable && !n.completed && (
                  <span className="ml-1.5 flex shrink-0">
                    <button
                      type="button"
                      aria-label={m.notes.edit}
                      title={m.notes.edit}
                      className={clsx(small, 'hover:text-p-text')}
                      onClick={() => {
                        setEditingId(n.id);
                        setEditBody(n.body);
                      }}
                    >
                      <Icon name="pencil" size={15} />
                    </button>
                    <button type="button" aria-label={m.notes.delete} title={m.notes.delete} className={clsx(small, 'hover:text-p-red')} onClick={() => deleteMut.mutate(n.id)}>
                      <Icon name="trash" size={15} />
                    </button>
                  </span>
                )}
              </div>
            </>
          )}
        </div>
        {canWrite && !editing && <TickButton done={n.completed} label={n.completed ? m.notes.ariaMarkOpen : m.notes.ariaMarkDone} onClick={toggle} />}
      </li>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-p-canvas">
      <AreaHeader
        title={m.notes.title}
        sub={sub}
        onBack={mode === 'browse' && browseDate ? () => setBrowseDate(null) : undefined}
      />

      <div className="shrink-0 px-2.5 pb-1.5">
        <Segmented
          value={mode}
          options={[
            ['today', m.notes.tabToday],
            ['browse', m.notes.tabBrowse],
          ]}
          onChange={(id) => {
            setMode(id);
            if (id === 'today') setBrowseDate(null);
          }}
        />
      </div>

      <div className="panel-scroll-hidden fade-ends min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-3 pt-1">
        {showDayList ? (
          loading ? (
            <p className="py-4 text-center text-[11px] text-p-muted">{m.notes.loading}</p>
          ) : (daysQ.data?.length ?? 0) === 0 ? (
            <EmptyState icon="notes" text={m.notes.emptyDays} />
          ) : (
            <ul className="rows">
              {(daysQ.data ?? []).map((day) => (
                <li key={day.date}>
                  <button type="button" onClick={() => setBrowseDate(day.date)} className="flex w-full items-center gap-2.5 rounded-[12px] px-1.5 py-2 text-left transition hover:bg-p-hover">
                    <span className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-[11px] text-[14px] font-semibold tabular-nums', day.date === operatingDay ? 't-rose' : 't-plain')}>
                      {Number(day.date.slice(8))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium leading-[17px] text-p-text">
                        {day.date === operatingDay ? m.notes.today : dateOf(day.date).toLocaleDateString(intl, { weekday: 'long' })}
                      </span>
                      <span className="block truncate text-[11px] leading-[15px] text-p-muted">
                        {dateOf(day.date).toLocaleDateString(intl, { day: 'numeric', month: 'long' })}
                      </span>
                    </span>
                    <Count info>{day.count}</Count>
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : loading ? (
          <p className="py-4 text-center text-[11px] text-p-muted">{m.notes.loading}</p>
        ) : notes.length === 0 ? (
          <EmptyState icon="notes" text={m.notes.emptyDay} />
        ) : (
          <>
            <ul className="flex flex-col gap-2">{openNotes.map(noteCard)}</ul>
            {doneNotes.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setShowDone(!showDone)}
                  aria-expanded={showDone}
                  className={clsx('flex w-full items-center gap-2 rounded-[12px] px-1 py-1.5 text-left text-[12.5px] transition hover:bg-p-hover', openNotes.length > 0 && 'mt-2')}
                >
                  <TintTile look={{ icon: 'done', tint: 'green' }} size={26} />
                  <span className="flex-1 font-semibold text-p-text">{interpolate(m.panel.notesDone, { count: doneNotes.length })}</span>
                  <span className="pr-1 text-[11.5px] font-medium text-p-muted">{showDone ? 'ausblenden' : 'anzeigen'}</span>
                </button>
                {showDone && <ul className="mt-1.5 flex flex-col gap-2">{doneNotes.map(noteCard)}</ul>}
              </>
            )}
          </>
        )}
      </div>

      {showComposer && (
        <form onSubmit={onSubmit} className={composeBox}>
          {(showSchedule || isFuture) && (
            <div className="mb-1 flex items-center gap-2 rounded-[11px] bg-p-amber-bg px-2.5 py-1.5">
              <span className="shrink-0 text-[11px] font-medium text-p-amber">{m.notes.targetDay}</span>
              <DateField min={operatingDay} value={forDate} onPick={setForDate} className="flex-1" label={m.notes.targetDay} />
              {isFuture && (
                <button
                  type="button"
                  className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium text-p-amber transition hover:text-p-text"
                  onClick={() => {
                    setForDate(operatingDay);
                    setShowSchedule(false);
                  }}
                >
                  {m.notes.today}
                </button>
              )}
            </div>
          )}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowSchedule((v) => !v)}
              aria-label={m.notes.schedule}
              aria-pressed={showSchedule || isFuture}
              title={m.notes.schedule}
              className={clsx(
                'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] transition duration-tap',
                showSchedule || isFuture
                  ? 'bg-p-amber-bg text-p-amber'
                  : 'bg-p-tile text-[color:var(--p-icon)] hover:bg-p-hover',
              )}
            >
              <Icon name="calendar" size={18} />
            </button>
            <input
              type="text"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder={
                isFuture
                  ? interpolate(m.notes.placeholderFuture, { date: formatDayShort(forDate, intl) })
                  : m.notes.placeholder
              }
              className={composeInput}
            />
            <SendButton label={m.panel.send} disabled={createMut.isPending || !body.trim()} icon={isFuture ? 'check' : 'send'} />
          </div>
          <FieldError>{err}</FieldError>
        </form>
      )}
    </div>
  );
}
