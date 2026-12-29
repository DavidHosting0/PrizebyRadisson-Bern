import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { type DirectAttachmentKind, PermissionCode, Prisma, type User } from '@prisma/client';
import {
  DIRECT_CHAT_MAX_FILE_BYTES,
  DIRECT_CHAT_MAX_TEXT,
  DIRECT_CHAT_PAGE_SIZE,
  type DirectChatDto,
  type DirectChatPerson,
  type DirectChatUnreadDto,
  type DirectMessageDto,
  type DirectMessagesDto,
  directUnreadTotal,
  isAllowedTeamChatUploadMime,
  rejectDirectChatFile,
  resolveLocale,
  sniffTeamChatMediaPrefix,
  type SupportedLocale,
} from '@housekeeping/shared';
import { resolveChatTitlePrefix } from '../common/resolve-chat-title-prefix';
import { userPublicSelect } from '../common/user-public.select';
import { waitAtMost } from '../common/wait-at-most';
import { NotificationsService } from '../notifications/notifications.service';
import { sendSafely } from '../notifications/send-safely';
import { PermissionsService } from '../permissions/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { S3Service } from '../storage/s3.service';
import { chatPermissionInclude, hasChatPermission } from '../team-chat/chat-permission';
import { normalizeEmoji } from '../team-chat/normalize-emoji';
import { type ChatContext, CONTEXT_MAX_AGE_MS, CONTEXT_MESSAGES } from '../translation/chat-prompt';
import { TranslationService } from '../translation/translation.service';

/** How long the notification waits for the translation of a new message. */
const TRANSLATION_WAIT_MS = 6_000;

const attachmentOrder = { orderBy: { position: 'asc' } } as const;

const messageInclude = (locale: SupportedLocale) =>
  ({
    attachments: attachmentOrder,
    reactions: { select: { userId: true, emoji: true }, orderBy: { createdAt: 'asc' } },
    translations: { where: { locale }, select: { body: true } },
    replyTo: {
      include: { attachments: attachmentOrder, translations: { where: { locale }, select: { body: true } } },
    },
  }) satisfies Prisma.DirectMessageInclude;

type MessageRow = Prisma.DirectMessageGetPayload<{ include: ReturnType<typeof messageInclude> }>;
type PersonRow = Prisma.UserGetPayload<{ select: typeof userPublicSelect }>;

export type SentAttachment = { key: string; name: string; size?: number };

/** One chat per pair of people, whoever started it. */
export const pairKeyOf = (a: string, b: string) => [a, b].sort().join(':');

/** What the sender sees is what they wrote; the reader gets the translation when there is one. */
function textFor(viewerId: string, m: { authorId: string; body: string; translations: { body: string }[] }) {
  const translated = m.authorId === viewerId ? undefined : m.translations[0]?.body;
  return translated && translated !== m.body
    ? { body: translated, original: m.body }
    : { body: m.body, original: null };
}

/**
 * Private chats. Every method starts from the signed-in person and finds the chat through the
 * pair of both people, so nobody can reach a chat they are not part of, whatever their role is.
 */
@Injectable()
export class DirectChatService {
  private readonly log = new Logger(DirectChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly s3: S3Service,
    private readonly permissions: PermissionsService,
    private readonly notifications: NotificationsService,
    private readonly translation: TranslationService,
  ) {}

  /** Everyone the person can write to, with their chat if there is one. */
  async list(viewer: User, lang?: string): Promise<DirectChatDto[]> {
    const locale = resolveLocale(lang, viewer.preferredLocale);
    const [colleagues, memberships] = await Promise.all([
      this.prisma.user.findMany({
        where: { isActive: true, id: { not: viewer.id } },
        select: { ...userPublicSelect, role: true, ...chatPermissionInclude },
      }),
      this.prisma.directConversationMember.findMany({
        where: { userId: viewer.id },
        include: {
          conversation: {
            select: {
              members: {
                where: { userId: { not: viewer.id } },
                select: { lastReadAt: true, user: { select: userPublicSelect } },
              },
            },
          },
        },
      }),
    ]);
    const [lastByChat, unreadByChat] = await Promise.all([
      this.lastMessages(memberships.map((m) => m.conversationId), locale),
      this.unreadCounts(viewer.id, memberships),
    ]);

    const people = new Map<string, PersonRow>(
      colleagues
        .filter((u) => hasChatPermission(this.permissions, u, PermissionCode.TEAM_CHAT_READ))
        .map((u) => [u.id, u]),
    );
    const writable = new Set(people.keys());
    const chats = new Map<string, (typeof memberships)[number]>();
    for (const m of memberships) {
      const other = m.conversation.members[0]?.user;
      if (!other) continue;
      // Somebody who left: what was written stays readable.
      if (!people.has(other.id) && lastByChat.has(m.conversationId)) people.set(other.id, other);
      chats.set(other.id, m);
    }

    return Promise.all(
      [...people.values()].map(async (person): Promise<DirectChatDto> => {
        const chat = chats.get(person.id);
        const last = chat && lastByChat.get(chat.conversationId);
        const otherReadAt = chat?.conversation.members[0]?.lastReadAt;
        // Several files are summed up, so one kind stands for all of them.
        const first = (['FILE', 'VIDEO', 'IMAGE'] as const)
          .map((kind) => last?.attachments.find((a) => a.kind === kind))
          .find((a) => !!a);
        return {
          person: await this.personDto(person),
          canWrite: writable.has(person.id),
          pinned: chat?.pinned ?? false,
          muted: chat?.muted ?? false,
          unread: (chat && unreadByChat.get(chat.conversationId)) ?? 0,
          marked: chat?.markedUnread ?? false,
          last: last
            ? {
                id: last.id,
                mine: last.authorId === viewer.id,
                body: textFor(viewer.id, last).body,
                attachment: first ? { kind: first.kind, name: first.name, count: last.attachments.length } : null,
                deleted: !!last.deletedAt,
                createdAt: last.createdAt.toISOString(),
                read: !!otherReadAt && otherReadAt >= last.createdAt,
              }
            : null,
        };
      }),
    );
  }

  /** Only a number and a name: the extension asks for this every few seconds. */
  async unread(viewer: User): Promise<DirectChatUnreadDto> {
    const memberships = await this.prisma.directConversationMember.findMany({ where: { userId: viewer.id } });
    const counts = await this.unreadCounts(viewer.id, memberships);
    const unread = directUnreadTotal(
      memberships.map((m) => ({ unread: counts.get(m.conversationId) ?? 0, marked: m.markedUnread })),
    );
    const loud = memberships.filter((m) => !m.muted && counts.has(m.conversationId));
    const latest = loud.length
      ? await this.prisma.directMessage.findFirst({
          where: this.unreadWhere(viewer.id, loud),
          orderBy: { createdAt: 'desc' },
          select: { id: true, createdAt: true, author: { select: userPublicSelect } },
        })
      : null;
    return {
      unread,
      latest: latest && {
        messageId: latest.id,
        person: await this.personDto(latest.author),
        createdAt: latest.createdAt.toISOString(),
      },
    };
  }

  async messages(
    viewer: User,
    otherId: string,
    opts: { lang?: string; before?: string; limit?: number } = {},
  ): Promise<DirectMessagesDto> {
    const chat = await this.findChat(viewer.id, otherId);
    if (!chat) return { messages: [], otherReadAt: null, hasMore: false };
    const locale = resolveLocale(opts.lang, viewer.preferredLocale);
    const limit = Math.min(Math.max(1, opts.limit || DIRECT_CHAT_PAGE_SIZE), 200);
    const before = opts.before ? new Date(opts.before) : null;
    const rows = await this.prisma.directMessage.findMany({
      where: {
        conversationId: chat.id,
        ...(before && !Number.isNaN(before.getTime()) ? { createdAt: { lt: before } } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: messageInclude(locale),
    });
    const page = rows.slice(0, limit).reverse();
    return {
      messages: await Promise.all(page.map((row) => this.messageDto(row, viewer.id))),
      otherReadAt: chat.members.find((m) => m.userId !== viewer.id)?.lastReadAt?.toISOString() ?? null,
      hasMore: rows.length > limit,
    };
  }

  /** Where the browser puts a photo, video or file before the message is sent. */
  async presign(viewer: User, otherId: string, file: { name: string; contentType?: string; size: number }) {
    this.assertFileAllowed(file);
    const chat = await this.openChat(viewer.id, otherId);
    const mime = (file.contentType ?? '').toLowerCase().split(';')[0]!.trim();
    const media = isAllowedTeamChatUploadMime(mime);
    const ext = media
      ? mime.split('/')[1]!.replace('jpeg', 'jpg')
      : (/\.([a-z0-9]{1,8})$/i.exec(file.name.trim())?.[1]?.toLowerCase() ?? '');
    const key = this.s3.buildDirectChatKey(chat.id, ext);
    // Everything that is not a photo or video is stored as plain data.
    const contentType = media ? mime : 'application/octet-stream';
    const { url } = await this.s3.presignPut(key, contentType);
    return { uploadUrl: url, key, contentType };
  }

  async send(
    viewer: User,
    otherId: string,
    input: { body?: string; replyToId?: string; attachments?: SentAttachment[] },
  ): Promise<DirectMessageDto> {
    const text = (input.body ?? '').trim();
    const sent = input.attachments ?? [];
    if (!text && sent.length === 0) throw new BadRequestException('Message text or file required');
    if (text.length > DIRECT_CHAT_MAX_TEXT) throw new BadRequestException('Message too long');

    const chat = await this.openChat(viewer.id, otherId);
    if (input.replyToId) {
      const parent = await this.prisma.directMessage.findFirst({
        where: { id: input.replyToId, conversationId: chat.id, deletedAt: null },
        select: { id: true },
      });
      if (!parent) throw new BadRequestException('Reply target not found');
    }
    const attachments = await Promise.all(sent.map((file) => this.checkUpload(chat.id, file)));

    const createdAt = new Date();
    const locale = resolveLocale(viewer.preferredLocale);
    const [row] = await this.prisma.$transaction([
      this.prisma.directMessage.create({
        data: {
          conversationId: chat.id,
          authorId: viewer.id,
          body: text,
          replyToId: input.replyToId ?? null,
          createdAt,
          attachments: { create: attachments.map((a, position) => ({ ...a, position })) },
        },
        include: messageInclude(locale),
      }),
      // Whoever answers has read what was there before.
      this.prisma.directConversationMember.update({
        where: { conversationId_userId: { conversationId: chat.id, userId: viewer.id } },
        data: { lastReadAt: createdAt, markedUnread: false },
      }),
    ]);

    this.realtime.emitDirectChat(otherId, { userId: viewer.id, kind: 'message' });
    this.realtime.emitDirectChat(viewer.id, { userId: otherId, kind: 'message' });
    void sendSafely(this.log, 'a private message', () => this.translateAndNotify(row, viewer, otherId));
    return this.messageDto(row, viewer.id);
  }

  /** Everything up to this message has been read. */
  async read(viewer: User, otherId: string, messageId: string) {
    const chat = await this.findChat(viewer.id, otherId);
    if (!chat) throw new NotFoundException();
    const message = await this.prisma.directMessage.findFirst({
      where: { id: messageId, conversationId: chat.id },
      select: { createdAt: true },
    });
    if (!message) throw new NotFoundException();

    const mine = { conversationId: chat.id, userId: viewer.id };
    // Never back: another tab may already have read further.
    const moved = await this.prisma.directConversationMember.updateMany({
      where: { ...mine, OR: [{ lastReadAt: null }, { lastReadAt: { lt: message.createdAt } }] },
      data: { lastReadAt: message.createdAt },
    });
    const unmarked = await this.prisma.directConversationMember.updateMany({
      where: { ...mine, markedUnread: true },
      data: { markedUnread: false },
    });
    const bell = await this.notifications.markDirectChatRead(viewer.id, otherId);

    if (moved.count > 0) {
      const otherReadAt = message.createdAt.toISOString();
      this.realtime.emitDirectChat(otherId, { userId: viewer.id, kind: 'read', otherReadAt });
    }
    if (moved.count > 0 || unmarked.count > 0 || bell) {
      this.realtime.emitDirectChat(viewer.id, { userId: otherId, kind: 'settings' });
    }
    return { ok: true };
  }

  /** Pin, mute, mark as unread: only for the person themselves. */
  async updateSettings(viewer: User, otherId: string, input: { pinned?: boolean; muted?: boolean; marked?: boolean }) {
    const chat = (await this.findChat(viewer.id, otherId)) ?? (await this.openChat(viewer.id, otherId));
    await this.prisma.directConversationMember.update({
      where: { conversationId_userId: { conversationId: chat.id, userId: viewer.id } },
      data: { pinned: input.pinned, muted: input.muted, markedUnread: input.marked },
    });
    this.realtime.emitDirectChat(viewer.id, { userId: otherId, kind: 'settings' });
    return { ok: true };
  }

  /** One reaction per person: the same one again takes it away, another one replaces it. */
  async toggleReaction(viewer: User, otherId: string, messageId: string, rawEmoji: string) {
    const emoji = normalizeEmoji(rawEmoji);
    const message = await this.findMessage(viewer.id, otherId, messageId);
    const mine = { messageId: message.id, userId: viewer.id };
    const had = await this.prisma.directMessageReaction.findUnique({
      where: { messageId_userId_emoji: { ...mine, emoji } },
    });
    await this.prisma.$transaction([
      this.prisma.directMessageReaction.deleteMany({ where: mine }),
      ...(had ? [] : [this.prisma.directMessageReaction.create({ data: { ...mine, emoji } })]),
    ]);
    this.changed(viewer.id, otherId);
    return { ok: true };
  }

  /** Own messages only. The text and the files are really removed, only an empty line stays. */
  async remove(viewer: User, otherId: string, messageId: string) {
    const message = await this.findMessage(viewer.id, otherId, messageId);
    if (message.authorId !== viewer.id) throw new ForbiddenException('Only your own messages');
    const files = await this.prisma.directMessageAttachment.findMany({
      where: { messageId },
      select: { s3Key: true },
    });
    await this.prisma.$transaction([
      this.prisma.directMessage.update({ where: { id: messageId }, data: { body: '', deletedAt: new Date() } }),
      this.prisma.directMessageAttachment.deleteMany({ where: { messageId } }),
      this.prisma.directMessageReaction.deleteMany({ where: { messageId } }),
      this.prisma.directMessageTranslation.deleteMany({ where: { messageId } }),
    ]);
    for (const { s3Key } of files) this.deleteFile(s3Key);
    // Before the live event: it makes open bells load again.
    await this.notifications.removeForDirectMessage(messageId);
    this.changed(viewer.id, otherId);
    return { ok: true };
  }

  private changed(viewerId: string, otherId: string) {
    this.realtime.emitDirectChat(otherId, { userId: viewerId, kind: 'changed' });
    this.realtime.emitDirectChat(viewerId, { userId: otherId, kind: 'changed' });
  }

  private findChat(viewerId: string, otherId: string) {
    return this.prisma.directConversation.findFirst({
      where: { pairKey: pairKeyOf(viewerId, otherId), members: { some: { userId: viewerId } } },
      select: { id: true, members: { select: { userId: true, lastReadAt: true, muted: true } } },
    });
  }

  private async findMessage(viewerId: string, otherId: string, messageId: string) {
    const chat = await this.findChat(viewerId, otherId);
    const message =
      chat &&
      (await this.prisma.directMessage.findFirst({
        where: { id: messageId, conversationId: chat.id, deletedAt: null },
        select: { id: true, authorId: true },
      }));
    if (!message) throw new NotFoundException();
    return message;
  }

  /** The chat with somebody who can still be written to; the first message creates it. */
  private async openChat(viewerId: string, otherId: string): Promise<{ id: string }> {
    if (viewerId === otherId) throw new BadRequestException('Not possible with yourself');
    const other = await this.prisma.user.findUnique({
      where: { id: otherId },
      select: { isActive: true, role: true, titlePrefix: true, ...chatPermissionInclude },
    });
    if (!other?.isActive || !hasChatPermission(this.permissions, other, PermissionCode.TEAM_CHAT_READ)) {
      throw new BadRequestException('This person cannot receive messages');
    }
    const pairKey = pairKeyOf(viewerId, otherId);
    const find = () => this.prisma.directConversation.findUnique({ where: { pairKey }, select: { id: true } });
    const existing = await find();
    if (existing) return existing;
    try {
      return await this.prisma.directConversation.create({
        data: { pairKey, members: { create: [{ userId: viewerId }, { userId: otherId }] } },
        select: { id: true },
      });
    } catch (e) {
      // Both wrote at the same moment.
      const chat = await find();
      if (chat) return chat;
      throw e;
    }
  }

  private assertFileAllowed(file: { name: string; size: number }) {
    const reason = rejectDirectChatFile(file);
    if (reason) throw new BadRequestException({ message: `File refused: ${reason}`, code: reason });
  }

  /** The browser uploads on its own, so size and content are checked again here. */
  private async checkUpload(chatId: string, file: SentAttachment) {
    if (!this.s3.isDirectChatKey(file.key, chatId)) throw new BadRequestException('Invalid file key');
    const name = file.name.replace(/[\u0000-\u001f\u007f/\\]/g, '_').trim().slice(0, 255) || 'Datei';
    const stored = await this.s3.objectSize(file.key);
    if (stored === 'missing') throw new BadRequestException('The file has not been uploaded');
    const sizeBytes = stored === 'unknown' ? Math.min(file.size ?? 1, DIRECT_CHAT_MAX_FILE_BYTES) : stored;
    try {
      this.assertFileAllowed({ name, size: sizeBytes });
    } catch (e) {
      this.deleteFile(file.key);
      throw e;
    }
    return { s3Key: file.key, name, sizeBytes, kind: await this.kindOf(file.key) };
  }

  /** Only what really is a photo or a video is shown as one; everything else is a file to download. */
  private async kindOf(key: string): Promise<DirectAttachmentKind> {
    const kind = /\.(jpg|png|webp)$/.test(key) ? 'IMAGE' : /\.(mp4|webm)$/.test(key) ? 'VIDEO' : 'FILE';
    if (kind === 'FILE') return kind;
    const prefix = await this.s3.getObjectPrefix(key);
    if (!prefix) return kind;
    return sniffTeamChatMediaPrefix(prefix) === kind.toLowerCase() ? kind : 'FILE';
  }

  private deleteFile(key: string) {
    void this.s3
      .deleteObject(key)
      .catch((e) => this.log.warn(`Could not delete ${key}: ${e instanceof Error ? e.message : String(e)}`));
  }

  /**
   * Translates for the other person only, then tells them. Runs after the message is saved
   * and shown; without a translation the text goes out as it was written.
   */
  private async translateAndNotify(row: MessageRow, author: User, otherId: string) {
    const other = await this.prisma.user.findUnique({ where: { id: otherId }, select: { preferredLocale: true } });
    if (!other) return;
    const locale = resolveLocale(other.preferredLocale);
    const translating = this.translate(row, locale).then((text) => {
      if (text) this.realtime.emitDirectChat(otherId, { userId: author.id, kind: 'translated' });
      return text;
    });
    const translated = await waitAtMost(TRANSLATION_WAIT_MS, translating, null);

    const [message, receiver] = await Promise.all([
      this.prisma.directMessage.findUnique({ where: { id: row.id }, select: { deletedAt: true } }),
      this.prisma.directConversationMember.findUnique({
        where: { conversationId_userId: { conversationId: row.conversationId, userId: otherId } },
      }),
    ]);
    // Deleted again, muted, or already read because the chat is open in front of them.
    if (!message || message.deletedAt || !receiver || receiver.muted) return;
    if (receiver.lastReadAt && receiver.lastReadAt >= row.createdAt) return;
    const first = row.attachments[0];
    await this.notifications.notifyDirectMessage(
      {
        id: row.id,
        authorId: author.id,
        authorName: author.name,
        authorAvatarKey: author.avatarS3Key,
        text: row.body,
        translations: translated ? { [locale]: translated } : {},
        attachment: first ? { kind: first.kind, name: first.name } : null,
      },
      otherId,
    );
  }

  /** The saved translation, or null when the text is already in that language or nothing came back. */
  private async translate(row: MessageRow, locale: SupportedLocale): Promise<string | null> {
    if (!row.body) return null;
    try {
      const { byLocale } = await this.translation.translateChatBodyToAllLocales(row.body, {
        only: [locale],
        context: await this.contextOf(row),
      });
      const body = byLocale.get(locale)?.trim();
      if (!body || body === row.body) return null;
      await this.prisma.directMessageTranslation.create({ data: { messageId: row.id, locale, body } });
      const still = await this.prisma.directMessage.findUnique({ where: { id: row.id }, select: { deletedAt: true } });
      if (still && !still.deletedAt) return body;
      await this.prisma.directMessageTranslation.deleteMany({ where: { messageId: row.id } });
    } catch (e) {
      this.log.warn(`Private message not translated: ${e instanceof Error ? e.message : String(e)}`);
    }
    return null;
  }

  /** The messages just before a new one: they help to understand it. */
  private async contextOf(row: MessageRow): Promise<ChatContext> {
    const before = await this.prisma.directMessage.findMany({
      where: {
        conversationId: row.conversationId,
        deletedAt: null,
        body: { not: '' },
        id: { notIn: row.replyToId ? [row.id, row.replyToId] : [row.id] },
        createdAt: { lte: row.createdAt, gte: new Date(row.createdAt.getTime() - CONTEXT_MAX_AGE_MS) },
      },
      orderBy: { createdAt: 'desc' },
      take: CONTEXT_MESSAGES,
      select: { body: true, authorId: true },
    });
    return {
      replyTo: row.replyTo?.body,
      before: before.reverse().map((m) => ({ sameAuthor: m.authorId === row.authorId, text: m.body })),
    };
  }

  private async lastMessages(chatIds: string[], locale: SupportedLocale) {
    if (chatIds.length === 0) return new Map<string, never>();
    const ids = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT m."id" FROM unnest(${chatIds}::text[]) AS c("id")
      CROSS JOIN LATERAL (
        SELECT "id" FROM "DirectMessage" WHERE "conversationId" = c."id"
        ORDER BY "createdAt" DESC, "id" DESC LIMIT 1
      ) m`;
    const rows = await this.prisma.directMessage.findMany({
      where: { id: { in: ids.map((r) => r.id) } },
      include: { attachments: attachmentOrder, translations: { where: { locale }, select: { body: true } } },
    });
    return new Map(rows.map((r) => [r.conversationId, r]));
  }

  private unreadWhere(
    viewerId: string,
    chats: { conversationId: string; lastReadAt: Date | null }[],
  ): Prisma.DirectMessageWhereInput {
    return {
      authorId: { not: viewerId },
      deletedAt: null,
      OR: chats.map(({ conversationId, lastReadAt }) => ({
        conversationId,
        ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}),
      })),
    };
  }

  /** Only chats with something unread are in the map. */
  private async unreadCounts(viewerId: string, chats: { conversationId: string; lastReadAt: Date | null }[]) {
    if (chats.length === 0) return new Map<string, number>();
    const rows = await this.prisma.directMessage.groupBy({
      by: ['conversationId'],
      where: this.unreadWhere(viewerId, chats),
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.conversationId, r._count._all]));
  }

  private async personDto(person: PersonRow): Promise<DirectChatPerson> {
    return {
      id: person.id,
      name: person.name,
      titlePrefix: resolveChatTitlePrefix(person),
      avatarUrl: person.avatarS3Key ? await this.link(this.s3.presignGet(person.avatarS3Key).then((r) => r.url)) : null,
    };
  }

  private async messageDto(row: MessageRow, viewerId: string): Promise<DirectMessageDto> {
    const { replyTo } = row;
    const quoted = replyTo?.attachments[0];
    const reactions = new Map<string, { emoji: string; count: number; me: boolean }>();
    for (const { emoji, userId } of row.reactions) {
      const r = reactions.get(emoji) ?? { emoji, count: 0, me: false };
      reactions.set(emoji, { emoji, count: r.count + 1, me: r.me || userId === viewerId });
    }
    return {
      id: row.id,
      mine: row.authorId === viewerId,
      ...textFor(viewerId, row),
      createdAt: row.createdAt.toISOString(),
      deleted: !!row.deletedAt,
      attachments: await Promise.all(
        row.attachments.map(async (a) => ({
          id: a.id,
          kind: a.kind,
          name: a.name,
          size: a.sizeBytes,
          url: await this.link(
            a.kind === 'FILE' ? this.s3.presignDownload(a.s3Key, a.name) : this.s3.presignGet(a.s3Key).then((r) => r.url),
          ),
        })),
      ),
      replyTo: replyTo && {
        id: replyTo.id,
        mine: replyTo.authorId === viewerId,
        body: textFor(viewerId, replyTo).body,
        deleted: !!replyTo.deletedAt,
        attachment: quoted ? { kind: quoted.kind, name: quoted.name } : null,
      },
      reactions: [...reactions.values()],
    };
  }

  private async link(signing: Promise<string | null>): Promise<string | null> {
    try {
      return await signing;
    } catch {
      return null;
    }
  }
}
