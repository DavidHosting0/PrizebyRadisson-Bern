'use client';

import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useChatAnnouncements } from '@/lib/team-chat-announcements';
import { AnnouncementDialog } from './AnnouncementDialog';

/**
 * Shows each active announcement once per user as a popup when PrizeBern is opened
 * (or when one arrives while it is open). Closing it marks it as seen on the server.
 */
export function AnnouncementGate() {
  const { user } = useAuth();
  const pathname = usePathname() ?? '';
  const canRead = !!user?.permissions?.includes('TEAM_CHAT_READ');
  const offPage = !pathname || pathname.startsWith('/login') || pathname.startsWith('/extension');
  const { active } = useChatAnnouncements(canRead);
  // Closed in this tab, while the dismiss request is still on its way.
  const [closedIds, setClosedIds] = useState<string[]>([]);

  if (!user || !canRead || offPage) return null;
  // Oldest unseen first, so several announcements appear in the order they were posted.
  const next = [...active].reverse().find((a) => !a.seen && !closedIds.includes(a.id));
  if (!next) return null;

  return (
    <AnnouncementDialog
      key={next.id}
      announcement={next}
      mode="popup"
      isAdmin={user.role === 'ADMIN'}
      onClose={() => setClosedIds((ids) => [...ids, next.id])}
    />
  );
}
