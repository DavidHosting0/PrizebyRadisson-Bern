'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { WS_EVENTS, type NotificationDto } from '@housekeeping/shared';
import { useToast } from '@/components/toast/ToastProvider';
import { api } from '@/lib/api';
import { useRefreshNotifications } from '@/lib/hooks/useNotifications';
import { isChatPath, isShownOnPage } from '@/lib/notification-page';
import { resolveNotificationText } from '@/lib/notification-text';
import { getSocket } from '@/lib/socket';

/**
 * Announces new notifications on the screen and keeps the bells up to date.
 * Use it once per page (NotificationsRuntime): every use shows its own message.
 */
export function useNotificationsRealtime() {
  const toast = useToast();
  const path = usePathname() ?? '';
  const refresh = useRefreshNotifications();
  const t = useTranslations('notifications');
  const inChat = isChatPath(path);

  /** Whoever has the chat in front of them has read its messages. */
  const readChat = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      await api('/notifications/read-chat', { method: 'POST' });
    } catch {
      // The next message or the next visit tries again.
    }
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!inChat) return;
    void readChat();
    const onVisible = () => void readChat();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [inChat, readChat]);

  useEffect(() => {
    const socket = getSocket(localStorage.getItem('accessToken'));
    if (!socket) return;

    const onNotification = (n: NotificationDto) => {
      if (inChat && n.type === 'TEAM_CHAT_MENTION' && document.visibilityState === 'visible') {
        void readChat();
        return;
      }
      refresh();
      if (isShownOnPage(n, path)) return;
      const { title } = resolveNotificationText(n, (key, params) => t(key as 'teamChatMention', params));
      if (title) toast.push(title, 'success');
    };

    socket.on(WS_EVENTS.NOTIFICATION_CREATED, onNotification);
    // The server removes the notification of a deleted chat message.
    socket.on('team_chat.deleted', refresh);
    return () => {
      socket.off(WS_EVENTS.NOTIFICATION_CREATED, onNotification);
      socket.off('team_chat.deleted', refresh);
    };
  }, [inChat, path, readChat, refresh, t, toast]);
}
