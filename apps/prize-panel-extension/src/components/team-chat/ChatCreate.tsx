import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import imageCompression from 'browser-image-compression';
import { rejectTeamChatImageFile } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { damageTypeOptions, type ChatUiStrings } from '@/lib/chat-ui';
import { Icon } from '@/components/ui/Icon';
import { btnPrimary, btnSecondary } from '@/components/ui/panel-ui';
import { DarkSelect } from '@/components/ui/DarkSelect';

/* "+" menu in the chat composer and the two create forms (service request, damage report). */

export type CreateKind = 'request' | 'damage';

const PHOTO_COMPRESS_MS = 20_000;
export const CHAT_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif';

function withTimeout<T>(promise: Promise<T>, ms: number, error: Error): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(error), ms);
    promise.then(
      (value) => {
        clearTimeout(id);
        resolve(value);
      },
      (err) => {
        clearTimeout(id);
        reject(err);
      },
    );
  });
}

/** Shrinks big photos before upload and picks a content type S3 accepts. */
export async function prepareUploadImage(
  file: File,
  failedMessage: string,
): Promise<{ blob: Blob; contentType: string }> {
  const skipCompress = file.size <= 500_000 && /image\/(jpeg|jpg|png|webp)/i.test(file.type);
  const blob = skipCompress
    ? file
    : await withTimeout(
        imageCompression(file, { maxSizeMB: 0.6, maxWidthOrHeight: 1600, useWebWorker: true }),
        PHOTO_COMPRESS_MS,
        new Error(failedMessage),
      );
  const rawType = blob.type || file.type || 'image/jpeg';
  const contentType = rawType.startsWith('image/') && !/heic|heif/i.test(rawType) ? rawType : 'image/jpeg';
  return { blob, contentType };
}

export function photoRejectMessage(file: File, ui: ChatUiStrings): string | null {
  const reason = rejectTeamChatImageFile(file);
  if (!reason) return null;
  if (reason === 'video') return ui.videoNotAllowed;
  if (reason === 'tooLarge') return ui.photoTooLarge;
  return ui.photoNotSupported;
}

function PlusIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function MenuItem({
  icon,
  tint,
  label,
  hint,
  onClick,
}: {
  icon: ReactNode;
  tint: string;
  label: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left hover:bg-white/[0.06]"
    >
      <span className={clsx('inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg', tint)}>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[13px] text-slate-100">{label}</span>
        <span className="block truncate text-[11px] text-sidebar-muted">{hint}</span>
      </span>
    </button>
  );
}

/** Replaces the old camera button: opens a small menu above the composer. */
export function CreateMenuButton({
  ui,
  canRequest,
  canDamage,
  canPhoto,
  onPick,
  onPhoto,
}: {
  ui: ChatUiStrings;
  canRequest: boolean;
  canDamage: boolean;
  canPhoto: boolean;
  onPick: (kind: CreateKind) => void;
  onPhoto: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!canRequest && !canDamage && !canPhoto) return null;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ui.createMenu}
        title={ui.createMenu}
        className={clsx(
          'inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors',
          open ? 'bg-[#22344A] text-white' : 'text-sidebar-muted hover:bg-white/[0.06] hover:text-white',
        )}
      >
        <span className={clsx('transition-transform', open && 'rotate-45')}>
          <PlusIcon />
        </span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-0 z-40 mb-1.5 w-[232px] overflow-hidden rounded-xl border border-sidebar-border bg-[#202A39] p-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
        >
          {canRequest && (
            <MenuItem
              tint="bg-[#22344A] text-[#9CC3E6]"
              label={ui.newRequest}
              hint={ui.newRequestHint}
              onClick={() => {
                setOpen(false);
                onPick('request');
              }}
              icon={<Icon name="concierge" size={15} />}
            />
          )}
          {canDamage && (
            <MenuItem
              tint="bg-[#3A2B35] text-[#F0B4B4]"
              label={ui.newDamage}
              hint={ui.newDamageHint}
              onClick={() => {
                setOpen(false);
                onPick('damage');
              }}
              icon={<Icon name="wrench" size={15} />}
            />
          )}
          {canPhoto && (
            <MenuItem
              tint="bg-white/[0.06] text-slate-200"
              label={ui.sendPhoto}
              hint={ui.sendPhotoHint}
              onClick={() => {
                setOpen(false);
                onPhoto();
              }}
              icon={<Icon name="photo" size={15} />}
            />
          )}
        </div>
      )}
    </div>
  );
}

type RoomOpt = { id: string; roomNumber: string };
type RequestType = { id: string; label: string; code: string };

function useRoomOptions() {
  const roomsQ = useQuery({
    queryKey: ['rooms', 'list'],
    queryFn: () => api<RoomOpt[]>('/rooms'),
    staleTime: 5 * 60_000,
  });
  const options = useMemo(
    () =>
      [...(roomsQ.data ?? [])]
        .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, 'de', { numeric: true }))
        .map((r) => ({ value: r.id, label: r.roomNumber })),
    [roomsQ.data],
  );
  return { options, error: roomsQ.error as Error | null };
}

const fieldLabel = 'mb-1 mt-2.5 block text-[12px] text-sidebar-muted';
const textareaClass =
  'w-full resize-none rounded-[10px] border border-white/[0.12] bg-white/[0.05] px-2.5 py-2 text-[12.5px] text-white placeholder:text-sidebar-muted/80 focus:border-sky-400/45 focus:outline-none focus:ring-1 focus:ring-sky-400/25';

function Chip({ active, tone = 'blue', onClick, children }: { active: boolean; tone?: 'blue' | 'red'; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={clsx(
        'rounded-full border px-2.5 py-1 text-[12px] transition-colors',
        active
          ? tone === 'red'
            ? 'border-[#7A4049] bg-[#3A2B35] text-[#F0B4B4]'
            : 'border-[#3B6FA0] bg-[#22344A] text-[#CFE0F1]'
          : 'border-white/[0.12] text-slate-300 hover:border-white/25 hover:text-white',
      )}
    >
      {children}
    </button>
  );
}

function SheetFrame({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end p-2">
      <button type="button" aria-label={title} className="absolute inset-0 bg-[#0A0F18]/60" onClick={onClose} tabIndex={-1} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="panel-scroll-hidden relative max-h-[88%] overflow-y-auto overscroll-contain rounded-2xl border border-sidebar-border bg-[#202A39] p-4 shadow-lift"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[14px] font-semibold text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={title}
            className="-mr-1 inline-flex h-7 w-7 items-center justify-center rounded-md text-sidebar-muted hover:bg-white/10 hover:text-white"
          >
            <Icon name="x" size={14} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function FormButtons({ ui, pending, onCancel }: { ui: ChatUiStrings; pending: boolean; onCancel: () => void }) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <button type="button" onClick={onCancel} disabled={pending} className={btnSecondary}>
        {ui.cancel}
      </button>
      <button type="submit" disabled={pending} className={btnPrimary}>
        {pending ? ui.creating : ui.create}
      </button>
    </div>
  );
}

export function CreateRequestSheet({ ui, onClose, onCreated }: { ui: ChatUiStrings; onClose: () => void; onCreated: () => void }) {
  const qc = useQueryClient();
  const rooms = useRoomOptions();
  const typesQ = useQuery({
    queryKey: ['service-requests', 'types'],
    queryFn: () => api<RequestType[]>('/service-requests/types'),
    staleTime: 10 * 60_000,
  });
  const typeOptions = useMemo(
    () => (typesQ.data ?? []).map((t) => ({ value: t.id, label: t.label })),
    [typesQ.data],
  );
  const [roomId, setRoomId] = useState('');
  const [typeId, setTypeId] = useState('');
  const [priority, setPriority] = useState<'NORMAL' | 'URGENT'>('NORMAL');
  const [description, setDescription] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      api('/service-requests', {
        method: 'POST',
        body: JSON.stringify({
          roomId,
          typeId,
          priority,
          description: description.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['service-requests'] });
      onCreated();
    },
    onError: (e: Error) => setErr(e.message),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!roomId) return setErr(ui.chooseRoom);
    if (!typeId) return setErr(ui.chooseType);
    setErr(null);
    create.mutate();
  }

  const loadErr = rooms.error?.message ?? (typesQ.error as Error | null)?.message ?? null;

  return (
    <SheetFrame title={ui.newRequest} onClose={onClose}>
      <form onSubmit={submit}>
        <label className={fieldLabel}>{ui.roomLabel}</label>
        <DarkSelect value={roomId} onChange={setRoomId} options={rooms.options} placeholder={ui.roomPlaceholder} maxListHeight={140} inline />
        <label className={fieldLabel}>{ui.typeLabel}</label>
        <DarkSelect value={typeId} onChange={setTypeId} options={typeOptions} placeholder={ui.typePlaceholder} maxListHeight={140} inline />
        <span className={fieldLabel}>{ui.priorityLabel}</span>
        <div className="flex gap-1.5">
          <Chip active={priority === 'NORMAL'} onClick={() => setPriority('NORMAL')}>
            {ui.priorityNormal}
          </Chip>
          <Chip active={priority === 'URGENT'} tone="red" onClick={() => setPriority('URGENT')}>
            {ui.priorityUrgent}
          </Chip>
        </div>
        <label className={fieldLabel} htmlFor="chat-new-request-desc">
          {ui.descriptionOptional}
        </label>
        <textarea
          id="chat-new-request-desc"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={textareaClass}
        />
        {(err || loadErr) && <p className="mt-2 text-[12px] text-red-300">{err ?? loadErr}</p>}
        <FormButtons ui={ui} pending={create.isPending} onCancel={onClose} />
      </form>
    </SheetFrame>
  );
}

export function CreateDamageSheet({
  ui,
  locale,
  onClose,
  onCreated,
}: {
  ui: ChatUiStrings;
  locale: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const qc = useQueryClient();
  const rooms = useRoomOptions();
  const types = useMemo(() => damageTypeOptions(locale), [locale]);
  const [roomId, setRoomId] = useState('');
  const [damageType, setDamageType] = useState('');
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const create = useMutation({
    mutationFn: async () => {
      let photoS3Key: string | undefined;
      if (photo) {
        const { blob, contentType } = await prepareUploadImage(photo, ui.photoUploadFailed);
        const presign = await api<{ uploadUrl: string; key: string }>('/damage-reports/presign', {
          method: 'POST',
          body: JSON.stringify({ contentType, roomId }),
        });
        const put = await fetch(presign.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': contentType },
          body: blob,
        });
        if (!put.ok) throw new Error(ui.photoUploadFailed);
        photoS3Key = presign.key;
      }
      return api('/damage-reports', {
        method: 'POST',
        body: JSON.stringify({ roomId, damageType, description: description.trim(), photoS3Key }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['damage-reports'] });
      onCreated();
    },
    onError: (e: Error) => setErr(e.message),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!roomId) return setErr(ui.chooseRoom);
    if (!damageType) return setErr(ui.chooseType);
    if (!description.trim()) return setErr(ui.descriptionRequired);
    setErr(null);
    create.mutate();
  }

  return (
    <SheetFrame title={ui.newDamage} onClose={onClose}>
      <form onSubmit={submit}>
        <label className={fieldLabel}>{ui.roomLabel}</label>
        <DarkSelect value={roomId} onChange={setRoomId} options={rooms.options} placeholder={ui.roomPlaceholder} maxListHeight={140} inline />
        <span className={fieldLabel}>{ui.damageTypeLabel}</span>
        <div className="flex flex-wrap gap-1.5">
          {types.map((t) => (
            <Chip key={t.value} active={damageType === t.value} onClick={() => setDamageType(t.value)}>
              {t.label}
            </Chip>
          ))}
        </div>
        <label className={fieldLabel} htmlFor="chat-new-damage-desc">
          {ui.descriptionLabel}
        </label>
        <textarea
          id="chat-new-damage-desc"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={textareaClass}
        />
        <span className={fieldLabel}>{ui.photoOptional}</span>
        <input
          ref={fileRef}
          type="file"
          accept={CHAT_PHOTO_ACCEPT}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            const reject = photoRejectMessage(file, ui);
            if (reject) return setErr(reject);
            setErr(null);
            setPhoto(file);
            setPreview(URL.createObjectURL(file));
          }}
        />
        <div className="flex items-center gap-2">
          {preview && (
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10">
              <img src={preview} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => {
                  setPhoto(null);
                  setPreview(null);
                }}
                aria-label={ui.removePhoto}
                className="absolute right-0 top-0 inline-flex h-5 w-5 items-center justify-center rounded-bl bg-black/70 text-[11px] text-white"
              >
                ✕
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[32px] flex-1 rounded-xl border border-dashed border-sidebar-border px-2.5 text-[12px] text-slate-300 hover:bg-white/5"
          >
            {preview ? ui.changePhoto : ui.addPhoto}
          </button>
        </div>
        {(err || rooms.error) && <p className="mt-2 text-[12px] text-red-300">{err ?? rooms.error?.message}</p>}
        <FormButtons ui={ui} pending={create.isPending} onCancel={onClose} />
      </form>
    </SheetFrame>
  );
}
