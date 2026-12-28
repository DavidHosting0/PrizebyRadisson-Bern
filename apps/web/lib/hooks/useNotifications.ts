'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { NotificationDto } from '@housekeeping/shared';
import { api } from '@/lib/api';

export const NOTIFICATIONS_QUERY_KEY = ['notifications'] as const;
export const NOTIFICATIONS_UNREAD_KEY = ['notifications-unread-count'] as const;

/** Loads list and number again, in every bell on the page. */
export function useRefreshNotifications() {
  const qc = useQueryClient();
  return useCallback(() => {
    void qc.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    void qc.invalidateQueries({ queryKey: NOTIFICATIONS_UNREAD_KEY });
  }, [qc]);
}

/**
 * List and number for a bell. A page can hold several bells, so this only reads;
 * new notifications are announced in one place, `useNotificationsRealtime`.
 */
export function useNotifications() {
  const refresh = useRefreshNotifications();

  const { data: unreadCount = 0 } = useQuery({
    queryKey: NOTIFICATIONS_UNREAD_KEY,
    queryFn: () => api<{ count: number }>('/notifications/unread-count').then((r) => r.count),
    refetchInterval: 60_000,
  });

  const { data: notifications = [] } = useQuery({
    queryKey: NOTIFICATIONS_QUERY_KEY,
    queryFn: () => api<NotificationDto[]>('/notifications?limit=30'),
  });

  const markRead = useCallback(
    async (id: string) => {
      await api(`/notifications/${id}/read`, { method: 'PATCH' });
      refresh();
    },
    [refresh],
  );

  const markAllRead = useCallback(async () => {
    await api('/notifications/read-all', { method: 'POST' });
    refresh();
  }, [refresh]);

  return { notifications, unreadCount, markRead, markAllRead };
}
