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
import { DarkDateInput } from './ui/DarkDateInput';
import {
  AreaHeader,
  EmptyState,
  FieldError,
  Icon,
  Pill,
  RoundCheck,
  Segmented,
  SendButton,
  btnPrimary,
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

function formatDayLabel(dateIso: string, intl: string) {
  const [y, m, d] = dateIso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(intl, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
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
  const [showDone, setShowDone] = useState(false);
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
  const openNotes = notes.filter((n) => !n.completed);
  const doneNotes = notes.filter((n) => n.completed);

  const sub =
    mode === 'today'
      ? `${handoverQ.data?.activeShiftLabel ?? m.common.ellipsis} · ${formatDayShort(operatingDay, intl)}`
      : browseDate
        ? formatDayShort(browseDate, intl)
        : m.notes.daysWithNotes;

  const noteCard = (n: ShiftNoteDto) => {
    const editable = n.automatic || user?.id === n.createdBy.id;
    const editing = editingId === n.id;
    const toggling = toggleCompleteMut.isPending && toggleCompleteMut.variables?.id === n.id;
    return (
      <li
        key={n.id}
        className={clsx(
          'rounded-[12px] border px-2.5 py-2',
          n.completed ? 'border-[#243044] bg-transparent' : 'border-[#2D3A4F] bg-[#1F2938]',
        )}
      >
        <div className="flex gap-2.5">
          {canWrite && (
            <span className="pt-px">
              <RoundCheck
                checked={n.completed}
                disabled={toggling}
                label={n.completed ? m.notes.ariaMarkOpen : m.notes.ariaMarkDone}
                onChange={(completed) => toggleCompleteMut.mutate({ id: n.id, completed })}
              />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline gap-1.5 text-[11px]">
              <span className={clsx('min-w-0 truncate font-medium', n.completed ? 'text-sidebar-muted' : 'text-[#E8EDF4]')}>
                {n.automatic ? m.notes.automaticAuthor : n.createdBy.name}
              </span>
              <span className="shrink-0 text-[#6B7C93]">
                {formatTime(n.createdAt, intl)}
                {n.completed && n.completedBy
                  ? ` · ${n.completedBy.name.split(' ')[0]}`
                  : n.updatedAt !== n.createdAt && !n.automatic
                    ? ` ${m.notes.editedSuffix}`
                    : ''}
              </span>
            </p>
            {editing ? (
              <div className="mt-1.5 space-y-1.5">
                <textarea
                  rows={3}
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  className={`${fieldInput} !h-auto resize-y py-2`}
                  autoFocus
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className={clsx(btnPrimary, '!h-7 px-2.5 text-[11.5px]')}
                    disabled={updateMut.isPending || !editBody.trim()}
                    onClick={() => updateMut.mutate({ id: n.id, body: editBody.trim() })}
                  >
                    {m.notes.save}
                  </button>
                  <button
                    type="button"
                    className="h-7 rounded-[8px] px-2 text-[11.5px] text-sidebar-muted transition hover:bg-white/[0.06] hover:text-white"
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
              <p
                className={clsx(
                  'mt-0.5 whitespace-pre-wrap text-[12.5px] leading-[18px]',
                  n.completed ? 'text-sidebar-muted line-through decoration-[#4A5A70]' : 'text-[#DCE4EE]',
                )}
              >
                {n.body}
              </p>
            )}
            {canWrite && editable && !editing && (
              <div className="mt-1 flex gap-0.5">
                <button
                  type="button"
                  className="inline-flex h-6 items-center gap-1 rounded-[7px] px-1.5 text-[10.5px] text-[#6B7C93] transition hover:bg-white/[0.05] hover:text-[#CFE0F1]"
                  onClick={() => {
                    setEditingId(n.id);
                    setEditBody(n.body);
                  }}
                >
                  <Icon name="pencil" size={11} />
                  {m.notes.edit}
                </button>
                <button
                  type="button"
                  className="inline-flex h-6 items-center gap-1 rounded-[7px] px-1.5 text-[10.5px] text-[#6B7C93] transition hover:bg-white/[0.05] hover:text-[#F0B4B4]"
                  onClick={() => deleteMut.mutate(n.id)}
                >
                  <Icon name="trash" size={11} />
                  {m.notes.delete}
                </button>
              </div>
            )}
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <AreaHeader
        title={m.notes.title}
        sub={sub}
        onBack={mode === 'browse' && browseDate ? () => setBrowseDate(null) : undefined}
      />

      <div className="shrink-0 px-3 pb-1 pt-2.5">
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

      <div className="panel-scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3 pt-1.5">
        {showDayList ? (
          loading ? (
            <p className="py-4 text-center text-[11px] text-sidebar-muted">{m.notes.loading}</p>
          ) : (daysQ.data?.length ?? 0) === 0 ? (
            <EmptyState icon="notes" text={m.notes.emptyDays} />
          ) : (
            <ul>
              {(daysQ.data ?? []).map((day) => (
                <li key={day.date}>
                  <button
                    type="button"
                    onClick={() => setBrowseDate(day.date)}
                    className="flex w-full items-center gap-2 border-b border-[#243044] px-1 py-2.5 text-left transition hover:bg-white/[0.03]"
                  >
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-[#E8EDF4]">{formatDayLabel(day.date, intl)}</span>
                    <Pill>{day.count}</Pill>
                    <Icon name="chevronRight" size={13} className="text-[#5E6F87]" />
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : loading ? (
          <p className="py-4 text-center text-[11px] text-sidebar-muted">{m.notes.loading}</p>
        ) : notes.length === 0 ? (
          <EmptyState icon="notes" text={m.notes.emptyDay} />
        ) : (
          <>
            <ul className="flex flex-col gap-2">{openNotes.map(noteCard)}</ul>
            {doneNotes.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setShowDone((v) => !v)}
                  aria-expanded={showDone}
                  className={clsx(
                    'flex w-full items-center gap-1.5 px-0.5 pb-1.5 text-[11px] font-medium text-sidebar-muted transition hover:text-white',
                    openNotes.length > 0 ? 'pt-3' : 'pt-0.5',
                  )}
                >
                  <Icon name={showDone ? 'chevronDown' : 'chevronRight'} size={12} />
                  {interpolate(m.panel.notesDone, { count: doneNotes.length })}
                </button>
                {showDone && <ul className="flex flex-col gap-1.5">{doneNotes.map(noteCard)}</ul>}
              </>
            )}
          </>
        )}
      </div>

      {showComposer && (
        <form onSubmit={onSubmit} className="shrink-0 border-t border-[#243044] px-2.5 pb-2.5 pt-2">
          {(showSchedule || isFuture) && (
            <div className="mb-2 flex items-center gap-2 rounded-[10px] border border-[#5A4A2C] bg-[#2B2519] px-2 py-1.5">
              <span className="shrink-0 text-[11px] font-medium text-[#F2D49B]">{m.notes.targetDay}</span>
              <DarkDateInput
                min={operatingDay}
                value={forDate}
                onChange={(e) => setForDate(e.target.value || operatingDay)}
                className="min-w-0 flex-1"
              />
              {isFuture && (
                <button
                  type="button"
                  className="shrink-0 rounded-full px-2 py-0.5 text-[11px] text-sidebar-muted ring-1 ring-white/15 transition hover:text-white"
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
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSchedule((v) => !v)}
              aria-label={m.notes.schedule}
              aria-pressed={showSchedule || isFuture}
              title={m.notes.schedule}
              className={clsx(
                'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition duration-tap',
                showSchedule || isFuture
                  ? 'bg-[#3A3222] text-[#F2D49B]'
                  : 'text-sidebar-muted hover:bg-white/[0.06] hover:text-white',
              )}
            >
              <Icon name="calendar" size={16} />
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
