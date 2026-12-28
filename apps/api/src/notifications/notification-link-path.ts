import { NotificationType, UserRole } from '@prisma/client';

/** The page of a notification, by role. With `entryId` the page shows that entry (`useShownEntry` on the website). */
export function notificationLinkPath(role: UserRole, type: NotificationType, entryId?: string): string {
  const page = pageOf(role, type);
  // `entryId` is the person who wrote; the chat page opens the private chat with them.
  if (type === NotificationType.DIRECT_MESSAGE) return entryId ? `${page}?with=${encodeURIComponent(entryId)}` : page;
  return entryId ? `${page}?show=${encodeURIComponent(entryId)}` : page;
}

function pageOf(role: UserRole, type: NotificationType): string {
  switch (type) {
    case NotificationType.SERVICE_REQUEST_CREATED:
    case NotificationType.SERVICE_REQUEST_URGENT_OPEN:
    case NotificationType.SERVICE_REQUEST_CANCELLED:
    case NotificationType.SERVICE_REQUEST_RESOLVED:
      if (role === UserRole.SUPERVISOR || role === UserRole.ADMIN) return '/s/requests';
      if (role === UserRole.RECEPTION) return '/r/requests';
      return '/h/requests';
    case NotificationType.TEAM_CHAT_MENTION:
    case NotificationType.TEAM_CHAT_ANNOUNCEMENT:
    case NotificationType.DIRECT_MESSAGE:
      if (role === UserRole.RECEPTION || role === UserRole.ADMIN) return '/r/chat';
      if (role === UserRole.SUPERVISOR) return '/s/chat';
      if (role === UserRole.TECHNICIAN) return '/t/chat';
      if (role === UserRole.KITCHEN) return '/k/chat';
      return '/h/chat';
    case NotificationType.DAMAGE_REPORT_CREATED:
      return '/t/maintenance';
    case NotificationType.LOST_FOUND_CREATED:
      return '/r/lost';
    case NotificationType.EMMA_DOWN:
    case NotificationType.EMMA_RESTORED:
      return '/a/emma';
  }
}
