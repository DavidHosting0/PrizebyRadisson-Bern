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
    case NotificationType.SERVICE_REQUEST_RESOLVED:
      if (role === UserRole.SUPERVISOR || role === UserRole.ADMIN) return '/s/requests';
      if (role === UserRole.RECEPTION) return '/r/requests';
      return '/h/requests';
    case NotificationType.TEAM_CHAT_MENTION:
    case NotificationType.TEAM_CHAT_ANNOUNCEMENT:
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
