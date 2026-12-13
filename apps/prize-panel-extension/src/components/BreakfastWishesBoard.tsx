import { FormEvent, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BREAKFAST_WISH_TAGS, type BreakfastSpecialWishDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { useI18n } from '@/i18n';
import { usePermission } from '@/lib/auth-context';
import { DarkSelect } from './ui/DarkSelect';
import {
  AddButton,
  AreaHeader,
  ChoiceChip,
  EmptyState,
  FieldError,
  Icon,
  LoadingRows,
  RoomBadge,
  Sheet,
  SheetTitle,
  btnPrimary,
  btnSecondary,
  fieldInput,
} from './ui/panel-ui';

type RoomOpt = { id: string; roomNumber: string };

function isoOf(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseIso(iso: string) {
  const [y, mo, d] = iso.split('-').map(Number);
  return new Date(y, mo - 1, d);
}

function shiftIso(iso: string, days: number) {
  const d = parseIso(iso);
  d.setDate(d.getDate() + days);
  return isoOf(d);
}

export function BreakfastWishesBoard() {
  const { m, intl } = useI18n();
  const canWrite = usePermission('BREAKFAST_WISHES_WRITE');
  const qc = useQueryClient();
  const todayIso = isoOf(new Date());
  const [date, setDate] = useState(todayIso);
  const [showForm, setShowForm] = useState(false);
  const [roomId, setRoomId] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const pickerRef = useRef<HTMLInputElement>(null);

  const tagLabel = (tag: string) => {
    switch (tag) {
      case 'glutenfrei':
        return m.breakfastWishes.tagGlutenfrei;
      case 'vegan':
        return m.breakfastWishes.tagVegan;
      case 'vegetarisch':
        return m.breakfastWishes.tagVegetarisch;
      case 'laktosefrei':
        return m.breakfastWishes.tagLaktosefrei;
      case 'schweinefleischfrei':
        return m.breakfastWishes.tagSchweinefleischfrei;
      case 'allergie':
        return m.breakfastWishes.tagAllergie;
      case 'andere':
        return m.breakfastWishes.tagAndere;
      default:
        return tag;
    }
  };

  const dayLabel = useMemo(() => {
    const d = parseIso(date);
    const full = d.toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' });
    const rel =
      date === todayIso
        ? m.panel.today
        : date === shiftIso(todayIso, 1)
          ? m.panel.tomorrow
          : date === shiftIso(todayIso, -1)
            ? m.panel.yesterday
            : null;
    return rel ? `${rel}, ${full}` : full;
  }, [date, todayIso, intl, m]);

  const listQ = useQuery({
    queryKey: ['breakfast', 'wishes', date, 'OPEN'],
    queryFn: () => api<BreakfastSpecialWishDto[]>(`/breakfast/wishes?date=${date}&status=OPEN`),
  });

  const roomsQ = useQuery({
    queryKey: ['rooms', 'list'],
    queryFn: () => api<RoomOpt[]>('/rooms'),
    enabled: showForm,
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
      api('/breakfast/wishes', {
        method: 'POST',
        body: JSON.stringify({
          roomId,
          serviceDate: date,
          tags,
          note: note || null,
        }),
      }),
    onSuccess: () => {
      setTags([]);
      setNote('');
      setRoomId('');
      setShowForm(false);
      setErr(null);
      qc.invalidateQueries({ queryKey: ['breakfast', 'wishes'] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const doneMut = useMutation({
    mutationFn: (id: string) =>
      api(`/breakfast/wishes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'DONE' }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['breakfast', 'wishes'] }),
  });

  function toggleTag(tag: string) {
    setTags((prev) => (prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!roomId || tags.length === 0) {
      setErr(m.breakfastWishes.incomplete);
      return;
    }
    createMut.mutate();
  }

  const wishes = listQ.data ?? [];
  const arrow =
    'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] text-sidebar-muted transition hover:bg-white/[0.06] hover:text-white';

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <AreaHeader
        title={m.nav.breakfastWishesTitle}
        actions={canWrite ? <AddButton label={m.breakfastWishes.newWish} onClick={() => setShowForm(true)} /> : undefined}
      />

      <div className="flex shrink-0 items-center gap-1 border-b border-[#243044] px-1.5 py-1">
        <button type="button" className={arrow} aria-label={m.panel.prevDay} onClick={() => setDate((d) => shiftIso(d, -1))}>
          <Icon name="back" size={15} />
        </button>
        <div className="relative min-w-0 flex-1">
          <button
            type="button"
            onClick={() => pickerRef.current?.showPicker?.()}
            className="w-full truncate rounded-[8px] px-2 py-1.5 text-center text-[12px] font-medium text-[#E8EDF4] transition hover:bg-white/[0.04]"
          >
            {dayLabel}
          </button>
          <input
            ref={pickerRef}
            type="date"
            tabIndex={-1}
            aria-hidden
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="pointer-events-none absolute inset-0 opacity-0 [color-scheme:dark]"
          />
        </div>
        <button type="button" className={arrow} aria-label={m.panel.nextDay} onClick={() => setDate((d) => shiftIso(d, 1))}>
          <Icon name="chevronRight" size={15} />
        </button>
      </div>

      <div className="panel-scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {listQ.isLoading ? (
          <LoadingRows rows={3} />
        ) : wishes.length === 0 ? (
          <EmptyState icon="coffee" text={m.breakfastWishes.empty} />
        ) : (
          <ul className="px-3 py-1">
            {wishes.map((w) => (
              <li key={w.id} className="flex items-start gap-2.5 border-b border-[#243044] py-2.5 last:border-0">
                <RoomBadge number={w.room.roomNumber} />
                <div className="min-w-0 flex-1 pt-[3px]">
                  <div className="flex flex-wrap gap-1">
                    {w.tags.map((tag) => (
                      <span key={tag} className="rounded-full bg-[#2A3346] px-2 py-[1px] text-[11px] text-[#D5DEEA]">
                        {tagLabel(tag)}
                      </span>
                    ))}
                  </div>
                  {w.note && <p className="mt-1 text-[11.5px] leading-snug text-sidebar-muted">{w.note}</p>}
                </div>
                {canWrite && (
                  <button
                    type="button"
                    aria-label={m.breakfastWishes.markDone}
                    title={m.breakfastWishes.markDone}
                    disabled={doneMut.isPending && doneMut.variables === w.id}
                    onClick={() => doneMut.mutate(w.id)}
                    className="mt-px inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-success/45 text-[#7FCFA0] transition hover:bg-success hover:text-white disabled:opacity-50"
                  >
                    <Icon name="check" size={14} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {showForm && canWrite && (
        <Sheet onClose={closeForm} busy={createMut.isPending} label={m.breakfastWishes.newWish}>
          <SheetTitle title={m.breakfastWishes.newWish} sub={dayLabel} onClose={closeForm} closeLabel={m.panel.close} />
          <form className="space-y-2.5" onSubmit={onSubmit}>
            <DarkSelect value={roomId} onChange={setRoomId} options={roomOptions} placeholder={m.breakfastWishes.roomPlaceholder} maxListHeight={140} inline />
            <div>
              <p className="mb-1.5 text-[11px] font-medium text-sidebar-muted">{m.breakfastWishes.tagsLabel}</p>
              <div className="flex flex-wrap gap-1.5">
                {BREAKFAST_WISH_TAGS.map((tag) => (
                  <ChoiceChip key={tag} active={tags.includes(tag)} onClick={() => toggleTag(tag)}>
                    {tagLabel(tag)}
                  </ChoiceChip>
                ))}
              </div>
            </div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder={m.breakfastWishes.notePlaceholder}
              className={`${fieldInput} !h-auto resize-none py-2`}
            />
            <FieldError>{err}</FieldError>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button type="button" className={btnSecondary} onClick={closeForm}>
                {m.common.cancel}
              </button>
              <button type="submit" className={btnPrimary} disabled={createMut.isPending}>
                {m.breakfastWishes.save}
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </div>
  );
}
