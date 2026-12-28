import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  type ChatNotificationMode,
  type DirectAttachmentKind,
  Notification,
  NotificationType,
  Prisma,
  type RoomDamageType,
  UserRole,
  UserTitlePrefix,
} from '@prisma/client';
import {
  type NotificationGroup,
  type NotificationSettingsDto,
  type NotificationUnreadDto,
  notificationKind,
  WS_EVENTS,
} from '@housekeeping/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { PushService } from '../push/push.service';
import { notificationLinkPath } from './notification-link-path';
import {
  formatNameList,
  isKnownRequestType,
  notificationLocale,
  t,
  type NotificationMessageKey,
} from './notification-i18n';

/** Older entries leave the bell. What they are about stays in the chat and in the lists. */
export const KEEP_DAYS = 30;

/** About as much as a phone shows of a message. */
const SNIPPET_LENGTH = 140;

/** Notifications of the tab "Chat" in the bell; all others are tasks. */
const CHAT_TYPES: NotificationType[] = [
  NotificationType.TEAM_CHAT_MENTION,
  NotificationType.TEAM_CHAT_ANNOUNCEMENT,
  NotificationType.DIRECT_MESSAGE,
];

const ofGroup = (group: NotificationGroup): Prisma.NotificationWhereInput => ({
  type: group === 'chat' ? { in: CHAT_TYPES } : { notIn: CHAT_TYPES },
});

/** What somebody typed, with its translations by language code. */
export type TypedText = { text: string; translations: Record<string, string> };

export type ChatMessageInfo = TypedText & {
  id: string;
  authorId: string;
  authorName: string;
  hasPhoto: boolean;
};

export type DirectMessageInfo = TypedText & {
  id: string;
  authorId: string;
  authorName: string;
  /** What stands there instead of a text: the first photo, video or file. */
  attachment: { kind: DirectAttachmentKind; name: string } | null;
};

/** A value for everyone, or one that depends on the language, e.g. a list of names. */
type ByLocale<T> = T | ((locale: string) => T);

const forLocale = <T extends object | string>(value: ByLocale<T>, locale: string): T =>
  typeof value === 'function' ? value(locale) : value;

type CreateNotificationInput = {
  userIds: string[];
  type: NotificationType;
  /** Title template key resolved per recipient locale. */
  titleKey: NotificationMessageKey;
  titleParams?: ByLocale<Record<string, string>>;
  /** Body template key; when omitted, `bodyText` is used as-is. */
  bodyKey?: NotificationMessageKey;
  bodyParams?: ByLocale<Record<string, string>>;
  /** The words of a person instead of a template, e.g. a chat message. */
  bodyText?: ByLocale<string>;
  /** What the page shows when somebody opens the notification. */
  entryId?: string;
  /** Stored next to the message keys, which the website uses to translate again. */
  metadata?: Record<string, Prisma.InputJsonValue>;
  /** On a phone, a push replaces an earlier one with the same tag. */
  pushTag: string;
};

/** The parts of a service request that a notification mentions. */
type RequestInfo = {
  id: string;
  room: { roomNumber: string };
  type: { code: string; label: string };
};

/** A reminder or a cancellation takes the place of the first message about the same request. */
const requestTag = (requestId: string) => `hk-request-${requestId}`;
/** Ordinary chat messages share one place on the phone; every mention keeps its own. */
const CHAT_TAG = 'hk-chat';
/** The all-clear replaces the message about the outage. */
const EMMA_TAG = 'hk-emma';

@Injectable()
export class NotificationsService {
  private readonly log = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly push: PushService,
  ) {}

  private toDto(row: Notification) {
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      linkPath: row.linkPath,
      readAt: row.readAt?.toISOString() ?? null,
      metadata: (row.metadata as Record<string, unknown> | null) ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listForUser(userId: string, limit = 50, unreadOnly = false, group?: NotificationGroup) {
    const take = Math.min(Math.max(1, limit), 100);
    const rows = await this.prisma.notification.findMany({
      where: {
        userId,
        ...(unreadOnly ? { readAt: null } : {}),
        ...(group ? ofGroup(group) : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
    return rows.map((r) => this.toDto(r));
  }

  async unreadCount(userId: string): Promise<NotificationUnreadDto> {
    const unread = (group: NotificationGroup) =>
      this.prisma.notification.count({ where: { userId, readAt: null, ...ofGroup(group) } });
    const [tasks, chat] = await Promise.all([unread('tasks'), unread('chat')]);
    return { count: tasks + chat, tasks, chat };
  }

  async removeOld(now = new Date()): Promise<number> {
    const { count } = await this.prisma.notification.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - KEEP_DAYS * 86_400_000) } },
    });
    return count;
  }

  async markRead(id: string, userId: string) {
    const row = await this.prisma.notification.findFirst({
      where: { id, userId },
    });
    if (!row) throw new NotFoundException();
    if (row.readAt) return this.toDto(row);
    const updated = await this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date() },
    });
    return this.toDto(updated);
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }

  /** The person has the chat open, so its messages count as read. */
  async markChatRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, type: NotificationType.TEAM_CHAT_MENTION, readAt: null },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }

  async settings(userId: string): Promise<NotificationSettingsDto> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { chatNotifications: true },
    });
    return { chat: user.chatNotifications };
  }

  async updateSettings(userId: string, chat: ChatNotificationMode): Promise<NotificationSettingsDto> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { chatNotifications: chat },
      select: { chatNotifications: true },
    });
    return { chat: user.chatNotifications };
  }

  /** A deleted chat message must not stay readable under the bell. */
  async removeForChatMessage(messageId: string) {
    await this.prisma.notification.deleteMany({
      where: {
        type: NotificationType.TEAM_CHAT_MENTION,
        metadata: { path: ['messageId'], equals: messageId },
      },
    });
  }

  /** The person has the private chat with `authorId` open. Returns whether something was new. */
  async markDirectChatRead(userId: string, authorId: string): Promise<boolean> {
    const { count } = await this.prisma.notification.updateMany({
      where: { ...this.ofDirectChat(userId, authorId), readAt: null },
      data: { readAt: new Date() },
    });
    return count > 0;
  }

  /** A deleted private message must not stay readable under the bell. */
  async removeForDirectMessage(messageId: string) {
    await this.prisma.notification.deleteMany({
      where: { type: NotificationType.DIRECT_MESSAGE, metadata: { path: ['messageId'], equals: messageId } },
    });
  }

  private ofDirectChat(userId: string, authorId: string): Prisma.NotificationWhereInput {
    return { userId, type: NotificationType.DIRECT_MESSAGE, metadata: { path: ['authorId'], equals: authorId } };
  }

  /** Whoever closed the big window of an announcement has read it. */
  async markAnnouncementRead(announcementId: string, userId: string) {
    await this.prisma.notification.updateMany({
      where: { ...this.ofAnnouncement(announcementId), userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  /** An announcement that an admin ended is no longer valid. */
  async removeForAnnouncement(announcementId: string) {
    await this.prisma.notification.deleteMany({ where: this.ofAnnouncement(announcementId) });
  }

  private ofAnnouncement(announcementId: string): Prisma.NotificationWhereInput {
    return {
      type: NotificationType.TEAM_CHAT_ANNOUNCEMENT,
      metadata: { path: ['announcementId'], equals: announcementId },
    };
  }

  /** All active housekeepers and housekeeping supervisors, whether on duty or not. */
  private async housekeepingStaffIds(excludeUserId?: string): Promise<string[]> {
    return this.activeUserIds(
      [
        { role: { in: [UserRole.HOUSEKEEPER, UserRole.SUPERVISOR] } },
        { titlePrefix: UserTitlePrefix.HOUSEKEEPING_SUPERVISOR },
      ],
      excludeUserId,
    );
  }

  private async supervisorIds(): Promise<string[]> {
    return this.activeUserIds([
      { role: UserRole.SUPERVISOR },
      { titlePrefix: UserTitlePrefix.HOUSEKEEPING_SUPERVISOR },
    ]);
  }

  private async activeUserIds(anyOf: Prisma.UserWhereInput[], excludeUserId?: string): Promise<string[]> {
    const rows = await this.prisma.user.findMany({
      where: { isActive: true, OR: anyOf, ...(excludeUserId ? { id: { not: excludeUserId } } : {}) },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  /**
   * Stores one notification per person in their language and shows it in open tabs.
   * Push goes out afterwards: the phones' push servers are outside the hotel, and nobody
   * should wait for them before their request or message is saved.
   */
  private async createForUsers(input: CreateNotificationInput) {
    const uniqueIds = [...new Set(input.userIds)].filter(Boolean);
    if (uniqueIds.length === 0) return [];

    const users = await this.prisma.user.findMany({
      where: { id: { in: uniqueIds }, isActive: true },
      select: { id: true, role: true, preferredLocale: true },
    });
    if (users.length === 0) return [];

    const rows = await this.prisma.notification.createManyAndReturn({
      data: users.map((user) => {
        const locale = notificationLocale(user.preferredLocale);
        const titleParams = forLocale(input.titleParams ?? {}, locale);
        const bodyParams = forLocale(input.bodyParams ?? {}, locale);
        return {
          userId: user.id,
          type: input.type,
          title: t(locale, input.titleKey, titleParams),
          body: input.bodyKey
            ? t(locale, input.bodyKey, bodyParams)
            : forLocale(input.bodyText ?? '', locale),
          linkPath: notificationLinkPath(user.role, input.type, input.entryId),
          metadata: {
            ...input.metadata,
            messageKey: input.titleKey,
            messageParams: titleParams,
            ...(input.bodyKey ? { bodyKey: input.bodyKey, bodyParams } : {}),
          },
        };
      }),
    });

    for (const row of rows) {
      try {
        this.realtime.emitToUser(row.userId, WS_EVENTS.NOTIFICATION_CREATED, this.toDto(row));
      } catch (e) {
        this.log.warn(
          `notification socket failed for ${row.userId}: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
    void this.push
      .sendToUsers(
        rows.map(({ userId, title, body, linkPath }) => ({
          userId,
          payload: {
            title,
            body,
            linkPath,
            tag: input.pushTag,
            icon: `/icons/notifications/${notificationKind(input.type, input.titleKey)}.png`,
          },
        })),
      )
      .catch((e) => this.log.warn(`notification push failed: ${e instanceof Error ? e.message : String(e)}`));
    return rows.map((r) => this.toDto(r));
  }

  /** New request: goes to all of housekeeping, whether on duty or not. */
  async notifyServiceRequestCreated(
    req: RequestInfo & { priority: string },
    excludeUserId?: string,
    note?: TypedText,
  ) {
    return this.createForUsers({
      userIds: await this.housekeepingStaffIds(excludeUserId),
      type: NotificationType.SERVICE_REQUEST_CREATED,
      ...this.requestMessage(req, note && ((locale) => ({ note: this.snippetOf(note, locale) }))),
      titleKey: req.priority === 'URGENT' ? 'requestNewUrgent' : 'requestNew',
      bodyKey: note ? 'requestTextNote' : 'requestText',
    });
  }

  /** Nobody has claimed an urgent request yet. */
  async notifyServiceRequestUrgentOpen(req: RequestInfo, minutes: number) {
    return this.createForUsers({
      userIds: await this.supervisorIds(),
      type: NotificationType.SERVICE_REQUEST_URGENT_OPEN,
      ...this.requestMessage(req, () => ({ minutes: String(minutes) })),
      titleKey: 'requestOpen',
      bodyKey: 'requestOpenText',
    });
  }

  /** Whoever claimed the request may already be on the way. */
  async notifyServiceRequestCancelled(req: RequestInfo, claimedByUserId: string) {
    return this.createForUsers({
      userIds: [claimedByUserId],
      type: NotificationType.SERVICE_REQUEST_CANCELLED,
      ...this.requestMessage(req),
      titleKey: 'requestCancelled',
      bodyKey: 'requestCancelledText',
    });
  }

  /** Tells whoever created the request, unless they finished it themselves. */
  async notifyServiceRequestResolved(
    req: RequestInfo & { createdByUserId: string },
    resolvedBy: { id: string; name: string },
  ) {
    if (req.createdByUserId === resolvedBy.id) return [];
    return this.createForUsers({
      userIds: [req.createdByUserId],
      type: NotificationType.SERVICE_REQUEST_RESOLVED,
      ...this.requestMessage(req, () => ({ name: resolvedBy.name })),
      titleKey: 'requestDone',
      bodyKey: 'requestDoneText',
    });
  }

  /** New damage: goes to the technicians, with the words of the person who reported it. */
  async notifyDamageReported(
    report: { id: string; damageType: RoomDamageType; description: string; room: { roomNumber: string } },
    translations: TypedText['translations'] = {},
  ) {
    const { roomNumber } = report.room;
    return this.createForUsers({
      userIds: await this.activeUserIds([{ role: UserRole.TECHNICIAN }]),
      type: NotificationType.DAMAGE_REPORT_CREATED,
      titleKey: 'damageNew',
      titleParams: { roomNumber },
      bodyKey: 'damageText',
      bodyParams: (locale) => ({
        damageType: t(locale, `damage_${report.damageType}`),
        // The website translates the type again from this.
        damageTypeKey: report.damageType,
        text: this.snippetOf({ text: report.description, translations }, locale),
      }),
      metadata: { damageReportId: report.id, roomNumber },
      entryId: report.id,
      pushTag: `hk-damage-${report.id}`,
    });
  }

  /** A found item waits to be put away: goes to reception. */
  async notifyItemFound(item: { id: string; description: string; room: { roomNumber: string } | null }) {
    return this.createForUsers({
      userIds: await this.activeUserIds([{ role: UserRole.RECEPTION }]),
      type: NotificationType.LOST_FOUND_CREATED,
      ...(item.room
        ? { titleKey: 'lostItem' as const, titleParams: { roomNumber: item.room.roomNumber } }
        : { titleKey: 'lostItemNoRoom' as const }),
      bodyText: this.snippet(item.description),
      metadata: { lostFoundItemId: item.id },
      entryId: item.id,
      pushTag: `hk-lost-${item.id}`,
    });
  }

  /** Goes to everyone in `userIds`, whatever they chose for the chat. */
  async notifyAnnouncement(
    announcement: { id: string; title: string; body: string },
    authorName: string,
    userIds: string[],
  ) {
    const text = this.snippet(announcement.body);
    return this.createForUsers({
      userIds,
      type: NotificationType.TEAM_CHAT_ANNOUNCEMENT,
      titleKey: 'announcement',
      titleParams: { title: announcement.title },
      ...(text ? { bodyText: text } : { bodyKey: 'announcementFrom' as const, bodyParams: { authorName } }),
      metadata: { announcementId: announcement.id },
      pushTag: `hk-announcement-${announcement.id}`,
    });
  }

  /** `time` is the clock time in the hotel since when nothing has arrived. */
  async notifyEmmaDown(time: string) {
    return this.createForUsers({
      userIds: await this.activeUserIds([{ role: UserRole.ADMIN }]),
      type: NotificationType.EMMA_DOWN,
      titleKey: 'emmaDown',
      bodyKey: 'emmaDownBody',
      bodyParams: { time },
      pushTag: EMMA_TAG,
    });
  }

  async notifyEmmaRestored() {
    return this.createForUsers({
      userIds: await this.activeUserIds([{ role: UserRole.ADMIN }]),
      type: NotificationType.EMMA_RESTORED,
      titleKey: 'emmaRestored',
      bodyKey: 'emmaRestoredBody',
      pushTag: EMMA_TAG,
    });
  }

  /** The admins know of an EMMA outage and have not had the all-clear yet. */
  async isEmmaOutageAnnounced(): Promise<boolean> {
    const last = await this.prisma.notification.findFirst({
      where: { type: { in: [NotificationType.EMMA_DOWN, NotificationType.EMMA_RESTORED] } },
      orderBy: { createdAt: 'desc' },
      select: { type: true },
    });
    return last?.type === NotificationType.EMMA_DOWN;
  }

  /** What all notifications about a request have in common; `details` go into the text next to the type. */
  private requestMessage(req: RequestInfo, details: (locale: string) => Record<string, string> = () => ({})) {
    const { code, label } = req.type;
    return {
      titleParams: { roomNumber: req.room.roomNumber },
      bodyParams: (locale: string) => ({
        // The website translates the type again from the key.
        ...(isKnownRequestType(code)
          ? { typeLabel: t(locale, `requestType_${code}`), typeKey: code }
          : { typeLabel: label }),
        ...details(locale),
      }),
      entryId: req.id,
      metadata: { serviceRequestId: req.id, roomNumber: req.room.roomNumber },
      pushTag: requestTag(req.id),
    };
  }

  private snippet(preview?: string): string {
    const text = (preview ?? '').replace(/\s+/g, ' ').trim();
    return text.length > SNIPPET_LENGTH ? `${text.slice(0, SNIPPET_LENGTH - 1).trimEnd()}…` : text;
  }

  /** In the language of the reader, or as it was written while there is no translation. */
  private snippetOf({ text, translations }: TypedText, locale: string): string {
    return this.snippet(translations[locale] ?? text);
  }

  /** What all notifications about a chat message have in common. */
  private chatMessage(message: ChatMessageInfo) {
    const body = this.snippet(message.text)
      ? { bodyText: (locale: string) => this.snippetOf(message, locale) }
      : { bodyKey: message.hasPhoto ? ('teamChatPhoto' as const) : ('teamChatMentionBody' as const) };
    return {
      type: NotificationType.TEAM_CHAT_MENTION,
      ...body,
      metadata: { messageId: message.id, authorName: message.authorName },
      entryId: message.id,
    };
  }

  /** Explicit @mention of the recipient — "You were mentioned by X". */
  async notifyTeamChatMention(message: ChatMessageInfo, mentionedUserIds: string[]) {
    return this.createForUsers({
      ...this.chatMessage(message),
      userIds: mentionedUserIds.filter((id) => id !== message.authorId),
      titleKey: 'teamChatMention',
      titleParams: { authorName: message.authorName },
      pushTag: `${CHAT_TAG}-${message.id}`,
    });
  }

  /**
   * Bystander when message has @mentions — "X mentioned Y".
   * `mentionedNames` are display names of the mentioned users.
   */
  async notifyTeamChatMentionOther(message: ChatMessageInfo, mentionedNames: string[], recipientUserIds: string[]) {
    if (mentionedNames.length === 0) return [];
    const { authorName } = message;
    const common = this.chatMessage(message);
    return this.createForUsers({
      ...common,
      userIds: recipientUserIds.filter((id) => id !== message.authorId),
      titleKey: 'teamChatMentionOther',
      titleParams: (locale) => ({ authorName, mentionedNames: formatNameList(locale, mentionedNames) }),
      metadata: { ...common.metadata, mentionedNameList: mentionedNames },
      pushTag: CHAT_TAG,
    });
  }

  /** Broadcast chat message without mentions — "{author} wrote". */
  async notifyTeamChatMessage(message: ChatMessageInfo, recipientUserIds: string[]) {
    return this.createForUsers({
      ...this.chatMessage(message),
      userIds: recipientUserIds.filter((id) => id !== message.authorId),
      titleKey: 'teamChatMessage',
      titleParams: { authorName: message.authorName },
      pushTag: CHAT_TAG,
    });
  }

  /**
   * Private message, whatever the person chose for the team chat. The bell and the phone keep
   * one entry per sender: the newest message takes the place of the one before.
   */
  async notifyDirectMessage(message: DirectMessageInfo, toUserId: string) {
    const { authorId, authorName, attachment } = message;
    const body = this.snippet(message.text)
      ? { bodyText: (locale: string) => this.snippetOf(message, locale) }
      : attachment?.kind === 'FILE'
        ? { bodyKey: 'directFile' as const, bodyParams: { name: this.snippet(attachment.name) } }
        : { bodyKey: attachment?.kind === 'VIDEO' ? ('directVideo' as const) : ('teamChatPhoto' as const) };
    await this.prisma.notification.deleteMany({ where: this.ofDirectChat(toUserId, authorId) });
    return this.createForUsers({
      userIds: [toUserId],
      type: NotificationType.DIRECT_MESSAGE,
      titleKey: 'directMessage',
      titleParams: { authorName },
      ...body,
      metadata: { messageId: message.id, authorId, authorName },
      entryId: authorId,
      pushTag: `hk-direct-${authorId}`,
    });
  }
}
