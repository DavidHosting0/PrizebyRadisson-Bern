import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Prisma, User, UserRole } from '@prisma/client';
import { resolveLocale, SUPPORTED_LOCALES, type SupportedLocale } from '@housekeeping/shared';
import { waitAtMost } from '../common/wait-at-most';
import { NotificationsService } from '../notifications/notifications.service';
import { sendSafely } from '../notifications/send-safely';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import type { AnnouncementText } from '../translation/announcement-prompt';
import { TranslationService } from '../translation/translation.service';
import { MISSED_START_DELAY_MS, TeamChatService } from './team-chat.service';
import { CreateTeamChatAnnouncementDto } from './dto/team-chat-announcement.dto';

const MIN_DURATION_MS = 5 * 60 * 1000;
const MAX_DURATION_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_POLL_OPTIONS = 6;

/**
 * How long the big window and the notifications wait for the translation. Longer than for a chat
 * message: a push cannot be changed any more once it is on a phone.
 */
const TRANSLATION_WAIT_MS = 30_000;

const announcementInclude = {
  author: { select: { id: true, name: true } },
  options: {
    orderBy: { position: 'asc' },
    include: { votes: { select: { userId: true, user: { select: { name: true } } } } },
  },
} satisfies Prisma.TeamChatAnnouncementInclude;

type AnnouncementRow = Prisma.TeamChatAnnouncementGetPayload<{
  include: typeof announcementInclude & { seenBy: { select: { userId: true } } };
}>;

type Translations = Partial<Record<SupportedLocale, AnnouncementText>>;

const asWritten = (row: { title: string; body: string; options: { label: string }[] }): AnnouncementText => ({
  title: row.title,
  body: row.body,
  answers: row.options.map((o) => o.label),
});

const readsTheSame = (a: AnnouncementText, b: AnnouncementText) =>
  a.title === b.title && a.body === b.body && a.answers.every((answer, i) => answer === b.answers[i]);

const isComplete = (row: { translations: Prisma.JsonValue }) =>
  SUPPORTED_LOCALES.every((locale) => (row.translations as Translations | null)?.[locale]);

export type TeamChatAnnouncementDto = {
  id: string;
  /** All texts are in the language of the reader. */
  title: string;
  body: string;
  /** The texts as the author wrote them, when they were translated for the reader. */
  original: AnnouncementText | null;
  createdAt: Date;
  expiresAt: Date;
  author: { id: string; name: string };
  /** The user closed the popup already (or wrote the announcement). */
  seen: boolean;
  poll: {
    multiple: boolean;
    totalVoters: number;
    myOptionIds: string[];
    /** `voters` (names) only for admins. */
    options: { id: string; label: string; votes: number; voters?: string[] }[];
  } | null;
};

@Injectable()
export class TeamChatAnnouncementsService implements OnApplicationBootstrap {
  private readonly log = new Logger(TeamChatAnnouncementsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly teamChat: TeamChatService,
    private readonly notifications: NotificationsService,
    private readonly translation: TranslationService,
  ) {}

  private activeWhere(): Prisma.TeamChatAnnouncementWhereInput {
    return { endedAt: null, expiresAt: { gt: new Date() } };
  }

  private requireAdmin(user: User) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can manage announcements');
    }
  }

  private async findActive(id: string, user: User): Promise<AnnouncementRow> {
    const row = await this.prisma.teamChatAnnouncement.findFirst({
      where: { id, ...this.activeWhere() },
      include: { ...announcementInclude, seenBy: { where: { userId: user.id }, select: { userId: true } } },
    });
    if (!row) throw new NotFoundException('Announcement not found or no longer active');
    return row;
  }

  private toDto(row: AnnouncementRow, user: User): TeamChatAnnouncementDto {
    const isAdmin = user.role === UserRole.ADMIN;
    const voters = new Set<string>();
    for (const o of row.options) for (const v of o.votes) voters.add(v.userId);
    const original = asWritten(row);
    // Authors read their own words.
    const text =
      (row.authorId !== user.id && (row.translations as Translations | null)?.[resolveLocale(user.preferredLocale)]) ||
      original;
    return {
      id: row.id,
      title: text.title,
      body: text.body,
      original: readsTheSame(text, original) ? null : original,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      author: row.author,
      seen: row.seenBy.length > 0 || row.authorId === user.id,
      poll: row.options.length
        ? {
            multiple: row.pollMultiple,
            totalVoters: voters.size,
            myOptionIds: row.options
              .filter((o) => o.votes.some((v) => v.userId === user.id))
              .map((o) => o.id),
            options: row.options.map((o, i) => ({
              id: o.id,
              label: text.answers[i] ?? o.label,
              votes: o.votes.length,
              ...(isAdmin ? { voters: o.votes.map((v) => v.user.name) } : {}),
            })),
          }
        : null,
    };
  }

  private broadcast(id: string) {
    // Only the id: clients refetch with their own permissions.
    this.realtime.emitTeamChatAnnouncement({ id });
  }

  async listActive(user: User): Promise<TeamChatAnnouncementDto[]> {
    const rows = await this.prisma.teamChatAnnouncement.findMany({
      where: this.activeWhere(),
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: { ...announcementInclude, seenBy: { where: { userId: user.id }, select: { userId: true } } },
    });
    return rows.map((r) => this.toDto(r, user));
  }

  async create(dto: CreateTeamChatAnnouncementDto, user: User): Promise<TeamChatAnnouncementDto> {
    this.requireAdmin(user);
    const title = dto.title.trim();
    if (!title) throw new BadRequestException('Title is required');
    const body = (dto.body ?? '').trim();

    const expiresAt = new Date(dto.expiresAt);
    const lead = expiresAt.getTime() - Date.now();
    if (!Number.isFinite(lead) || lead < MIN_DURATION_MS) {
      throw new BadRequestException('End time must be at least 5 minutes from now');
    }
    if (lead > MAX_DURATION_MS) {
      throw new BadRequestException('End time can be at most 90 days from now');
    }

    const options: string[] = [];
    for (const raw of dto.pollOptions ?? []) {
      const label = raw.trim();
      if (label && !options.some((o) => o.toLowerCase() === label.toLowerCase())) options.push(label);
    }
    if (options.length === 1) throw new BadRequestException('A poll needs at least 2 answers');
    if (options.length > MAX_POLL_OPTIONS) throw new BadRequestException('At most 6 answers');

    const row = await this.prisma.teamChatAnnouncement.create({
      data: {
        title,
        body,
        expiresAt,
        authorId: user.id,
        pollMultiple: options.length > 0 && !!dto.pollMultiple,
        options: { create: options.map((label, position) => ({ label, position })) },
        // The author does not need the popup.
        seenBy: { create: { userId: user.id } },
      },
      include: { ...announcementInclude, seenBy: { where: { userId: user.id }, select: { userId: true } } },
    });
    void sendSafely(this.log, `announcement ${row.id}`, () => this.announce(row, user.name));
    return this.toDto(row, user);
  }

  /** Tells everybody else, each in their language. The author does not wait for it. */
  private async announce(row: AnnouncementRow, authorName: string) {
    const translating = this.translate(row);
    const translations = await waitAtMost<Translations | null>(TRANSLATION_WAIT_MS, translating, null);
    if (!translations) {
      void sendSafely(this.log, `translated announcement ${row.id}`, async () => {
        await translating;
        this.broadcast(row.id);
      });
    }

    const current = await this.prisma.teamChatAnnouncement.findFirst({
      where: { id: row.id, ...this.activeWhere() },
      select: { seenBy: { select: { userId: true } } },
    });
    // Ended while it was being translated: nobody has to hear of it any more.
    if (!current) return;
    this.broadcast(row.id);
    const readers = await this.teamChat.listChatReaders(row.authorId);
    const seen = new Set(current.seenBy.map((s) => s.userId));
    await this.notifications.notifyAnnouncement(
      { ...row, translations: translations ?? {} },
      authorName,
      readers.map((r) => r.id).filter((id) => !seen.has(id)),
    );
  }

  /**
   * Stores an announcement in every language of the app; the ones in which it reads the same get
   * it as it was written, so that a missing one means "not done yet". Never rejects.
   */
  private async translate(row: {
    id: string;
    title: string;
    body: string;
    options: { label: string }[];
  }): Promise<Translations> {
    try {
      const original = asWritten(row);
      const { byLocale, complete } = await this.translation.translateAnnouncement(original);
      const done = complete ? SUPPORTED_LOCALES : [...byLocale.keys()];
      const translations: Translations = Object.fromEntries(done.map((l) => [l, byLocale.get(l) ?? original]));
      await this.prisma.teamChatAnnouncement.update({ where: { id: row.id }, data: { translations } });
      return translations;
    } catch (e) {
      this.log.warn(`Announcement ${row.id} not translated: ${e instanceof Error ? e.message : String(e)}`);
      return {};
    }
  }

  onApplicationBootstrap(): void {
    const start = new Date();
    setTimeout(() => {
      this.translateMissed(start).catch((e) =>
        this.log.warn(`Missed announcements: ${e instanceof Error ? e.message : String(e)}`),
      );
    }, MISSED_START_DELAY_MS).unref();
  }

  /** Announcements still shown that lack a language, also those from before there were translations. */
  async translateMissed(before: Date): Promise<void> {
    const rows = await this.prisma.teamChatAnnouncement.findMany({
      where: { ...this.activeWhere(), createdAt: { lt: before } },
      orderBy: { createdAt: 'desc' },
      include: { options: { orderBy: { position: 'asc' }, select: { label: true } } },
    });
    for (const row of rows) {
      if (isComplete(row)) continue;
      const translations = await this.translate(row);
      if (Object.keys(translations).length > 0) this.broadcast(row.id);
    }
  }

  async vote(id: string, optionIds: string[], user: User): Promise<TeamChatAnnouncementDto> {
    const row = await this.findActive(id, user);
    if (!row.options.length) throw new BadRequestException('This announcement has no poll');
    const allowed = new Set(row.options.map((o) => o.id));
    const chosen = [...new Set(optionIds)].filter((o) => allowed.has(o));
    if (chosen.length !== new Set(optionIds).size) throw new BadRequestException('Unknown answer');
    if (!row.pollMultiple && chosen.length > 1) {
      throw new BadRequestException('Only one answer allowed');
    }

    await this.prisma.$transaction([
      this.prisma.teamChatAnnouncementVote.deleteMany({ where: { announcementId: id, userId: user.id } }),
      this.prisma.teamChatAnnouncementVote.createMany({
        data: chosen.map((optionId) => ({ announcementId: id, optionId, userId: user.id })),
      }),
    ]);
    this.broadcast(id);
    return this.toDto(await this.findActive(id, user), user);
  }

  async dismiss(id: string, user: User): Promise<{ ok: true }> {
    await this.findActive(id, user);
    await this.prisma.teamChatAnnouncementSeen.upsert({
      where: { announcementId_userId: { announcementId: id, userId: user.id } },
      create: { announcementId: id, userId: user.id },
      update: {},
    });
    await this.notifications.markAnnouncementRead(id, user.id);
    // The user's other devices hide the popup too.
    this.realtime.emitToUser(user.id, 'team_chat.announcement', { id });
    return { ok: true };
  }

  async end(id: string, user: User): Promise<{ ok: true }> {
    this.requireAdmin(user);
    await this.findActive(id, user);
    await this.prisma.teamChatAnnouncement.update({ where: { id }, data: { endedAt: new Date() } });
    await this.notifications.removeForAnnouncement(id);
    this.broadcast(id);
    return { ok: true };
  }
}
