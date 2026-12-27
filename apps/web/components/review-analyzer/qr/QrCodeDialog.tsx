'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  designsFor,
  REVIEW_DESIGN_TITLES,
  REVIEW_QR_MATERIALS,
  REVIEW_QR_PLACEMENTS,
  type ReviewDesign,
  type ReviewQrCodeRow,
  type ReviewQrMaterial,
  type ReviewQrPlacement,
} from '@housekeeping/shared';
import { Button } from '@/components/ui/Button';
import { reviewQrApi } from '@/lib/review-qr-api';
import { Field, FIELD_INPUT, QrDialog } from './QrDialog';

/** New code, or name and number of pieces of an existing one. Place and kind stay: they are printed. */
export function QrCodeDialog({ code, onClose }: { code: ReviewQrCodeRow | null; onClose: () => void }) {
  const t = useTranslations('reviews.qr');
  const queryClient = useQueryClient();
  const [name, setName] = useState(code?.name ?? '');
  const [placement, setPlacement] = useState<ReviewQrPlacement>(code?.placement ?? 'ROOM');
  const [material, setMaterial] = useState<ReviewQrMaterial>(code?.material ?? 'TENT');
  const designs = designsFor(material, placement);
  const [picked, setPicked] = useState<ReviewDesign>('CLASSIC');
  // Another kind or place may not offer the design picked before.
  const design = designs.includes(picked) ? picked : 'CLASSIC';
  const [quantity, setQuantity] = useState(code?.quantity ? String(code.quantity) : '');
  const pieces = quantity.trim() ? Number(quantity) : null;
  const valid = name.trim().length >= 2 && (pieces == null || (Number.isInteger(pieces) && pieces >= 1));

  const save = useMutation({
    mutationFn: () =>
      code
        ? reviewQrApi.update(code.id, { name: name.trim(), quantity: pieces })
        : reviewQrApi.create({ name: name.trim(), placement, material, design, ...(pieces ? { quantity: pieces } : {}) }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['review-qr'] });
      onClose();
    },
  });

  return (
    <QrDialog title={code ? t('editTitle') : t('newTitle')} onClose={onClose}>
      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !save.isPending) save.mutate();
        }}
      >
        <Field label={t('name')} hint={t('nameHint')}>
          <input className={FIELD_INPUT} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </Field>
        {code ? null : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('material')}>
              <select
                className={FIELD_INPUT}
                value={material}
                onChange={(e) => setMaterial(e.target.value as ReviewQrMaterial)}
              >
                {REVIEW_QR_MATERIALS.map((m) => (
                  <option key={m} value={m}>
                    {t(`materials.${m}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('placement')}>
              <select
                className={FIELD_INPUT}
                value={placement}
                onChange={(e) => setPlacement(e.target.value as ReviewQrPlacement)}
              >
                {REVIEW_QR_PLACEMENTS.map((p) => (
                  <option key={p} value={p}>
                    {t(`placements.${p}`)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
        {!code && designs.length > 1 ? (
          <Field label={t('design')}>
            <select
              className={FIELD_INPUT}
              value={design}
              onChange={(e) => setPicked(e.target.value as ReviewDesign)}
            >
              {designs.map((d) => (
                <option key={d} value={d}>
                  {d === 'CLASSIC' ? t('designClassic') : REVIEW_DESIGN_TITLES[d]}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <Field label={t('quantity')} hint={t('quantityHint')}>
          <input
            className={FIELD_INPUT}
            type="number"
            inputMode="numeric"
            min={1}
            max={100000}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </Field>
        {save.error ? <p className="text-sm text-rose-300">{t('saveError')}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghostOnDark" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant="secondary" disabled={!valid || save.isPending}>
            {code ? t('save') : t('create')}
          </Button>
        </div>
      </form>
    </QrDialog>
  );
}
