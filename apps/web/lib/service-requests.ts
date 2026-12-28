'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';

/** A service request as the lists and the chat show it. */
export type ServiceRequestRow = {
  id: string;
  createdAt: string;
  status: string;
  priority: string;
  /** The note of whoever created it, as it was written. */
  description: string | null;
  /** The note in the other languages, by language code. */
  descriptionTranslations: Record<string, string> | null;
  room: { roomNumber: string };
  type: { code: string; label: string };
  claimedBy: { id: string; name: string; titlePrefix: string } | null;
};

/** The note in the language of the page; as it was written while there is no translation. */
export function requestNote(
  req: Pick<ServiceRequestRow, 'description' | 'descriptionTranslations'>,
  locale: string,
): string {
  return (req.descriptionTranslations?.[locale] ?? req.description ?? '').trim();
}

/** The kind of request in the language of the page; an unknown one keeps its name from the database. */
export function useRequestTypeLabel() {
  const t = useTranslations('requestTypes');
  return useCallback(
    ({ code, label }: ServiceRequestRow['type']) => (t.has(code as 'other') ? t(code as 'other') : label),
    [t],
  );
}
