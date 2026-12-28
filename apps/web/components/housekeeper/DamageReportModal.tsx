'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ComponentType, type DragEvent } from 'react';
import imageCompression from 'browser-image-compression';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { roomsListQueryOptions } from '@/lib/rooms-query';
import { useDamageTypeOptions, type DamageTypeValue } from '@/lib/damageReportTypes';
import { useToast } from '@/components/toast/ToastProvider';
import { FormDialog } from '@/components/forms/FormDialog';
import { RoomPicker, type RoomOption } from '@/components/forms/RoomPicker';
import {
  DuoArmchair,
  DuoBathtub,
  DuoCamera,
  DuoCurtains,
  DuoDoor,
  DuoDots,
  DuoHanger,
  DuoImage,
  DuoPlug,
  DuoRug,
  DuoWall,
  DuoWrench,
} from '@/components/nav/duotone-icons';

type Props = {
  open: boolean;
  onClose: () => void;
  /** Fixed room (housekeeper / inspect flows). Omit when `pickRoom`. */
  roomId?: string;
  roomNumber?: string;
  /** Show the room field (chat / reception). */
  pickRoom?: boolean;
};

const TYPE_ICONS: Record<DamageTypeValue, ComponentType<{ className?: string }>> = {
  FURNITURE: DuoArmchair,
  CURTAINS: DuoCurtains,
  FIXTURES: DuoHanger,
  WALL_OR_CEILING: DuoWall,
  FLOOR: DuoRug,
  WINDOW_OR_DOOR: DuoDoor,
  BATHROOM: DuoBathtub,
  ELECTRICAL_OR_APPLIANCE: DuoPlug,
  OTHER: DuoDots,
};

export function DamageReportModal({ open, onClose, roomId: fixedRoomId, roomNumber, pickRoom }: Props) {
  const t = useTranslations('housekeeper');
  const tReq = useTranslations('reception.newRequest');
  const tToast = useTranslations('toast');
  const qc = useQueryClient();
  const toast = useToast();
  const damageTypeOptions = useDamageTypeOptions();
  const [damageType, setDamageType] = useState<DamageTypeValue | ''>('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [pickedRoomId, setPickedRoomId] = useState('');
  /** Sent once with something missing: from then on the empty fields say so. */
  const [tried, setTried] = useState(false);

  const { data: rooms = [], isLoading: roomsLoading } = useQuery({
    ...roomsListQueryOptions<RoomOption>(),
    enabled: open && !!pickRoom,
  });

  useEffect(() => {
    if (open) setTried(false);
  }, [open]);

  const roomId = pickRoom ? pickedRoomId : (fixedRoomId ?? '');
  const complete = !!roomId && !!damageType && !!description.trim();

  const submit = useMutation({
    mutationFn: async () => {
      if (!roomId) throw new Error(tReq('chooseRoomContinue'));
      const desc = description.trim();

      // Photo is optional: only upload when one was chosen.
      let photoS3Key: string | undefined;
      if (file) {
        const compressed = await imageCompression(file, { maxSizeMB: 0.6, maxWidthOrHeight: 1600 });
        const presign = await api<{ uploadUrl: string; key: string }>('/damage-reports/presign', {
          method: 'POST',
          body: JSON.stringify({
            contentType: compressed.type || 'image/jpeg',
            roomId,
          }),
        });
        await fetch(presign.uploadUrl, {
          method: 'PUT',
          body: compressed,
          headers: { 'Content-Type': compressed.type || 'image/jpeg' },
        });
        photoS3Key = presign.key;
      }

      await api('/damage-reports', {
        method: 'POST',
        body: JSON.stringify({
          roomId,
          damageType,
          description: desc,
          ...(photoS3Key ? { photoS3Key } : {}),
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['damage-reports'] });
      setDamageType('');
      setDescription('');
      setFile(null);
      if (pickRoom) setPickedRoomId('');
      toast.push(t('reportCreated'), 'success');
      onClose();
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : tToast('error');
      toast.push(msg, 'warning');
    },
  });

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      icon={<DuoWrench />}
      title={pickRoom ? t('maintenanceTitle') : t('damageTitle')}
      subtitle={!pickRoom && roomNumber ? t('room', { number: roomNumber }) : t('maintenanceSubtitle')}
      submitLabel={submit.isPending ? t('submitting') : t('submitReport')}
      busy={submit.isPending}
      onSubmit={() => (complete ? submit.mutate() : setTried(true))}
    >
      {pickRoom && (
        <RoomPicker
          rooms={rooms}
          loading={roomsLoading}
          value={pickedRoomId}
          onChange={setPickedRoomId}
          error={tried && !roomId ? tReq('chooseRoomContinue') : undefined}
        />
      )}
      <fieldset className="fd-field" aria-invalid={tried && !damageType ? true : undefined}>
        <legend className="fd-label">{t('damageType')}</legend>
        <div className="fd-tiles">
          {damageTypeOptions.map((o) => {
            const Icon = TYPE_ICONS[o.value];
            return (
              <label key={o.value} className="fd-choice">
                <input type="radio" name="damage-type" value={o.value} checked={damageType === o.value} onChange={() => setDamageType(o.value)} />
                <Icon />
                {o.label}
              </label>
            );
          })}
        </div>
        {tried && !damageType && <p className="fd-error">{t('chooseDamageType')}</p>}
      </fieldset>
      <div className="fd-field">
        <label className="fd-label" htmlFor="damage-description">
          {t('damageDescription')}
        </label>
        <textarea
          id="damage-description"
          className="fd-input"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t('descriptionPlaceholder')}
          rows={3}
          aria-invalid={tried && !description.trim() ? true : undefined}
        />
        {tried && !description.trim() && <p className="fd-error">{t('describeDamage')}</p>}
      </div>
      <div className="fd-field">
        <p className="fd-label">
          {t('photoLabel')} <span>({t('optional')})</span>
        </p>
        <PhotoField file={file} onChange={setFile} />
      </div>
      {submit.isError && <p className="fd-error">{submit.error instanceof Error ? submit.error.message : tToast('error')}</p>}
    </FormDialog>
  );
}

/** Camera or gallery on the phone, choosing or dropping on the PC; afterwards the photo itself. */
function PhotoField({ file, onChange }: { file: File | null; onChange: (file: File | null) => void }) {
  const t = useTranslations('housekeeper');
  const tCommon = useTranslations('common');
  const cameraRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [over, setOver] = useState(false);

  useEffect(() => {
    if (!file) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
      setUrl('');
    };
  }, [file]);

  function take(next: File | null | undefined) {
    if (next?.type.startsWith('image/')) onChange(next);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer.files[0]);
  }

  const input = (ref: typeof filesRef, camera: boolean) => (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      capture={camera ? 'environment' : undefined}
      className="hidden"
      onChange={(e) => {
        take(e.target.files?.[0]);
        e.target.value = '';
      }}
    />
  );

  return (
    <div
      className={clsx('fd-photo', over && 'is-over')}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      {input(cameraRef, true)}
      {input(filesRef, false)}
      {file ? (
        <div className="fd-shot">
          {url && <img src={url} alt={t('damagePhotoAlt')} />}
          <div>
            <button type="button" onClick={() => filesRef.current?.click()}>
              {t('changePhoto')}
            </button>
            <button type="button" className="is-remove" onClick={() => onChange(null)}>
              {tCommon('delete')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <button type="button" className="fd-add is-camera" onClick={() => cameraRef.current?.click()}>
            <DuoCamera />
            {t('takePhoto')}
          </button>
          <button type="button" className="fd-add" onClick={() => filesRef.current?.click()}>
            <DuoImage />
            <span className="fd-on-phone">{t('choosePhoto')}</span>
            <span className="fd-on-pc">{t('dropPhoto')}</span>
          </button>
        </>
      )}
    </div>
  );
}
