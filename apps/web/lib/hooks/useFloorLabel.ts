'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';

/**
 * Name of a floor in the reader's language. The numbers stand for the same
 * floors as in `formatFloorLabel` (packages/shared), which is English only.
 */
export function useFloorLabel(): (floor: number | null | undefined) => string {
  const t = useTranslations('floorPlan');
  return useCallback(
    (floor) => {
      if (floor == null) return '—';
      if (floor === -2) return t('lobby');
      if (floor === 8) return t('rooftopBar');
      return t('floorNumber', { floor });
    },
    [t],
  );
}
