'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { FloorPlanCanvasFrame } from '@/components/rooms/FloorPlanChrome';
import { Button } from '@/components/ui/Button';
import { AppPageChrome, AppPageBody, APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { useFloorLabel } from '@/lib/hooks/useFloorLabel';

type LayoutElement = {
  id: string;
  kind: 'room' | 'staff' | 'elevator' | 'corridor' | 'glass';
  x: number;
  y: number;
  w: number;
  h: number;
  roomNumber?: string;
};

type RoomRow = { id: string; roomNumber: string; floor: number | null };
type PlanRow = { floor: number; layout: LayoutElement[]; updatedAt: string };

const FLOOR_CHOICES = [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8];
const ELEMENT_KINDS: LayoutElement['kind'][] = ['room', 'corridor', 'elevator', 'staff', 'glass'];
const GRID_COLS = 30;
const GRID_ROWS = 14;

function newId() {
  return `el-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function AdminFloorPlansPage() {
  const qc = useQueryClient();
  const t = useTranslations('admin.floorPlanPage');
  const tPlan = useTranslations('floorPlan');
  const tCol = useTranslations('frontOfficeBackup.col');
  const tCommon = useTranslations('common');
  const tToast = useTranslations('toast');
  const floorLabel = useFloorLabel();
  const kindLabel = (kind: LayoutElement['kind']): string =>
    kind === 'room' ? tCol('room') : kind === 'corridor' ? tPlan('corridorName') : tPlan(kind);
  const [floor, setFloor] = useState<number>(2);
  const [copyFromFloor, setCopyFromFloor] = useState<number>(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<{
    id: string;
    mode: 'move' | 'resize';
    startClientX: number;
    startClientY: number;
    origin: LayoutElement;
  } | null>(null);

  const { data: rooms = [] } = useQuery({
    queryKey: ['rooms', 'admin-floor-plans'],
    queryFn: () => api<RoomRow[]>('/rooms'),
  });

  const { data: plan } = useQuery({
    queryKey: ['admin-floor-plan', floor],
    queryFn: () => api<PlanRow | null>(`/floor-plans/${floor}`),
  });
  const { data: allPlans = [] } = useQuery({
    queryKey: ['admin-floor-plans-all'],
    queryFn: () => api<PlanRow[]>('/floor-plans'),
  });

  const [draft, setDraft] = useState<LayoutElement[]>([]);
  const sourceLayout = useMemo(() => plan?.layout ?? [], [plan?.updatedAt, floor]);

  useEffect(() => {
    setDraft(sourceLayout);
  }, [floor, plan?.updatedAt, sourceLayout]);

  const roomOptions = useMemo(
    () =>
      rooms
        .filter((r) => r.floor === floor)
        .sort((a, b) => parseInt(a.roomNumber, 10) - parseInt(b.roomNumber, 10)),
    [rooms, floor],
  );

  const save = useMutation({
    mutationFn: (layout: LayoutElement[]) =>
      api(`/floor-plans/${floor}`, {
        method: 'PUT',
        body: JSON.stringify({ layout }),
      }),
    onSuccess: () => {
      setSaveError(null);
      setSaveMessage(t('saved', { floor: floorLabel(floor) }));
      qc.invalidateQueries({ queryKey: ['admin-floor-plan', floor] });
      qc.invalidateQueries({ queryKey: ['floor-plan-layout', floor] });
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : tToast('error');
      setSaveMessage(null);
      setSaveError(msg);
    },
  });

  function addElement(el: LayoutElement) {
    setSelectedId(el.id);
    setDraft((prev) => [...prev, el]);
  }

  function addElementFromDrop(kind: LayoutElement['kind'], dropX: number, dropY: number, room?: string) {
    const baseW = kind === 'corridor' ? 6 : kind === 'glass' ? 4 : 2;
    const baseH = kind === 'corridor' ? 2 : 1;
    const el: LayoutElement = {
      id: newId(),
      kind,
      x: Math.max(1, Math.min(GRID_COLS, dropX)),
      y: Math.max(1, Math.min(GRID_ROWS, dropY)),
      w: baseW,
      h: baseH,
      roomNumber: kind === 'room' ? room || undefined : undefined,
    };
    addElement(el);
  }

  function updateEl(id: string, patch: Partial<LayoutElement>) {
    setDraft((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  function removeEl(id: string) {
    setDraft((prev) => prev.filter((p) => p.id !== id));
  }

  function remapRoomNumber(roomNumber: string | undefined, fromFloor: number, toFloor: number): string | undefined {
    if (!roomNumber) return roomNumber;
    const n = parseInt(roomNumber, 10);
    if (!Number.isFinite(n)) return roomNumber;
    if (fromFloor >= 1 && toFloor >= 1) {
      if (n >= fromFloor * 100 && n < (fromFloor + 1) * 100) {
        const suffix = n - fromFloor * 100;
        return String(toFloor * 100 + suffix);
      }
      if (n >= 100 && n < 1000) {
        const suffix = n % 100;
        return String(toFloor * 100 + suffix);
      }
    }
    return roomNumber;
  }

  function copyLayoutFromFloor() {
    const src = allPlans.find((p) => p.floor === copyFromFloor);
    if (!src?.layout?.length) return;
    const copied = src.layout.map((el) => ({
      ...el,
      id: newId(),
      roomNumber: el.kind === 'room' ? remapRoomNumber(el.roomNumber, copyFromFloor, floor) : undefined,
    }));
    setDraft(copied);
    setSelectedId(null);
  }

  useEffect(() => {
    if (!drag) return;
    const current = drag;
    function onMove(e: MouseEvent) {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cellW = rect.width / GRID_COLS;
      const cellH = rect.height / GRID_ROWS;
      const dx = Math.round((e.clientX - current.startClientX) / cellW);
      const dy = Math.round((e.clientY - current.startClientY) / cellH);
      if (current.mode === 'move') {
        updateEl(current.id, {
          x: Math.max(1, Math.min(GRID_COLS, current.origin.x + dx)),
          y: Math.max(1, Math.min(GRID_ROWS, current.origin.y + dy)),
        });
      } else {
        const nextW = Math.max(1, current.origin.w + dx);
        const nextH = Math.max(1, current.origin.h + dy);
        updateEl(current.id, {
          w: Math.min(GRID_COLS, nextW),
          h: Math.min(GRID_ROWS, nextH),
        });
      }
    }
    function onUp() {
      setDrag(null);
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [drag]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={t('title')}
        description={t('subtitle')}
        actions={<AppChromeTools />}
      />
      <AppPageBody>
        <div className="space-y-6 p-4 md:p-6">
      <div className={APP_DARK_CARD + ' space-y-4 p-4 md:p-6'}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[min(100%,24rem)] flex-1 space-y-1.5">
            <span className="text-xs font-medium text-sidebar-muted">{tPlan('floor')}</span>
            <nav
              aria-label={t('chooseFloor')}
              className="flex w-full max-w-full overflow-x-auto rounded-xl border border-sidebar-border bg-sidebar p-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <div className="flex min-w-min flex-1 flex-wrap gap-1">
                {FLOOR_CHOICES.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFloor(f)}
                    className={`min-h-[40px] shrink-0 rounded-lg px-3.5 text-sm font-medium transition-colors sm:px-4 ${
                      floor === f ? 'bg-action text-white shadow-md' : 'bg-transparent text-sidebar-muted hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {floorLabel(f)}
                  </button>
                ))}
              </div>
            </nav>
          </div>
          <Button
            type="button"
            variant="secondary"
            className="border border-sidebar-border bg-transparent text-white hover:bg-white/10"
            onClick={() => setDraft(sourceLayout)}
          >
            {t('reload')}
          </Button>
          <label className="text-xs text-sidebar-muted">
            {t('copyFrom')}
            <select
              className={clsx(APP_DARK_INPUT, 'mt-1 min-h-[40px]')}
              value={copyFromFloor}
              onChange={(e) => setCopyFromFloor(parseInt(e.target.value, 10))}
            >
              {FLOOR_CHOICES.filter((f) => f !== floor).map((f) => (
                <option key={f} value={f}>
                  {floorLabel(f)}
                </option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            variant="secondary"
            className="border border-sidebar-border bg-transparent text-white hover:bg-white/10"
            onClick={copyLayoutFromFloor}
            disabled={!allPlans.some((p) => p.floor === copyFromFloor && p.layout.length > 0)}
          >
            {t('copyUse')}
          </Button>
          <Button type="button" variant="action" disabled={save.isPending} onClick={() => save.mutate(draft)}>
            {save.isPending ? tCommon('saving') : t('save')}
          </Button>
        </div>
        {saveMessage && <p className="text-sm text-emerald-400">{saveMessage}</p>}
        {saveError && <p className="whitespace-pre-wrap text-sm text-red-400">{saveError}</p>}

        <div className="space-y-3">
          <p className="text-xs text-sidebar-muted">{t('help')}</p>
          <div className="flex flex-wrap gap-2">
            {(['corridor', 'elevator', 'staff', 'glass'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                draggable
                onDragStart={(e) => {
                  const payload = JSON.stringify({ kind });
                  e.dataTransfer.setData('application/x-floor-element', payload);
                  e.dataTransfer.setData('text/plain', payload);
                }}
                className="rounded-btn border border-sidebar-border bg-sidebar px-3 py-2 text-sm font-medium text-white hover:bg-white/10"
              >
                {kindLabel(kind)}
              </button>
            ))}
          </div>
          <div>
            <p className="mb-2 text-xs font-medium text-sidebar-muted">{t('roomsDrag')}</p>
            <div className="flex max-h-36 flex-wrap gap-2 overflow-auto rounded-btn border border-sidebar-border bg-sidebar p-2">
              {roomOptions.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    const payload = JSON.stringify({ kind: 'room', roomNumber: r.roomNumber });
                    e.dataTransfer.setData('application/x-floor-element', payload);
                    e.dataTransfer.setData('text/plain', payload);
                  }}
                  className="rounded-btn border border-sidebar-border bg-white/10 px-2 py-1 text-sm font-semibold text-white"
                >
                  {r.roomNumber}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className={APP_DARK_CARD + ' p-4 md:p-6'}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight text-white">{t('preview', { floor: floorLabel(floor) })}</h2>
          <span className="inline-flex items-center rounded-full border border-sidebar-border bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">
            {tPlan('customAdminLayout')}
          </span>
        </div>
        <FloorPlanCanvasFrame>
          <div
            ref={containerRef}
            className="relative min-w-[1100px]"
            style={{ height: 540 }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const raw =
                e.dataTransfer.getData('application/x-floor-element') ||
                e.dataTransfer.getData('text/plain');
              if (!raw) return;
              try {
                const parsed = JSON.parse(raw) as { kind: LayoutElement['kind']; roomNumber?: string };
                const rect = e.currentTarget.getBoundingClientRect();
                const cellW = rect.width / GRID_COLS;
                const cellH = rect.height / GRID_ROWS;
                const gx = Math.round((e.clientX - rect.left) / cellW);
                const gy = Math.round((e.clientY - rect.top) / cellH);
                addElementFromDrop(parsed.kind, gx, gy, parsed.roomNumber);
              } catch {
                // ignore invalid drag payload
              }
            }}
          >
            {draft.map((el) => {
              const left = `${((el.x - 1) / GRID_COLS) * 100}%`;
              const top = `${((el.y - 1) / GRID_ROWS) * 100}%`;
              const width = `${(el.w / GRID_COLS) * 100}%`;
              const height = `${(el.h / GRID_ROWS) * 100}%`;
              const base =
                el.kind === 'room'
                  ? 'rounded-md border-2 border-ink/15 bg-white/70 text-center text-sm font-semibold text-ink shadow-sm'
                  : el.kind === 'corridor'
                    ? 'rounded-md border border-ink/10 bg-white/40 shadow-inner'
                    : el.kind === 'glass'
                      ? 'rounded-md border border-cyan-500/35 bg-cyan-50/50 text-center text-xs font-semibold text-cyan-900 shadow-sm'
                    : el.kind === 'elevator'
                      ? 'rounded-md border border-dashed border-ink/20 bg-white/50 text-center text-xs font-medium text-ink-muted shadow-sm'
                      : 'rounded-md border border-ink/12 bg-white/45 text-center text-xs font-semibold text-ink-muted shadow-sm';
              return (
                <div
                  key={el.id}
                  className={`absolute ${base} ${selectedId === el.id ? 'ring-2 ring-action' : ''} cursor-move`}
                  style={{ left, top, width, height }}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setSelectedId(el.id);
                    setDrag({
                      id: el.id,
                      mode: 'move',
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origin: el,
                    });
                  }}
                >
                  {el.kind === 'room'
                    ? el.roomNumber || kindLabel('room')
                    : el.kind === 'corridor'
                      ? ''
                      : kindLabel(el.kind)}
                  <button
                    type="button"
                    className="absolute bottom-0 right-0 h-3 w-3 cursor-se-resize rounded-tl border border-ink/20 bg-white/90 shadow-sm"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedId(el.id);
                      setDrag({
                        id: el.id,
                        mode: 'resize',
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origin: el,
                      });
                    }}
                    aria-label={t('resize')}
                  />
                </div>
              );
            })}
          </div>
        </FloorPlanCanvasFrame>
      </div>

      <div className={APP_DARK_CARD + ' p-4 md:p-6'}>
        <h2 className="mb-3 text-sm font-semibold text-white">{t('elements')}</h2>
        <div className="space-y-2">
          {draft.map((el) => (
            <div key={el.id} className="grid items-end gap-2 rounded-btn border border-sidebar-border p-2 md:grid-cols-4">
              <span className="text-xs text-sidebar-muted">{el.id.slice(0, 8)}</span>
              <select
                className={clsx(APP_DARK_INPUT, 'min-h-[36px] px-2')}
                value={el.kind}
                onChange={(e) => updateEl(el.id, { kind: e.target.value as LayoutElement['kind'] })}
              >
                {ELEMENT_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {kindLabel(kind)}
                  </option>
                ))}
              </select>
              <input
                className={clsx(APP_DARK_INPUT, 'min-h-[36px] px-2')}
                placeholder={t('roomNumber')}
                value={el.roomNumber ?? ''}
                onChange={(e) => updateEl(el.id, { roomNumber: e.target.value || undefined })}
                disabled={el.kind !== 'room'}
              />
              <Button type="button" variant="danger" onClick={() => removeEl(el.id)}>
                {tCommon('delete')}
              </Button>
            </div>
          ))}
          {draft.length === 0 && <p className="text-sm text-sidebar-muted">{t('empty')}</p>}
        </div>
      </div>
        </div>
      </AppPageBody>
    </div>
  );
}
