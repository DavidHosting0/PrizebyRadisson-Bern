import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ComplaintHeatmapEntryDto, GuestComplaintCategory, GuestComplaintDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { interpolate, useI18n } from '@/i18n';
import { usePermission } from '@/lib/auth-context';
import { DarkSelect } from './ui/DarkSelect';
import {
  AddButton,
  AreaHeader,
  ChoiceChip,
  EmptyState,
  FieldError,
  LoadingRows,
  RoomBadge,
  SectionLabel,
  Sheet,
  SheetTitle,
  btnPrimary,
  btnSecondary,
  fieldInput,
} from './ui/panel-ui';

type RoomOpt = { id: string; roomNumber: string };

const EARLIER_LIMIT = 20;

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Monday 00:00 of the current week. */
function startOfWeek(d: Date) {
  const s = startOfDay(d);
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  return s;
}

/**
 * Complaints are a log only: which rooms get the most complaints. Nothing to finish here
 * (the website keeps its own "resolve"); new entries can be added.
 */
export function ComplaintsBoard() {
  const { m, intl } = useI18n();
  const canWrite = usePermission('COMPLAINTS_WRITE');
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState<GuestComplaintCategory>('ROOM');
  const [roomId, setRoomId] = useState('');
  const [description, setDescription] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const listQ = useQuery({
    queryKey: ['complaints', 'all-for-stats'],
    queryFn: () => api<GuestComplaintDto[]>('/complaints'),
  });

  const heatQ = useQuery({
    queryKey: ['complaints', 'heatmap'],
    queryFn: () => api<ComplaintHeatmapEntryDto[]>('/complaints/heatmap'),
  });

  const roomsQ = useQuery({
    queryKey: ['rooms', 'list'],
    queryFn: () => api<RoomOpt[]>('/rooms'),
    enabled: showForm && category === 'ROOM',
  });

  const roomOptions = useMemo(
    () =>
      [...(roomsQ.data ?? [])]
        .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, 'de', { numeric: true }))
        .map((r) => ({ value: r.id, label: r.roomNumber })),
    [roomsQ.data],
  );

  const closeForm = () => {
    setShowForm(false);
    setErr(null);
  };

  const createMut = useMutation({
    mutationFn: () =>
      api('/complaints', {
        method: 'POST',
        body: JSON.stringify({
          category,
          roomId: category === 'ROOM' ? roomId : null,
          description,
        }),
      }),
    onSuccess: () => {
      setDescription('');
      setShowForm(false);
      setErr(null);
      qc.invalidateQueries({ queryKey: ['complaints'] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!description.trim() || (category === 'ROOM' && !roomId)) {
      setErr(m.complaints.incomplete);
      return;
    }
    createMut.mutate();
  }

  const groups = useMemo(() => {
    const now = new Date();
    const today = startOfDay(now).getTime();
    const week = startOfWeek(now).getTime();
    const sorted = [...(listQ.data ?? [])].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return {
      today: sorted.filter((c) => new Date(c.createdAt).getTime() >= today),
      week: sorted.filter((c) => {
        const t = new Date(c.createdAt).getTime();
        return t < today && t >= week;
      }),
      earlier: sorted.filter((c) => new Date(c.createdAt).getTime() < week).slice(0, EARLIER_LIMIT),
    };
  }, [listQ.data]);

  const top = (heatQ.data ?? []).slice(0, 3);
  const topMax = Math.max(1, ...top.map((t) => t.count));
  const todayCount = groups.today.length;

  const entry = (c: GuestComplaintDto, withDate: boolean) => {
    const at = new Date(c.createdAt);
    const time = at.toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' });
    const when = withDate ? `${at.toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}` : time;
    return (
      <li key={c.id} className="flex items-start gap-2.5 border-b border-[#243044] py-2.5 last:border-0">
        {c.category === 'ROOM' && c.room ? (
          <RoomBadge number={c.room.roomNumber} />
        ) : (
          <span className="inline-flex h-[26px] min-w-[44px] shrink-0 items-center justify-center rounded-[8px] border border-[#2D3A4F] bg-white/[0.03] px-1.5 text-[11px] text-sidebar-muted">
            {m.complaints.categoryOther}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="line-clamp-3 whitespace-pre-wrap text-[12px] leading-[17px] text-[#DCE4EE]">{c.description}</p>
          <p className="mt-0.5 truncate text-[10.5px] text-sidebar-muted">
            {c.createdBy.name.split(' ')[0]} · {when}
          </p>
        </div>
      </li>
    );
  };

  const empty = !listQ.isLoading && (listQ.data ?? []).length === 0;

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <AreaHeader
        title={m.nav.complaintsTitle}
        sub={
          listQ.isLoading
            ? undefined
            : todayCount === 0
              ? m.panel.complaintsLoggedNone
              : interpolate(m.panel.complaintsLogged, { count: todayCount })
        }
        actions={canWrite ? <AddButton label={m.complaints.newComplaint} onClick={() => setShowForm(true)} /> : undefined}
      />

      <div className="panel-scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2">
        {top.length > 0 && (
          <>
            <SectionLabel right={<span className="text-[10.5px] text-[#6B7C93]">{m.panel.topRoomsHint}</span>}>
              {m.panel.topRooms}
            </SectionLabel>
            <ul className="mx-3 space-y-2 rounded-[12px] border border-[#2D3A4F] bg-[#1F2938] px-3 py-2.5">
              {top.map((t) => (
                <li key={t.roomId} className="flex items-center gap-2.5">
                  <RoomBadge number={t.roomNumber} />
                  <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                    <span
                      className="block h-full rounded-full bg-[#5B87B3]"
                      style={{ width: `${Math.max(6, Math.round((t.count / topMax) * 100))}%` }}
                    />
                  </span>
                  <span className="w-7 shrink-0 text-right text-[12px] font-medium tabular-nums text-[#CFE0F1]">{t.count}×</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {listQ.isLoading ? (
          <LoadingRows rows={3} />
        ) : empty ? (
          <EmptyState icon="flag" text={m.panel.complaintsEmpty} />
        ) : (
          <>
            {groups.today.length > 0 && (
              <>
                <SectionLabel>{m.panel.today}</SectionLabel>
                <ul className="px-3">{groups.today.map((c) => entry(c, false))}</ul>
              </>
            )}
            {groups.week.length > 0 && (
              <>
                <SectionLabel>{m.panel.thisWeek}</SectionLabel>
                <ul className="px-3">{groups.week.map((c) => entry(c, true))}</ul>
              </>
            )}
            {groups.earlier.length > 0 && (
              <>
                <SectionLabel>{m.panel.earlier}</SectionLabel>
                <ul className="px-3">{groups.earlier.map((c) => entry(c, true))}</ul>
              </>
            )}
          </>
        )}
      </div>

      {showForm && canWrite && (
        <Sheet onClose={closeForm} busy={createMut.isPending} label={m.complaints.newComplaint}>
          <SheetTitle title={m.complaints.newComplaint} onClose={closeForm} closeLabel={m.panel.close} />
          <form className="space-y-2.5" onSubmit={onSubmit}>
            <div className="flex gap-1.5">
              <ChoiceChip active={category === 'ROOM'} onClick={() => setCategory('ROOM')}>
                {m.complaints.categoryRoom}
              </ChoiceChip>
              <ChoiceChip active={category === 'OTHER'} onClick={() => setCategory('OTHER')}>
                {m.complaints.categoryOther}
              </ChoiceChip>
            </div>
            {category === 'ROOM' && (
              <DarkSelect value={roomId} onChange={setRoomId} options={roomOptions} placeholder={m.complaints.roomPlaceholder} maxListHeight={140} inline />
            )}
            <textarea
              className={`${fieldInput} !h-auto min-h-[76px] resize-none py-2`}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
            <FieldError>{err}</FieldError>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button type="button" className={btnSecondary} onClick={closeForm}>
                {m.common.cancel}
              </button>
              <button type="submit" className={btnPrimary} disabled={createMut.isPending}>
                {m.complaints.save}
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </div>
  );
}
