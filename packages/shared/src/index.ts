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
export * from './room-suggestion';
export * from './room-suggestion-plan';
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
  TEAM_CHAT_MESSAGE: 'team_chat.message',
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
  | 'EMMA_DOWN'
  | 'EMMA_RESTORED';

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
};
export * from './nav-counts';
export * from './data-keys';
export * from './ai-modules';
export * from './monitor-map-transit';
export * from './morning-brief';
export * from './monitor-map-vehicles';
export * from './monitor-map-stations';
export * from './monitor-map-traffic';
