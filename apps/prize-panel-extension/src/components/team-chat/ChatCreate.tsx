import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import imageCompression from 'browser-image-compression';
import { rejectTeamChatImageFile } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { damageTypeOptions, type ChatUiStrings } from '@/lib/chat-ui';
import { Icon, type IconName } from '@/components/ui/Icon';
import { btnPrimary, btnSecondary } from '@/components/ui/panel-ui';
import { DarkSelect } from '@/components/ui/DarkSelect';

/* "+" menu in the chat composer and the two create forms (service request, damage report). */

/** The same icons per kind of damage as in the form of the website. */
const TYPE_ICONS: Record<string, IconName> = { FURNITURE: 'armchair', CURTAINS: 'curtains', FIXTURES: 'hanger', WALL_OR_CEILING: 'wall', FLOOR: 'rug', WINDOW_OR_DOOR: 'door', BATHROOM: 'bath', ELECTRICAL_OR_APPLIANCE: 'plug', OTHER: 'dots' };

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
      className="flex w-full items-center gap-2.5 rounded-[11px] px-1.5 py-1.5 text-left hover:bg-p-hover"
    >
      <span className={clsx('inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]', tint)}>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[12.5px] font-medium leading-[17px] text-p-text">{label}</span>
        <span className="block truncate text-[11px] text-p-muted">{hint}</span>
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
          'inline-flex h-9 w-9 items-center justify-center rounded-[11px] transition-colors',
          open ? 'bg-p-action text-white' : 'bg-p-tile text-[color:var(--p-icon)] hover:bg-p-hover',
        )}
      >
        <span className={clsx('transition-transform', open && 'rotate-45')}>
          <Icon name="plus" size={14} />
        </span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute -left-1 bottom-full z-40 mb-2.5 w-[244px] overflow-hidden rounded-[16px] border border-p-line bg-p-surface p-1.5 shadow-lift"
        >
          {canRequest && (
            <MenuItem
              tint="bg-p-tile text-[color:var(--p-icon)]"
              label={ui.newRequest}
              hint={ui.newRequestHint}
              onClick={() => {
                setOpen(false);
                onPick('request');
              }}
              icon={<Icon name="concierge" size={19} />}
            />
          )}
          {canDamage && (
            <MenuItem
              tint="bg-p-tile text-[color:var(--p-icon)]"
              label={ui.newDamage}
              hint={ui.newDamageHint}
              onClick={() => {
                setOpen(false);
                onPick('damage');
              }}
              icon={<Icon name="wrench" size={19} />}
            />
          )}
          {canPhoto && (
            <MenuItem
              tint="bg-p-tile text-[color:var(--p-icon)]"
              label={ui.sendPhoto}
              hint={ui.sendPhotoHint}
              onClick={() => {
                setOpen(false);
                onPhoto();
              }}
              icon={<Icon name="photo" size={19} />}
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

const fieldLabel = 'mb-1.5 mt-3 block text-[12px] font-semibold text-p-text';
const textareaClass =
  'w-full resize-none rounded-[10px] border border-p-edge bg-p-field px-2.5 py-2 text-[12.5px] text-p-text placeholder:text-p-muted focus:border-p-focus focus:outline-none';

function Chip({ active, tone = 'blue', onClick, children }: { active: boolean; tone?: 'blue' | 'red'; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={clsx(
        'rounded-[9px] border px-2.5 py-[5px] text-[12px] font-medium transition-colors',
        active
          ? tone === 'red'
            ? 'border-transparent bg-p-urgent text-white'
            : 'border-[color:var(--p-on-line)] bg-[color:var(--p-on)] text-white'
          : 'border-p-edge bg-p-field text-p-text hover:bg-p-hover',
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
      <button type="button" aria-label={title} className="absolute inset-0 bg-p-scrim" onClick={onClose} tabIndex={-1} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="panel-scroll-hidden relative max-h-[88%] overflow-y-auto overscroll-contain rounded-[18px] border border-p-line bg-p-surface p-4 shadow-lift"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold tracking-[-0.012em] text-p-text">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={title}
            className="-mr-1 inline-flex h-7 w-7 items-center justify-center rounded-md text-p-muted hover:bg-p-hover hover:text-p-text"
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
        {(err || loadErr) && <p className="mt-2 text-[12px] text-p-red">{err ?? loadErr}</p>}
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
        <div className="grid grid-cols-3 gap-1.5">
          {types.map((t) => {
            const active = damageType === t.value;
            return (
              <button
                key={t.value}
                type="button"
                aria-pressed={active}
                onClick={() => setDamageType(t.value)}
                className={clsx(
                  'flex h-[60px] min-w-0 flex-col items-center justify-center gap-1 rounded-[11px] border px-0.5 text-[10.5px] font-medium leading-[12px] transition-colors',
                  active ? 'border-[color:var(--p-on-line)] bg-[color:var(--p-on)] text-white' : 'border-p-edge bg-p-field text-p-text hover:bg-p-hover',
                )}
              >
                <Icon name={TYPE_ICONS[t.value] ?? 'dots'} size={20} className={active ? '' : 'text-[color:var(--p-icon)]'} />
                <span className="line-clamp-2 max-w-full text-center [overflow-wrap:anywhere]">{t.label}</span>
              </button>
            );
          })}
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
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-p-line">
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
                <Icon name="x" size={10} />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex min-h-[38px] flex-1 items-center justify-center gap-2 rounded-[11px] border border-dashed border-p-ring px-2.5 text-[12.5px] font-medium text-p-text hover:bg-p-hover"
          >
            <Icon name="photo" size={19} className="text-[color:var(--p-icon)]" />
            {preview ? ui.changePhoto : ui.addPhoto}
          </button>
        </div>
        {(err || rooms.error) && <p className="mt-2 text-[12px] text-p-red">{err ?? rooms.error?.message}</p>}
        <FormButtons ui={ui} pending={create.isPending} onCancel={onClose} />
      </form>
    </SheetFrame>
  );
}
