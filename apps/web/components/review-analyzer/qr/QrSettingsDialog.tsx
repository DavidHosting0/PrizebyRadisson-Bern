'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import type { ReviewQrSettings } from '@housekeeping/shared';
import { Button } from '@/components/ui/Button';
import { reviewQrApi } from '@/lib/review-qr-api';
import { Field, FIELD_INPUT, QrDialog } from './QrDialog';

const FIELDS: Array<{ key: keyof ReviewQrSettings; hint?: true }> = [
  { key: 'bookingReviewUrl', hint: true },
  { key: 'googleReviewUrl', hint: true },
  { key: 'contactEmail', hint: true },
  { key: 'voucherOfferDe', hint: true },
  { key: 'voucherOfferEn' },
  { key: 'publicBaseUrl', hint: true },
];

/** Links and texts behind the codes (admins only). */
export function QrSettingsDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('reviews.qr');
  const queryClient = useQueryClient();
  const { data, error } = useQuery({ queryKey: ['review-qr', 'settings'], queryFn: reviewQrApi.settings });
  const [changes, setChanges] = useState<Partial<ReviewQrSettings>>({});
  const save = useMutation({
    mutationFn: () => reviewQrApi.updateSettings(changes),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['review-qr'] });
      onClose();
    },
  });

  return (
    <QrDialog title={t('settingsTitle')} onClose={onClose}>
      {!data ? (
        <p className="mt-4 text-sm text-sidebar-muted">{error ? t('loadError') : t('loading')}</p>
      ) : (
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          {FIELDS.map(({ key, hint }) => (
            <Field key={key} label={t(`settings.${key}`)} hint={hint ? t(`settings.${key}Hint`) : undefined}>
              <input
                className={FIELD_INPUT}
                type={key.endsWith('Url') ? 'url' : key === 'contactEmail' ? 'email' : 'text'}
                value={changes[key] ?? data[key]}
                onChange={(e) => setChanges({ ...changes, [key]: e.target.value })}
              />
            </Field>
          ))}
          {save.error ? <p className="text-sm text-rose-300">{t('saveError')}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghostOnDark" onClick={onClose}>
              {t('cancel')}
            </Button>
            <Button type="submit" variant="secondary" disabled={save.isPending || !Object.keys(changes).length}>
              {t('save')}
            </Button>
          </div>
        </form>
      )}
    </QrDialog>
  );
}
