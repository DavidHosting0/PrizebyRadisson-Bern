'use client';

import { useEffect } from 'react';
import { showUnreadOnIcon } from '@/lib/device-notifications';
import { useDirectChatRealtime } from '@/lib/direct-chats';
import { useUnreadNotifications } from '@/lib/hooks/useNotifications';
import { useNotificationsRealtime } from '@/lib/hooks/useNotificationsRealtime';
import { usePushNotifications } from '@/lib/hooks/usePushNotifications';
import { usePrefetchTeamChat } from '@/lib/hooks/usePrefetchTeamChat';

/** Mount once per layout: new notifications on the screen + keep Web Push subscription alive. */
export function NotificationsRuntime() {
  useNotificationsRealtime();
  useDirectChatRealtime();
  // Re-registers the device with the API when permission is already granted.
  usePushNotifications();
  usePrefetchTeamChat();

  const count = useUnreadNotifications()?.count;
  useEffect(() => {
    if (count !== undefined) showUnreadOnIcon(count);
  }, [count]);
  // After a logout there is nobody to count for.
  useEffect(() => () => showUnreadOnIcon(0), []);
  return null;
}
