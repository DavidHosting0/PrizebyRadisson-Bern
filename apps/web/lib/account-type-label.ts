'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';

/** Name of an account type (`User.role`) in the reader's language. */
export function useAccountTypeLabel(): (role: string) => string {
  const t = useTranslations('admin.accountType');
  return useCallback((role) => (t.has(role) ? t(role) : role), [t]);
}
