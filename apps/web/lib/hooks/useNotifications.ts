'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { NotificationDto, NotificationGroup, NotificationUnreadDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { closeAllOnDevice, closeOnDevice } from '@/lib/device-notifications';

export const NOTIFICATIONS_QUERY_KEY = ['notifications'] as const;
export const NOTIFICATIONS_UNREAD_KEY = ['notifications-unread-count'] as const;

const NONE: NotificationUnreadDto = { count: 0, tasks: 0, chat: 0 };

/** Loads list and number again, in every bell on the page. */
export function useRefreshNotifications() {
  const qc = useQueryClient();
  return useCallback(() => {
    void qc.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    void qc.invalidateQueries({ queryKey: NOTIFICATIONS_UNREAD_KEY });
  }, [qc]);
}

/** Undefined until it is loaded. */
export function useUnreadNotifications(): NotificationUnreadDto | undefined {
  const { data } = useQuery({
    queryKey: NOTIFICATIONS_UNREAD_KEY,
    queryFn: () => api<NotificationUnreadDto>('/notifications/unread-count'),
    refetchInterval: 60_000,
  });
  return data;
}

/** Marks one as read, here and in the messages outside the app. */
export function useMarkNotificationRead() {
  const refresh = useRefreshNotifications();
  return useCallback(
    async (id: string) => {
      void closeOnDevice(id);
      try {
        await api(`/notifications/${id}/read`, { method: 'PATCH' });
      } catch {
        // It stays marked as new under the bell.
      }
      refresh();
    },
    [refresh],
  );
}

/**
 * One of the two lists and the numbers for a bell. A page can hold several bells, so this only reads;
 * new notifications are announced in one place, `useNotificationsRealtime`.
 */
export function useNotifications(group: NotificationGroup) {
  const refresh = useRefreshNotifications();
  const unread = useUnreadNotifications() ?? NONE;
  const markRead = useMarkNotificationRead();

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: [...NOTIFICATIONS_QUERY_KEY, group],
    queryFn: () => api<NotificationDto[]>(`/notifications?limit=30&group=${group}`),
  });

  const markAllRead = useCallback(async () => {
    void closeAllOnDevice();
    await api('/notifications/read-all', { method: 'POST' });
    refresh();
  }, [refresh]);

  return { notifications, isLoading, unread, markRead, markAllRead };
}
