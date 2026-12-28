import { NotificationType, UserRole } from '@prisma/client';

/** Role-specific deep link for in-app notification navigation. */
export function notificationLinkPath(
  role: UserRole,
  type: NotificationType,
): string {
  switch (type) {
    case NotificationType.SERVICE_REQUEST_CREATED:
    case NotificationType.SERVICE_REQUEST_URGENT_OPEN:
    case NotificationType.SERVICE_REQUEST_CANCELLED:
      if (role === UserRole.SUPERVISOR || role === UserRole.ADMIN) return '/s/requests';
      if (role === UserRole.RECEPTION) return '/r/requests';
      return '/h/requests';
    case NotificationType.TEAM_CHAT_MENTION:
      if (role === UserRole.RECEPTION || role === UserRole.ADMIN) return '/r/chat';
      if (role === UserRole.SUPERVISOR) return '/s/chat';
      if (role === UserRole.TECHNICIAN) return '/t/chat';
      if (role === UserRole.KITCHEN) return '/k/chat';
      return '/h/chat';
    default:
      return '/h/chat';
  }
}
