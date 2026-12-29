export enum UserRole {
  HOUSEKEEPER = 'HOUSEKEEPER',
  SUPERVISOR = 'SUPERVISOR',
  RECEPTION = 'RECEPTION',
  ADMIN = 'ADMIN',
  TECHNICIAN = 'TECHNICIAN',
  KITCHEN = 'KITCHEN',
}

export enum DerivedRoomStatus {
  OUT_OF_ORDER = 'OUT_OF_ORDER',
  DIRTY = 'DIRTY',
  IN_PROGRESS = 'IN_PROGRESS',
  CLEAN = 'CLEAN',
  INSPECTED = 'INSPECTED',
}

export * from './date-time-format';
export * from './folio-charges';
export * from './outstanding-balance';
export * from './night-audit-grace';
export * from './emma-folio-move';
export * from './guest-stay-type';
export * from './room-layout';
export * from './reservations';
export * from './reservation-analytics';
export * from './arrival-check';
export * from './ota-placeholder-email';
export * from './bernticket-arrival';
export * from './bernticket';
export * from './occupancy';
export * from './monitor-map';
export * from './event-radar';
export * from './guides';
export * from './hrs-billing-address';
export * from './departures';
export * from './daily-cleaning';
export * from './locale';
export * from './room-management';
export * from './front-office-backup';
export * from './shift-handover';
export * from './reception-ops';
export * from './team-chat-media';
export * from './direct-chat';
export * from './room-suggestion';
export * from './room-suggestion-plan';
export * from './room-auto-assign';
export * from './room-holds';
export * from './min-cost-assignment';
export * from './review-analyzer';
export * from './breakfast';
export * from './print';

export const WS_EVENTS = {
  SERVICE_REQUEST_CREATED: 'service_request.created',
  SERVICE_REQUEST_CLAIMED: 'service_request.claimed',
  SERVICE_REQUEST_RESOLVED: 'service_request.resolved',
  ROOM_STATUS_UPDATED: 'room.status_updated',
  CHECKLIST_TASK_UPDATED: 'checklist.task_updated',
  NOTIFICATION_CREATED: 'notification.created',
  /** Its text has changed; nobody has to be told. */
  NOTIFICATION_UPDATED: 'notification.updated',
  TEAM_CHAT_MESSAGE: 'team_chat.message',
  /** Goes only to the two people of the private chat, see DirectChatEvent. */
  DIRECT_CHAT: 'direct_chat',
} as const;

export type NotificationType =
  | 'SERVICE_REQUEST_CREATED'
  | 'SERVICE_REQUEST_URGENT_OPEN'
  | 'SERVICE_REQUEST_CANCELLED'
  | 'SERVICE_REQUEST_RESOLVED'
  | 'DAMAGE_REPORT_CREATED'
  | 'LOST_FOUND_CREATED'
  | 'TEAM_CHAT_MENTION'
  | 'TEAM_CHAT_ANNOUNCEMENT'
  | 'DIRECT_MESSAGE'
  | 'EMMA_DOWN'
  | 'EMMA_RESTORED';

/** Each kind has its own icon and colour, on the website and in the push (`public/icons/notifications`). */
export const NOTIFICATION_KINDS = [
  'request',
  'urgent',
  'cancelled',
  'done',
  'damage',
  'lost',
  'chat',
  'announcement',
  'emma-down',
  'emma-up',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

const KIND_OF_TYPE: Record<NotificationType, NotificationKind> = {
  SERVICE_REQUEST_CREATED: 'request',
  SERVICE_REQUEST_URGENT_OPEN: 'urgent',
  SERVICE_REQUEST_CANCELLED: 'cancelled',
  SERVICE_REQUEST_RESOLVED: 'done',
  DAMAGE_REPORT_CREATED: 'damage',
  LOST_FOUND_CREATED: 'lost',
  TEAM_CHAT_MENTION: 'chat',
  TEAM_CHAT_ANNOUNCEMENT: 'announcement',
  DIRECT_MESSAGE: 'chat',
  EMMA_DOWN: 'emma-down',
  EMMA_RESTORED: 'emma-up',
};

/** `titleKey` tells an urgent new request from an ordinary one. */
export function notificationKind(type: NotificationType, titleKey?: unknown): NotificationKind {
  return titleKey === 'requestNewUrgent' ? 'urgent' : KIND_OF_TYPE[type];
}

/** What a person wants to hear from the team chat. */
export const CHAT_NOTIFICATION_MODES = ['ALL', 'MENTIONS', 'OFF'] as const;
export type ChatNotificationMode = (typeof CHAT_NOTIFICATION_MODES)[number];
export type NotificationSettingsDto = { chat: ChatNotificationMode };

/** The two tabs of the bell. */
export type NotificationGroup = 'tasks' | 'chat';
export type NotificationUnreadDto = Record<'count' | NotificationGroup, number>;

export type NotificationDto = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  linkPath: string;
  readAt: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  /** Profile picture of whoever wrote the chat message. */
  authorAvatarUrl?: string | null;
  /** Only on the live event, for the card on the screen: photo of the chat message or the damage. */
  photoUrl?: string | null;
};
export * from './nav-counts';
export * from './data-keys';
export * from './ai-modules';
export * from './monitor-map-transit';
export * from './morning-brief';
export * from './monitor-map-vehicles';
export * from './monitor-map-stations';
export * from './monitor-map-traffic';
export * from './avatar';
export * from './day-info';
