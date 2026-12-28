'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { roomsListQueryOptions } from '@/lib/rooms-query';
import { useRequestTypeLabel } from '@/lib/service-requests';
import { useToast } from '@/components/toast/ToastProvider';
import { FormDialog } from '@/components/forms/FormDialog';
import { RoomPicker, type RoomOption } from '@/components/forms/RoomPicker';
import { DuoService } from '@/components/nav/duotone-icons';

type TypeOpt = { id: string; label: string; code: string };

const otherLast = (a: TypeOpt, b: TypeOpt) => Number(a.code === 'other') - Number(b.code === 'other');

export function NewRequestModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('reception.newRequest');
  const qc = useQueryClient();
  const toast = useToast();
  const typeLabel = useRequestTypeLabel();
  const { data: rooms = [], isLoading: roomsLoading } = useQuery({
    ...roomsListQueryOptions<RoomOption>(),
    enabled: open,
  });
  const { data: types = [] } = useQuery({
    queryKey: ['service-request-types'],
    queryFn: () => api<TypeOpt[]>('/service-requests/types'),
    enabled: open,
  });

  const [roomId, setRoomId] = useState('');
  const [typeId, setTypeId] = useState('');
  const [priority, setPriority] = useState<'NORMAL' | 'URGENT'>('NORMAL');
  const [description, setDescription] = useState('');
  /** Sent once with something missing: from then on the empty fields say so. */
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (open) setTried(false);
  }, [open]);

  type CreatePayload = {
    roomId: string;
    typeId: string;
    priority: 'NORMAL' | 'URGENT';
    description?: string;
  };

  const create = useMutation({
    mutationFn: (payload: CreatePayload) =>
      api('/service-requests', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['service-requests'] });
      qc.invalidateQueries({ queryKey: ['rooms'] });
      setDescription('');
      setRoomId('');
      setTypeId('');
      setPriority('NORMAL');
      toast.push(t('created'), 'success');
      onClose();
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : t('createFailed');
      toast.push(msg, 'warning');
    },
  });

  function onSubmit() {
    if (!roomId || !typeId) return setTried(true);
    create.mutate({
      roomId,
      typeId,
      priority,
      ...(description.trim() ? { description: description.trim() } : {}),
    });
  }

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      icon={<DuoService />}
      title={t('title')}
      subtitle={t('subtitle')}
      submitLabel={create.isPending ? t('creating') : t('create')}
      busy={create.isPending}
      onSubmit={onSubmit}
    >
      <RoomPicker
        rooms={rooms}
        loading={roomsLoading}
        value={roomId}
        onChange={setRoomId}
        error={tried && !roomId ? t('chooseRoomContinue') : undefined}
      />
      <fieldset className="fd-field" aria-invalid={tried && !typeId ? true : undefined}>
        <legend className="fd-label">{t('requestType')}</legend>
        <div className="fd-chips">
          {types.length === 0 && <p className="fd-error">{t('noRequestTypes')}</p>}
          {[...types].sort(otherLast).map((o) => (
            <label key={o.id} className="fd-choice">
              <input type="radio" name="request-type" value={o.id} checked={typeId === o.id} onChange={() => setTypeId(o.id)} />
              {typeLabel(o)}
            </label>
          ))}
        </div>
        {tried && !typeId && <p className="fd-error">{t('chooseType')}</p>}
      </fieldset>
      <fieldset className="fd-field">
        <legend className="fd-label">{t('priority')}</legend>
        <div className="fd-half">
          {(['NORMAL', 'URGENT'] as const).map((p) => (
            <label key={p} className={clsx('fd-choice', p === 'URGENT' && 'is-red')}>
              <input type="radio" name="request-priority" value={p} checked={priority === p} onChange={() => setPriority(p)} />
              {p === 'URGENT' ? t('urgent') : t('normal')}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="fd-field">
        <label className="fd-label" htmlFor="request-notes">
          {t('notes')} <span>({t('optional')})</span>
        </label>
        <textarea
          id="request-notes"
          className="fd-input"
          rows={2}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
    </FormDialog>
  );
}
