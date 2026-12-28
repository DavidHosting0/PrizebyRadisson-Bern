import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, User, UserRole } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { sendSafely } from '../notifications/send-safely';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { TeamChatService } from './team-chat.service';
import { CreateTeamChatAnnouncementDto } from './dto/team-chat-announcement.dto';

const MIN_DURATION_MS = 5 * 60 * 1000;
const MAX_DURATION_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_POLL_OPTIONS = 6;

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

export type TeamChatAnnouncementDto = {
  id: string;
  title: string;
  body: string;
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
export class TeamChatAnnouncementsService {
  private readonly log = new Logger(TeamChatAnnouncementsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly teamChat: TeamChatService,
    private readonly notifications: NotificationsService,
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
    return {
      id: row.id,
      title: row.title,
      body: row.body,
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
            options: row.options.map((o) => ({
              id: o.id,
              label: o.label,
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
    this.broadcast(row.id);
    await sendSafely(this.log, `announcement ${row.id}`, async () => {
      const readers = await this.teamChat.listChatReaders(user.id);
      await this.notifications.notifyAnnouncement(row, user.name, readers.map((r) => r.id));
    });
    return this.toDto(row, user);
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
