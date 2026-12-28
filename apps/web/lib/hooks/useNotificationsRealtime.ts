'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createElement, useCallback, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { WS_EVENTS, type NotificationDto, type NotificationType } from '@housekeeping/shared';
import { NotificationToast } from '@/components/notifications/NotificationToast';
import { useToast } from '@/components/toast/ToastProvider';
import { api } from '@/lib/api';
import { useChatView } from '@/lib/chat-view';
import { closeChatOnDevice } from '@/lib/device-notifications';
import { useMarkNotificationRead, useRefreshNotifications } from '@/lib/hooks/useNotifications';
import { useNotificationText } from '@/lib/hooks/useNotificationText';
import { isChatPath, isShownOnPage } from '@/lib/notification-page';
import { getSocket } from '@/lib/socket';

/** Lists that show the news as well, so they load again when it arrives. */
const LISTS: Partial<Record<NotificationType, string>> = {
  DAMAGE_REPORT_CREATED: 'damage-reports',
  LOST_FOUND_CREATED: 'lost-found',
};

/** Long enough to read two lines in a busy moment. */
const CARD_MS = 8_000;

/**
 * Announces new notifications on the screen and keeps the bells up to date.
 * Use it once per page (NotificationsRuntime): every use shows its own message.
 */
export function useNotificationsRealtime() {
  const toast = useToast();
  const path = usePathname() ?? '';
  const router = useRouter();
  const refresh = useRefreshNotifications();
  const markRead = useMarkNotificationRead();
  const textOf = useNotificationText();
  const qc = useQueryClient();
  const { side, personId } = useChatView();
  const inChat = isChatPath(path) && side === 'team';
  const inDirectChat = isChatPath(path) ? personId : null;

  /** Whoever has the team chat in front of them has read its messages. */
  const readChat = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    void closeChatOnDevice();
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
      if (n.type === 'DIRECT_MESSAGE' && n.metadata?.authorId === inDirectChat && document.visibilityState === 'visible') {
        void markRead(n.id);
        return;
      }
      refresh();
      const list = LISTS[n.type];
      if (list) void qc.invalidateQueries({ queryKey: [list] });
      if (isShownOnPage(n, path, { side, personId })) return;
      const { title, body } = textOf(n);
      if (!title) return;
      // Ordinary chat messages share one card, like on the phone, private ones have one per person;
      // everything else gets its own.
      const id =
        n.type === 'DIRECT_MESSAGE'
          ? `direct-${n.metadata?.authorId}`
          : n.metadata?.messageKey === 'teamChatMessage'
            ? 'chat'
            : n.id;
      const close = () => toast.dismiss(id);
      const open = () => {
        close();
        if (n.linkPath) router.push(n.linkPath);
        void markRead(n.id);
      };
      toast.pushCard(id, createElement(NotificationToast, { n, title, body, onOpen: open, onClose: close }), CARD_MS);
    };

    socket.on(WS_EVENTS.NOTIFICATION_CREATED, onNotification);
    socket.on(WS_EVENTS.NOTIFICATION_UPDATED, refresh);
    // The server removes the notification of a deleted chat message or an ended announcement,
    // and marks it as read when the person closes the announcement.
    socket.on('team_chat.deleted', refresh);
    socket.on('team_chat.announcement', refresh);
    return () => {
      socket.off(WS_EVENTS.NOTIFICATION_CREATED, onNotification);
      socket.off(WS_EVENTS.NOTIFICATION_UPDATED, refresh);
      socket.off('team_chat.deleted', refresh);
      socket.off('team_chat.announcement', refresh);
    };
  }, [inChat, inDirectChat, markRead, path, personId, qc, readChat, refresh, router, side, textOf, toast]);
}
