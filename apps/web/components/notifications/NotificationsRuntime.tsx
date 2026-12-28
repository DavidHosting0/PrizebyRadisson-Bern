'use client';

import { useNotificationsRealtime } from '@/lib/hooks/useNotificationsRealtime';
import { usePushNotifications } from '@/lib/hooks/usePushNotifications';
import { usePrefetchTeamChat } from '@/lib/hooks/usePrefetchTeamChat';

/** Mount once per layout: new notifications on the screen + keep Web Push subscription alive. */
export function NotificationsRuntime() {
  useNotificationsRealtime();
  // Re-registers the device with the API when permission is already granted.
  usePushNotifications();
  usePrefetchTeamChat();
  return null;
}
