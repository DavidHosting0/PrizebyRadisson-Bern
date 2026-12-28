'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import type { NavBadge } from '@/components/nav/CategorySidebar';
import { useDirectUnread } from '@/lib/direct-chats';

/** Unread private messages, shown at the chat in every menu. */
export function useDirectChatBadge(): NavBadge | null {
  const t = useTranslations('directChat');
  const count = useDirectUnread();
  return useMemo(() => (count ? { count, tone: 'attention', title: t('unread', { count }) } : null), [count, t]);
}
