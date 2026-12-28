'use client';

import { useCallback, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import type { NotificationDto } from '@housekeeping/shared';
import { resolveNotificationText } from '@/lib/notification-text';

type Key = 'notifications.teamChatMention';
const fullKey = (key: string) => (key.includes('.') ? key : `notifications.${key}`) as Key;

/** Title and text of a notification in the language of the page. */
export function useNotificationText() {
  const t = useTranslations();
  const byKey = useMemo(
    () =>
      Object.assign((key: string, params?: Record<string, string>) => t(fullKey(key), params), {
        has: (key: string) => t.has(fullKey(key)),
      }),
    [t],
  );
  return useCallback((n: NotificationDto) => resolveNotificationText(n, byKey), [byKey]);
}
