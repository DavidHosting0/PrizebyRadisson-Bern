'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import type { NotificationDto } from '@housekeeping/shared';
import { resolveNotificationText } from '@/lib/notification-text';

/** Title and text of a notification in the language of the page. */
export function useNotificationText() {
  const t = useTranslations();
  return useCallback(
    (n: NotificationDto) =>
      resolveNotificationText(n, (key, params) =>
        t((key.includes('.') ? key : `notifications.${key}`) as 'notifications.teamChatMention', params),
      ),
    [t],
  );
}
