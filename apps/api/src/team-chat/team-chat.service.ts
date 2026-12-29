import { BadRequestException, Injectable, Logger, NotFoundException, type OnApplicationBootstrap } from '@nestjs/common';
import { PermissionCode, User } from '@prisma/client';
import {
  isAllowedTeamChatUploadMime,
  isSameTeamChatAlbum,
  isSupportedLocale,
  isTeamChatStoredMediaTooLarge,
  orderTeamChatWindow,
  resolveLocale,
  sniffTeamChatMediaPrefix,
  SUPPORTED_LOCALES,
  TEAM_CHAT_MAX_PHOTOS_PER_MESSAGE,
  type SupportedLocale,
} from '@housekeeping/shared';
import { userPublicSelect } from '../common/user-public.select';
import { waitAtMost } from '../common/wait-at-most';
import { chatPermissionInclude, type ChatPermissionUser, hasChatPermission } from './chat-permission';
import { normalizeEmoji } from './normalize-emoji';
import { resolveChatTitlePrefix } from '../common/resolve-chat-title-prefix';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { S3Service } from '../storage/s3.service';
import { PermissionsService } from '../permissions/permissions.service';
import { type ChatReader, splitChatRecipients } from '../notifications/chat-recipients';
import { type ChatMessageInfo, NotificationsService } from '../notifications/notifications.service';
import { CONTEXT_MAX_AGE_MS, CONTEXT_MESSAGES } from '../translation/chat-prompt';
import { TranslationService } from '../translation/translation.service';

/** How long the notifications wait for the translations of a new message. */
const TRANSLATION_WAIT_MS = 6_000;

/** After a start, messages of the last days that lack a language are translated. */
export const MISSED_START_DELAY_MS = 30_000;
const MISSED_MAX_AGE_MS = 3 * 24 * 60 * 60_000;

/** Narrow reaction fields so Prisma never nests `message` (avoids circular JSON on serialize). */
const messageInclude = {
  author: { select: userPublicSelect },
  replyTo: {
    select: {
      id: true,
      body: true,
      photoS3Key: true,
      photoS3Keys: true,
      createdAt: true,
      deletedAt: true,
      author: { select: userPublicSelect },
    },
  },
  reactions: { select: { userId: true, emoji: true, user: { select: userPublicSelect } } },
  mentions: {
    include: {
      user: { select: userPublicSelect },
    },
  },
} as const;

type AuthorRow = {
  id: string;
  name: string;
  titlePrefix: string;
  chatTitlePrefix?: string | null;
  avatarS3Key: string | null;
};

type MentionRow = {
  user: AuthorRow;
};

type MessageRow = {
  id: string;
  body: string;
  photoS3Key: string | null;
  photoS3Keys: string[];
  sourceLocale: string | null;
  createdAt: Date;
  author: AuthorRow;
  replyTo: {
    id: string;
    body: string;
    photoS3Key: string | null;
    photoS3Keys?: string[];
    createdAt: Date;
    deletedAt: Date | null;
    author: AuthorRow;
  } | null;
  reactions: {
    userId: string;
    emoji: string;
    user: AuthorRow;
  }[];
  mentions: MentionRow[];
};

function messagePhotoKeys(row: {
  photoS3Key?: string | null;
  photoS3Keys?: string[] | null;
}): string[] {
  const keys = (row.photoS3Keys ?? []).map((k) => k.trim()).filter(Boolean);
  if (keys.length > 0) return [...new Set(keys)];
  const legacy = row.photoS3Key?.trim();
  return legacy ? [legacy] : [];
}

/** What decides whether a message belongs to the album before it. */
const albumPart = (row: {
  authorId: string;
  body: string;
  photoS3Key: string | null;
  photoS3Keys: string[];
  replyToId: string | null;
  createdAt: Date;
}) => ({
  authorId: row.authorId,
  mediaOnly: messagePhotoKeys(row).length > 0 && !row.body.trim() && !row.replyToId,
  createdAt: row.createdAt,
});

type TranslateMode = 'none' | 'cache';

@Injectable()
export class TeamChatService implements OnApplicationBootstrap {
  private readonly log = new Logger(TeamChatService.name);
  private readonly photoSkipCache = new Map<string, { at: number; skip: boolean }>();
  private static readonly PHOTO_SKIP_TTL_MS = 10 * 60_000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly s3: S3Service,
    private readonly permissions: PermissionsService,
    private readonly notifications: NotificationsService,
    private readonly translation: TranslationService,
  ) {}

  private userHasTeamChatRead(user: ChatPermissionUser): boolean {
    return hasChatPermission(this.permissions, user, PermissionCode.TEAM_CHAT_READ);
  }

  private summarizeReactions(
    reactions: { userId: string; emoji: string; user?: AuthorRow | null }[],
    viewerId: string,
    avatarUrls?: Map<string, string>,
  ): {
    emoji: string;
    count: number;
    me: boolean;
    users: { id: string; name: string; titlePrefix: string; avatarUrl: string | null }[];
  }[] {
    const map = new Map<
      string,
      {
        count: number;
        me: boolean;
        users: { id: string; name: string; titlePrefix: string; avatarUrl: string | null }[];
      }
    >();
    for (const r of reactions) {
      const cur = map.get(r.emoji) ?? { count: 0, me: false, users: [] };
      cur.count++;
      if (r.userId === viewerId) cur.me = true;
      const name = r.user?.name?.trim() || '—';
      const titlePrefix = r.user
        ? resolveChatTitlePrefix(r.user)
        : '';
      const avatarUrl =
        r.user?.avatarS3Key && avatarUrls
          ? avatarUrls.get(r.user.avatarS3Key) ?? null
          : null;
      if (!cur.users.some((u) => u.id === r.userId)) {
        cur.users.push({ id: r.userId, name, titlePrefix, avatarUrl });
      }
      map.set(r.emoji, cur);
    }
    return [...map.entries()]
      .map(([emoji, s]) => ({
        emoji,
        count: s.count,
        me: s.me,
        users: s.users.sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => b.count - a.count || a.emoji.localeCompare(b.emoji));
  }

  private async shouldSkipChatPhoto(key: string): Promise<boolean> {
    const hit = this.photoSkipCache.get(key);
    if (hit && Date.now() - hit.at < TeamChatService.PHOTO_SKIP_TTL_MS) return hit.skip;
    const meta = await this.s3.headObject(key);
    const skip = !!(
      meta && isTeamChatStoredMediaTooLarge(meta.contentLength, meta.contentType, key)
    );
    this.photoSkipCache.set(key, { at: Date.now(), skip });
    if (skip) {
      this.log.warn(`Skipping chat media ${key} (oversized)`);
    }
    return skip;
  }

  private async assertChatPhotoSafe(key: string) {
    const meta = await this.s3.headObject(key);
    if (meta && isTeamChatStoredMediaTooLarge(meta.contentLength, meta.contentType, key)) {
      throw new BadRequestException('Media file is too large');
    }
    const prefix = await this.s3.getObjectPrefix(key);
    const kind = prefix ? sniffTeamChatMediaPrefix(prefix) : 'unknown';
    // Reject non-media blobs that were uploaded with a spoofed content type.
    if (kind === 'unknown' && meta?.contentType && !meta.contentType.startsWith('image/') && !meta.contentType.startsWith('video/')) {
      throw new BadRequestException('Only image or video uploads are allowed');
    }
  }

  private async buildMediaUrlMap(
    rows: MessageRow[],
    opts?: { verifyPhotos?: boolean },
  ): Promise<{
    avatars: Map<string, string>;
    photos: Map<string, string>;
  }> {
    const avatarKeys = new Set<string>();
    const photoKeys = new Set<string>();
    for (const r of rows) {
      if (r.author.avatarS3Key) avatarKeys.add(r.author.avatarS3Key);
      if (r.replyTo?.author.avatarS3Key) avatarKeys.add(r.replyTo.author.avatarS3Key);
      for (const m of r.mentions) {
        if (m.user.avatarS3Key) avatarKeys.add(m.user.avatarS3Key);
      }
      for (const rx of r.reactions) {
        if (rx.user.avatarS3Key) avatarKeys.add(rx.user.avatarS3Key);
      }
      for (const key of messagePhotoKeys(r)) photoKeys.add(key);
      if (r.replyTo) {
        for (const key of messagePhotoKeys(r.replyTo)) photoKeys.add(key);
      }
    }
    const verifyPhotos = opts?.verifyPhotos !== false;
    const resolvePhotos = async (keys: Set<string>) => {
      const entries = await Promise.all(
        Array.from(keys).map(async (key) => {
          try {
            if (verifyPhotos && (await this.shouldSkipChatPhoto(key))) return [key, ''] as const;
            const { url } = await this.s3.presignGet(key);
            return [key, url ?? ''] as const;
          } catch {
            return [key, ''] as const;
          }
        }),
      );
      return new Map(entries.filter((entry): entry is readonly [string, string] => !!entry[1]));
    };
    const resolveAvatars = async (keys: Set<string>) => {
      const entries = await Promise.all(
        Array.from(keys).map(async (key) => {
          try {
            const { url } = await this.s3.presignGet(key);
            return [key, url ?? ''] as const;
          } catch {
            return [key, ''] as const;
          }
        }),
      );
      return new Map(entries.filter((entry): entry is readonly [string, string] => !!entry[1]));
    };
    const [avatars, photos] = await Promise.all([resolveAvatars(avatarKeys), resolvePhotos(photoKeys)]);
    return { avatars, photos };
  }

  private authorDto(a: AuthorRow, urls: Map<string, string>) {
    return {
      id: a.id,
      name: a.name,
      titlePrefix: resolveChatTitlePrefix(a),
      avatarUrl: a.avatarS3Key ? urls.get(a.avatarS3Key) ?? null : null,
    };
  }

  private mentionDtos(mentions: MentionRow[]) {
    return mentions.map((m) => ({
      userId: m.user.id,
      name: m.user.name,
    }));
  }

  /** The stored translation of a message, or the message as it was written. Never asks Claude. */
  private async resolveTranslatedBody(
    messageId: string,
    body: string,
    targetLocale: SupportedLocale,
    mode: TranslateMode = 'cache',
    transCache?: Map<string, string>,
  ): Promise<{ displayBody: string; bodyTranslated: string | null; isTranslated: boolean }> {
    if (mode === 'cache' && body) {
      const translated = transCache
        ? transCache.get(messageId)
        : (
            await this.prisma.teamChatMessageTranslation.findUnique({
              where: { messageId_locale: { messageId, locale: targetLocale } },
            })
          )?.body;
      if (translated && translated !== body) {
        return { displayBody: translated, bodyTranslated: body, isTranslated: true };
      }
    }
    return { displayBody: body, bodyTranslated: null, isTranslated: false };
  }

  private async mapMessage(
    row: MessageRow,
    viewerId: string,
    urls: { avatars: Map<string, string>; photos: Map<string, string> },
    targetLocale: SupportedLocale,
    mode: TranslateMode = 'cache',
    transCache?: Map<string, string>,
  ) {
    const { displayBody, bodyTranslated, isTranslated } = await this.resolveTranslatedBody(
      row.id,
      row.body,
      targetLocale,
      mode,
      transCache,
    );

    let replyTo = null;
    if (row.replyTo) {
      if (row.replyTo.deletedAt) {
        replyTo = {
          id: row.replyTo.id,
          body: '',
          bodyTranslated: null,
          photoUrl: null,
          photoUrls: [],
          createdAt: row.replyTo.createdAt,
          author: this.authorDto(row.replyTo.author, urls.avatars),
          deleted: true,
        };
      } else {
        // Also under a message just sent: the one it answers was translated long ago.
        const replyTranslation = await this.resolveTranslatedBody(
          row.replyTo.id,
          row.replyTo.body,
          targetLocale,
          'cache',
          transCache,
        );
        const replyPhotoUrls = messagePhotoKeys(row.replyTo)
          .map((key) => urls.photos.get(key) ?? '')
          .filter(Boolean);
        replyTo = {
          id: row.replyTo.id,
          body: replyTranslation.displayBody,
          bodyTranslated: replyTranslation.isTranslated ? row.replyTo.body : null,
          photoUrl: replyPhotoUrls[0] ?? null,
          photoUrls: replyPhotoUrls,
          createdAt: row.replyTo.createdAt,
          author: this.authorDto(row.replyTo.author, urls.avatars),
          deleted: false,
        };
      }
    }

    const photoUrls = messagePhotoKeys(row)
      .map((key) => urls.photos.get(key) ?? '')
      .filter(Boolean);

    return {
      id: row.id,
      body: displayBody,
      bodyTranslated,
      sourceLocale: isSupportedLocale(row.sourceLocale) ? row.sourceLocale : null,
      isTranslated,
      photoUrl: photoUrls[0] ?? null,
      photoUrls,
      createdAt: row.createdAt,
      author: this.authorDto(row.author, urls.avatars),
      replyTo,
      reactions: this.summarizeReactions(row.reactions, viewerId, urls.avatars),
      mentions: row.mentions.map((m) => this.authorDto(m.user, urls.avatars)),
    };
  }

  async list(
    limit = 200,
    viewer: User,
    lang?: string,
    order: 'asc' | 'desc' = 'asc',
    /** ISO timestamp — return messages strictly older than this (scroll-up pagination). */
    before?: string,
  ) {
    const take = Math.min(Math.max(1, limit), 500);
    const targetLocale = resolveLocale(lang, viewer.preferredLocale);
    const beforeDate = before ? new Date(before) : null;
    const beforeOk = !!beforeDate && !Number.isNaN(beforeDate.getTime());
    const newestFirst = (await this.prisma.teamChatMessage.findMany({
      take,
      where: {
        deletedAt: null,
        ...(beforeOk ? { createdAt: { lt: beforeDate! } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: messageInclude,
    })) as unknown as MessageRow[];
    const rows = orderTeamChatWindow(newestFirst, order);
    const ids = [...new Set(rows.flatMap((r) => (r.replyTo ? [r.id, r.replyTo.id] : [r.id])))];
    const [urls, translationRows] = await Promise.all([
      // Skip per-key S3 HEAD on list — was the main TTFB cost. Oversized media is
      // already rejected on upload / create-time assertChatPhotoSafe.
      this.buildMediaUrlMap(rows, { verifyPhotos: false }),
      ids.length
        ? this.prisma.teamChatMessageTranslation.findMany({
            where: { messageId: { in: ids }, locale: targetLocale },
            select: { messageId: true, body: true },
          })
        : Promise.resolve([]),
    ]);
    const transCache = new Map(translationRows.map((t) => [t.messageId, t.body]));

    const mapped = await Promise.all(
      rows.map((r) => this.mapMessage(r, viewer.id, urls, targetLocale, 'cache', transCache)),
    );
    return mapped;
  }

  /**
   * Translates a message into every language of the app and stores it. A language in which it
   * reads the same gets the text as it was written, so that a missing row means "not done yet".
   */
  async translateMessage(messageId: string): Promise<{ complete: boolean; texts: Record<string, string> }> {
    const row = await this.prisma.teamChatMessage.findUnique({
      where: { id: messageId },
      include: {
        mentions: { include: { user: { select: userPublicSelect } } },
        replyTo: { select: { id: true, body: true, deletedAt: true } },
      },
    });
    if (!row || row.deletedAt || !row.body.trim()) return { complete: true, texts: {} };

    const before = await this.prisma.teamChatMessage.findMany({
      where: {
        deletedAt: null,
        body: { not: '' },
        createdAt: { lt: row.createdAt, gte: new Date(row.createdAt.getTime() - CONTEXT_MAX_AGE_MS) },
      },
      orderBy: { createdAt: 'desc' },
      take: CONTEXT_MESSAGES,
      select: { id: true, body: true, authorId: true },
    });
    const { sourceLocale, byLocale, complete } = await this.translation.translateChatBodyToAllLocales(row.body, {
      mentions: this.mentionDtos(row.mentions),
      context: {
        replyTo: row.replyTo && !row.replyTo.deletedAt ? row.replyTo.body : undefined,
        before: before
          .filter((m) => m.id !== row.replyTo?.id)
          .reverse()
          .map((m) => ({ sameAuthor: m.authorId === row.authorId, text: m.body })),
      },
    });

    const done = complete ? [...SUPPORTED_LOCALES] : [...byLocale.keys()];
    await this.prisma.$transaction([
      ...(sourceLocale
        ? [this.prisma.teamChatMessage.update({ where: { id: row.id }, data: { sourceLocale } })]
        : []),
      ...done.map((locale) => {
        const body = byLocale.get(locale) ?? row.body;
        return this.prisma.teamChatMessageTranslation.upsert({
          where: { messageId_locale: { messageId: row.id, locale } },
          create: { messageId: row.id, locale, body },
          update: { body },
        });
      }),
    ]);
    return { complete, texts: Object.fromEntries(byLocale) };
  }

  onApplicationBootstrap(): void {
    const start = new Date();
    setTimeout(() => {
      this.translateMissed(start).catch((e) =>
        this.log.warn(`team_chat missed translations: ${e instanceof Error ? e.message : String(e)}`),
      );
    }, MISSED_START_DELAY_MS).unref();
  }

  /**
   * Messages of the days before that lack a language: the server was restarted before their
   * translation was there, or Claude could not be reached for long.
   */
  async translateMissed(before: Date): Promise<void> {
    const rows = await this.prisma.teamChatMessage.findMany({
      where: {
        deletedAt: null,
        body: { not: '' },
        createdAt: { gte: new Date(before.getTime() - MISSED_MAX_AGE_MS), lt: before },
        OR: SUPPORTED_LOCALES.map((locale) => ({ translations: { none: { locale } } })),
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: { id: true },
    });
    let failed = 0;
    for (const { id } of rows) {
      const { complete } = await this.translateMessage(id);
      if (!complete) failed += 1;
      if (failed >= 3) return;
    }
  }

  async listMentionables(query: string) {
    const q = query.trim().toLowerCase();
    const users = await this.prisma.user.findMany({
      where: {
        isActive: true,
        ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
      },
      select: {
        id: true,
        name: true,
        titlePrefix: true,
        chatTitlePrefix: true,
        avatarS3Key: true,
        role: true,
        permissionGrants: { select: { permission: true } },
        roleAssignments: {
          include: {
            role: { include: { permissions: { select: { permission: true } } } },
          },
        },
      },
      orderBy: { name: 'asc' },
      take: 50,
    });

    const eligible = users.filter((u) => this.userHasTeamChatRead(u)).slice(0, 20);
    const urls = await Promise.all(
      eligible.map(async (u) => {
        let avatarUrl: string | null = null;
        if (u.avatarS3Key) {
          try {
            avatarUrl = (await this.s3.presignGet(u.avatarS3Key)).url ?? null;
          } catch {
            avatarUrl = null;
          }
        }
        return {
          id: u.id,
          name: u.name,
          titlePrefix: resolveChatTitlePrefix(u),
          avatarUrl,
        };
      }),
    );
    return urls;
  }

  /** Active users who can read team chat, excluding the author. */
  async listChatReaders(excludeUserId: string): Promise<ChatReader[]> {
    const users = await this.prisma.user.findMany({
      where: { isActive: true, id: { not: excludeUserId } },
      include: chatPermissionInclude,
    });
    return users.filter((u) => this.userHasTeamChatRead(u));
  }

  private async validateMentionUserIds(mentionUserIds: string[]) {
    const unique = [...new Set(mentionUserIds.filter(Boolean))];
    if (unique.length === 0) return [];

    const users = await this.prisma.user.findMany({
      where: { id: { in: unique }, isActive: true },
      include: chatPermissionInclude,
    });

    const validIds: string[] = [];
    for (const u of users) {
      if (this.userHasTeamChatRead(u)) validIds.push(u.id);
    }
    if (validIds.length !== unique.length) {
      throw new BadRequestException('One or more mentioned users are invalid');
    }
    return validIds;
  }

  async presign(contentType: string) {
    const mime = (contentType || '').toLowerCase().split(';')[0]!.trim() || 'image/jpeg';
    if (!isAllowedTeamChatUploadMime(mime)) {
      throw new BadRequestException('Only image or video uploads are allowed');
    }
    const ext = mime.includes('png')
      ? 'png'
      : mime.includes('webp')
        ? 'webp'
        : mime.includes('webm')
          ? 'webm'
          : mime.includes('mp4')
            ? 'mp4'
            : 'jpg';
    const key = this.s3.buildTeamChatKey(ext);
    const { url } = await this.s3.presignPut(key, mime);
    return { uploadUrl: url, key };
  }

  async create(
    body: string,
    user: User,
    replyToId?: string,
    mentionUserIds: string[] = [],
    photoS3KeysInput: string[] = [],
    lang?: string,
  ) {
    const text = (body ?? '').trim();
    const photoKeys = [
      ...new Set(
        photoS3KeysInput
          .map((k) => k.trim())
          .filter((k) => k.length > 0),
      ),
    ].slice(0, TEAM_CHAT_MAX_PHOTOS_PER_MESSAGE);
    if (!text && photoKeys.length === 0) {
      throw new BadRequestException('Message body or photo required');
    }
    for (const key of photoKeys) {
      if (!key.startsWith('team-chat/')) {
        throw new BadRequestException('Invalid photo key');
      }
    }
    if (text.length > 2000) {
      throw new BadRequestException('Message too long');
    }

    const mentionPromise = this.validateMentionUserIds(mentionUserIds);
    if (replyToId) {
      const parent = await this.prisma.teamChatMessage.findUnique({
        where: { id: replyToId },
      });
      if (!parent || parent.deletedAt) throw new BadRequestException('Reply target not found');
    }
    const validMentionIds = await mentionPromise;

    const primaryKey = photoKeys[0] ?? null;
    const msg = await this.prisma.teamChatMessage.create({
      data: {
        body: text,
        photoS3Key: primaryKey,
        photoS3Keys: photoKeys,
        authorId: user.id,
        replyToId: replyToId ?? null,
        ...(validMentionIds.length > 0
          ? {
              mentions: {
                create: validMentionIds.map((userId) => ({ userId })),
              },
            }
          : {}),
      },
      include: messageInclude,
    });

    const row = msg as unknown as MessageRow;

    // Ask Claude immediately, at the same time as the media URLs.
    const translating = text ? this.translateMessage(row.id) : Promise.resolve({ complete: true, texts: {} });
    // Waited for below; until then a failure must not count as unhandled.
    translating.catch(() => undefined);

    const urls = await this.buildMediaUrlMap([row], { verifyPhotos: false });
    const targetLocale = resolveLocale(lang, user.preferredLocale);
    // Sender: instant HTTP reply with what they typed.
    const mapped = await this.mapMessage(row, user.id, urls, targetLocale, 'none');

    for (const photoKey of photoKeys) {
      void this.assertChatPhotoSafe(photoKey).catch((e) => {
        this.log.warn(
          `Unsafe chat photo ${photoKey}: ${e instanceof Error ? e.message : String(e)}`,
        );
        void this.prisma.teamChatMessage
          .findUnique({ where: { id: row.id }, select: { photoS3Keys: true } })
          .then(async (cur) => {
            if (!cur) return;
            const next = (cur.photoS3Keys ?? []).filter((k) => k !== photoKey);
            await this.prisma.teamChatMessage.update({
              where: { id: row.id },
              data: {
                photoS3Keys: next,
                photoS3Key: next[0] ?? null,
              },
            });
          })
          .catch(() => undefined);
      });
    }

    // 1) Broadcast original immediately so everyone sees the message live.
    const live = {
      ...mapped,
      // The message it answers goes out in all languages, everybody reads it in their own.
      replyTo: mapped.replyTo && {
        ...mapped.replyTo,
        body: mapped.replyTo.bodyTranslated ?? mapped.replyTo.body,
        bodyTranslated: null,
        translationsByLocale: mapped.replyTo.deleted ? {} : await this.storedTranslations(mapped.replyTo.id),
      },
    };
    try {
      this.realtime.emitTeamChatMessage({ ...live, translationsByLocale: {} });
    } catch (e) {
      this.log.warn(`team_chat broadcast failed: ${e instanceof Error ? e.message : String(e)}`);
    }

    // 2) When translations land, re-emit — clients swap to their UI language in place.
    // The notifications wait a moment for them too, so everybody gets the preview in their language.
    const translated = translating
      .then(async ({ texts }) => {
        if (Object.keys(texts).length > 0) await this.rebroadcastTranslated(live, texts);
        return texts;
      })
      .catch((e): Record<string, string> => {
        this.log.warn(`team_chat translations failed: ${e instanceof Error ? e.message : String(e)}`);
        return {};
      });
    const translationsReady = waitAtMost(TRANSLATION_WAIT_MS, translated, {});

    void Promise.all([this.listChatReaders(user.id), translationsReady])
      .then(async ([readers, translations]) => {
        // Deleted while it was being translated: nobody has to hear of it any more.
        const current = await this.prisma.teamChatMessage.findUnique({
          where: { id: row.id },
          select: { deletedAt: true },
        });
        if (!current || current.deletedAt) return;
        const album = await this.albumBefore(msg);
        if (album) return this.notifications.updateAlbum(album.id, [...album.mediaKeys, ...photoKeys]);

        const mentioned = new Set(
          validMentionIds.filter((id) => id !== user.id),
        );
        const { mentioned: mentionRecipients, others: broadcastRecipients } = splitChatRecipients(
          readers,
          mentioned,
        );
        const message: ChatMessageInfo = {
          id: row.id,
          authorId: user.id,
          authorName: user.name,
          authorAvatarKey: row.author.avatarS3Key,
          text: row.body,
          translations,
          mediaKeys: photoKeys,
        };

        let mentionedNames: string[] = [];
        if (mentioned.size > 0) {
          const mentionedUsers = await this.prisma.user.findMany({
            where: { id: { in: [...mentioned] } },
            select: { id: true, name: true },
          });
          const nameById = new Map(mentionedUsers.map((u) => [u.id, u.name]));
          mentionedNames = validMentionIds
            .filter((id) => id !== user.id)
            .map((id) => nameById.get(id))
            .filter((n): n is string => !!n);
        }

        const tasks: Promise<unknown>[] = [
          this.notifications.notifyTeamChatMention(message, mentionRecipients),
        ];

        if (mentionedNames.length > 0) {
          tasks.push(
            this.notifications.notifyTeamChatMentionOther(message, mentionedNames, broadcastRecipients),
          );
        } else {
          tasks.push(
            this.notifications.notifyTeamChatMessage(message, broadcastRecipients),
          );
        }

        await Promise.all(tasks);
      })
      .catch((e) => {
        this.log.warn(
          `team_chat notify failed: ${e instanceof Error ? e.message : String(e)}`,
        );
      });

    return mapped;
  }

  /** First message and media of the album that `msg` continues, or null when it stands on its own. */
  private async albumBefore(msg: Parameters<typeof albumPart>[0]) {
    let part = albumPart(msg);
    if (!part.mediaOnly) return null;
    const earlier = await this.prisma.teamChatMessage.findMany({
      where: { deletedAt: null, createdAt: { lt: msg.createdAt } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    let id = '';
    const mediaKeys: string[] = [];
    for (const row of earlier) {
      const before = albumPart(row);
      if (!isSameTeamChatAlbum(before, part)) break;
      id = row.id;
      mediaKeys.unshift(...messagePhotoKeys(row));
      part = before;
    }
    return id ? { id, mediaKeys } : null;
  }

  /** Sends a message again with its translations. They can come minutes after the message itself. */
  private async rebroadcastTranslated(live: { id: string }, translationsByLocale: Record<string, string>) {
    const current = await this.prisma.teamChatMessage.findUnique({
      where: { id: live.id },
      select: { deletedAt: true },
    });
    if (!current || current.deletedAt) return;
    this.realtime.emitTeamChatMessage({ ...live, translationsByLocale });
  }

  private async storedTranslations(messageId: string): Promise<Record<string, string>> {
    const rows = await this.prisma.teamChatMessageTranslation.findMany({
      where: { messageId },
      select: { locale: true, body: true },
    });
    return Object.fromEntries(rows.map((t) => [t.locale, t.body]));
  }

  async toggleReaction(messageId: string, emojiRaw: string, user: User, keep = false) {
    const emoji = normalizeEmoji(emojiRaw);
    const msg = await this.prisma.teamChatMessage.findFirst({
      where: { id: messageId, deletedAt: null },
    });
    if (!msg) throw new NotFoundException();

    const existing = await this.prisma.teamChatMessageReaction.findUnique({
      where: {
        messageId_userId_emoji: { messageId, userId: user.id, emoji },
      },
    });

    if (existing) {
      if (!keep) await this.prisma.teamChatMessageReaction.delete({ where: { id: existing.id } });
    } else {
      await this.prisma.teamChatMessageReaction.create({
        data: { messageId, userId: user.id, emoji },
      });
    }

    this.realtime.emitTeamChatReaction({ messageId });
    const reactions = await this.prisma.teamChatMessageReaction.findMany({
      where: { messageId },
      select: {
        userId: true,
        emoji: true,
        user: { select: userPublicSelect },
      },
    });
    const avatarKeys = new Set(
      reactions
        .map((r) => r.user.avatarS3Key)
        .filter((k): k is string => !!k),
    );
    const avatarEntries = await Promise.all(
      Array.from(avatarKeys).map(async (key) => {
        try {
          const { url } = await this.s3.presignGet(key);
          return [key, url ?? ''] as const;
        } catch {
          return [key, ''] as const;
        }
      }),
    );
    const avatarUrls = new Map(
      avatarEntries.filter((e): e is readonly [string, string] => !!e[1]),
    );
    return {
      messageId,
      reactions: this.summarizeReactions(reactions, user.id, avatarUrls),
    };
  }

  async softDelete(messageId: string, user: User) {
    const msg = await this.prisma.teamChatMessage.findFirst({
      where: { id: messageId, deletedAt: null },
    });
    if (!msg) throw new NotFoundException();

    await this.prisma.teamChatMessage.update({
      where: { id: messageId },
      data: { deletedAt: new Date(), deletedByUserId: user.id },
    });

    // Before the live event: it makes open bells load again.
    await this.notifications.removeForChatMessage(messageId);
    this.realtime.emitTeamChatDeleted({ messageId });
    return { messageId, deleted: true };
  }
}
