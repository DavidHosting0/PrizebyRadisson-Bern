import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  type ChatNotificationMode,
  Notification,
  NotificationType,
  Prisma,
  UserRole,
  UserTitlePrefix,
} from '@prisma/client';
import { type NotificationSettingsDto, WS_EVENTS } from '@housekeeping/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { PushService } from '../push/push.service';
import { notificationLinkPath } from './notification-link-path';
import {
  formatNameList,
  notificationLocale,
  t,
  type NotificationMessageKey,
} from './notification-i18n';

type CreateNotificationInput = {
  userIds: string[];
  type: NotificationType;
  /** Title template key resolved per recipient locale. */
  titleKey: NotificationMessageKey;
  /** A function when a value depends on the language, e.g. a list of names. */
  titleParams?: Record<string, string> | ((locale: string) => Record<string, string>);
  /** Body template key; when omitted, `bodyText` / snippet is used as-is. */
  bodyKey?: NotificationMessageKey;
  bodyParams?: Record<string, string>;
  /** Raw body text (e.g. chat snippet) when no bodyKey — not localized. */
  bodyText?: string;
  /** Stored next to the message keys, which the website uses to translate again. */
  metadata?: Record<string, Prisma.InputJsonValue>;
  /** On a phone, a push replaces an earlier one with the same tag. */
  pushTag: string;
};

/** The parts of a service request that a notification mentions. */
type RequestInfo = {
  id: string;
  room: { roomNumber: string };
  type: { label: string };
};

/** A reminder or a cancellation takes the place of the first message about the same request. */
const requestTag = (requestId: string) => `hk-request-${requestId}`;
/** Ordinary chat messages share one place on the phone; every mention keeps its own. */
const CHAT_TAG = 'hk-chat';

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

  async listForUser(userId: string, limit = 50, unreadOnly = false) {
    const take = Math.min(Math.max(1, limit), 100);
    const rows = await this.prisma.notification.findMany({
      where: {
        userId,
        ...(unreadOnly ? { readAt: null } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
    return rows.map((r) => this.toDto(r));
  }

  async unreadCount(userId: string) {
    return this.prisma.notification.count({
      where: { userId, readAt: null },
    });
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
        const titleParams =
          typeof input.titleParams === 'function' ? input.titleParams(locale) : (input.titleParams ?? {});
        return {
          userId: user.id,
          type: input.type,
          title: t(locale, input.titleKey, titleParams),
          body: input.bodyKey
            ? t(locale, input.bodyKey, this.resolveBodyParams(locale, input.bodyParams))
            : (input.bodyText ?? ''),
          linkPath: notificationLinkPath(user.role, input.type),
          metadata: {
            ...input.metadata,
            messageKey: input.titleKey,
            messageParams: titleParams,
            ...(input.bodyKey ? { bodyKey: input.bodyKey, bodyParams: input.bodyParams ?? {} } : {}),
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
          payload: { title, body, linkPath, tag: input.pushTag },
        })),
      )
      .catch((e) => this.log.warn(`notification push failed: ${e instanceof Error ? e.message : String(e)}`));
    return rows.map((r) => this.toDto(r));
  }

  /** Resolve priorityKey → localized priority label for body templates. */
  private resolveBodyParams(
    locale: string,
    params?: Record<string, string>,
  ): Record<string, string> {
    if (!params) return {};
    const out = { ...params };
    const pk = out.priorityKey;
    if (pk === 'priorityUrgent' || pk === 'priorityNormal') {
      out.priority = t(locale, pk);
      delete out.priorityKey;
    }
    return out;
  }

  /** New request: goes to all of housekeeping, whether on duty or not. */
  async notifyServiceRequestCreated(req: RequestInfo & { priority: string }, excludeUserId?: string) {
    return this.createForUsers({
      userIds: await this.housekeepingStaffIds(excludeUserId),
      type: NotificationType.SERVICE_REQUEST_CREATED,
      ...this.requestMessage(req),
      titleKey: 'serviceRequestCreated',
      bodyKey: 'serviceRequestBody',
      bodyParams: {
        typeLabel: req.type.label,
        priorityKey: req.priority === 'URGENT' ? 'priorityUrgent' : 'priorityNormal',
      },
    });
  }

  /** Nobody has claimed an urgent request yet. */
  async notifyServiceRequestUrgentOpen(req: RequestInfo, minutes: number) {
    return this.createForUsers({
      userIds: await this.supervisorIds(),
      type: NotificationType.SERVICE_REQUEST_URGENT_OPEN,
      ...this.requestMessage(req),
      titleKey: 'serviceRequestUrgentOpen',
      bodyKey: 'serviceRequestUrgentOpenBody',
      bodyParams: { minutes: String(minutes) },
    });
  }

  /** Whoever claimed the request may already be on the way. */
  async notifyServiceRequestCancelled(req: RequestInfo, claimedByUserId: string) {
    return this.createForUsers({
      userIds: [claimedByUserId],
      type: NotificationType.SERVICE_REQUEST_CANCELLED,
      ...this.requestMessage(req),
      titleKey: 'serviceRequestCancelled',
      bodyKey: 'serviceRequestCancelledBody',
    });
  }

  private requestMessage(req: RequestInfo) {
    return {
      titleParams: { roomNumber: req.room.roomNumber, typeLabel: req.type.label },
      metadata: { serviceRequestId: req.id, roomNumber: req.room.roomNumber },
      pushTag: requestTag(req.id),
    };
  }

  private chatPreviewSnippet(preview?: string): string {
    return (preview ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
  }

  private chatBodyOptions(preview?: string, hasPhoto = false) {
    const snippet = this.chatPreviewSnippet(preview);
    if (snippet) {
      return { bodyText: snippet } as const;
    }
    if (hasPhoto) {
      return { bodyKey: 'teamChatPhoto' as const, bodyParams: {} };
    }
    return { bodyKey: 'teamChatMentionBody' as const, bodyParams: {} };
  }

  /** Explicit @mention of the recipient — "You were mentioned by X". */
  async notifyTeamChatMention(
    messageId: string,
    authorName: string,
    mentionedUserIds: string[],
    excludeUserId: string,
    preview?: string,
    hasPhoto = false,
  ) {
    const userIds = mentionedUserIds.filter((id) => id !== excludeUserId);
    if (userIds.length === 0) return [];
    const bodyOpts = this.chatBodyOptions(preview, hasPhoto);
    return this.createForUsers({
      userIds,
      type: NotificationType.TEAM_CHAT_MENTION,
      titleKey: 'teamChatMention',
      titleParams: { authorName },
      ...bodyOpts,
      metadata: { messageId, authorName },
      pushTag: `${CHAT_TAG}-${messageId}`,
    });
  }

  /**
   * Bystander when message has @mentions — "X mentioned Y".
   * `mentionedNames` are display names of the mentioned users.
   */
  async notifyTeamChatMentionOther(
    messageId: string,
    authorName: string,
    mentionedNames: string[],
    recipientUserIds: string[],
    excludeUserId: string,
    preview?: string,
    hasPhoto = false,
  ) {
    const userIds = recipientUserIds.filter((id) => id !== excludeUserId);
    if (userIds.length === 0 || mentionedNames.length === 0) return [];
    const bodyOpts = this.chatBodyOptions(preview, hasPhoto);
    return this.createForUsers({
      userIds,
      type: NotificationType.TEAM_CHAT_MENTION,
      titleKey: 'teamChatMentionOther',
      titleParams: (locale) => ({ authorName, mentionedNames: formatNameList(locale, mentionedNames) }),
      ...bodyOpts,
      metadata: { messageId, authorName, mentionedNameList: mentionedNames },
      pushTag: CHAT_TAG,
    });
  }

  /** Broadcast chat message without mentions — "{author} wrote". */
  async notifyTeamChatMessage(
    messageId: string,
    authorName: string,
    recipientUserIds: string[],
    excludeUserId: string,
    preview?: string,
    hasPhoto = false,
  ) {
    const userIds = recipientUserIds.filter((id) => id !== excludeUserId);
    if (userIds.length === 0) return [];
    const bodyOpts = this.chatBodyOptions(preview, hasPhoto);
    return this.createForUsers({
      userIds,
      type: NotificationType.TEAM_CHAT_MENTION,
      titleKey: 'teamChatMessage',
      titleParams: { authorName },
      ...bodyOpts,
      metadata: { messageId, authorName },
      pushTag: CHAT_TAG,
    });
  }
}
