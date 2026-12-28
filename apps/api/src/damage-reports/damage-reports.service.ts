import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import {
  AssignmentStatus,
  Prisma,
  RoomDamageReportStatus,
  User,
  UserRole,
} from '@prisma/client';
import { userPublicSelect } from '../common/user-public.select';
import { waitAtMost } from '../common/wait-at-most';
import { PrismaService } from '../prisma/prisma.service';
import { S3Service } from '../storage/s3.service';
import { CreateDamageReportDto } from './dto/create-damage-report.dto';
import { UpdateDamageReportDto } from './dto/update-damage-report.dto';
import { EmmaService } from '../emma/emma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { sendSafely } from '../notifications/send-safely';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { TranslationService } from '../translation/translation.service';

/** How long a new report may wait for the translation before the technicians hear of it. */
const TRANSLATION_WAIT_MS = 5_000;

type NewReport = Parameters<NotificationsService['notifyDamageReported']>[0];

@Injectable()
export class DamageReportsService {
  private readonly log = new Logger(DamageReportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly realtime: RealtimeGateway,
    private readonly notifications: NotificationsService,
    private readonly translation: TranslationService,
    @Optional()
    @Inject(forwardRef(() => EmmaService))
    private readonly emma?: EmmaService,
  ) {}

  private async assertHousekeeperRoom(user: User, roomId: string) {
    if (user.role === UserRole.SUPERVISOR || user.role === UserRole.ADMIN) return;
    if (user.role !== UserRole.HOUSEKEEPER) throw new ForbiddenException();
    const a = await this.prisma.roomAssignment.findFirst({
      where: {
        roomId,
        housekeeperUserId: user.id,
        status: AssignmentStatus.ACTIVE,
      },
    });
    if (!a) throw new ForbiddenException('Not assigned to this room');
  }

  async presign(user: User, roomId: string, contentType: string) {
    if (user.role === UserRole.HOUSEKEEPER) {
      await this.assertHousekeeperRoom(user, roomId);
    }
    const mime = contentType || 'image/jpeg';
    const ext = mime.includes('png') ? 'png' : 'jpg';
    const key = this.s3.buildDamageReportKey(ext);
    const { url } = await this.s3.presignPut(key, mime);
    return { uploadUrl: url, key };
  }

  async list(query: { status?: string; q?: string; roomId?: string }) {
    const where: Prisma.RoomDamageReportWhereInput = {};
    if (query.status === 'OPEN') {
      where.status = {
        in: [RoomDamageReportStatus.REPORTED, RoomDamageReportStatus.ACKNOWLEDGED],
      };
    } else if (query.status) {
      if (!Object.values(RoomDamageReportStatus).includes(query.status as RoomDamageReportStatus)) {
        throw new BadRequestException('Invalid status');
      }
      where.status = query.status as RoomDamageReportStatus;
    }
    if (query.roomId) where.roomId = query.roomId;
    if (query.q) {
      where.description = { contains: query.q, mode: 'insensitive' };
    }
    const rows = await this.prisma.roomDamageReport.findMany({
      where,
      include: {
        room: { select: { id: true, roomNumber: true } },
        reportedBy: { select: userPublicSelect },
      },
      orderBy: { reportedAt: 'desc' },
    });
    return Promise.all(
      rows.map(async (r) => ({
        ...r,
        photoUrl: r.photoS3Key ? (await this.s3.presignGet(r.photoS3Key)).url : null,
      })),
    );
  }

  async create(dto: CreateDamageReportDto, user: User) {
    if (
      user.role !== UserRole.HOUSEKEEPER &&
      user.role !== UserRole.SUPERVISOR &&
      user.role !== UserRole.ADMIN &&
      user.role !== UserRole.RECEPTION
    ) {
      throw new ForbiddenException();
    }
    if (user.role === UserRole.HOUSEKEEPER) {
      await this.assertHousekeeperRoom(user, dto.roomId);
    }
    const row = await this.prisma.roomDamageReport.create({
      data: {
        roomId: dto.roomId,
        damageType: dto.damageType,
        description: dto.description.trim(),
        photoS3Key: dto.photoS3Key?.trim() || null,
        reportedByUserId: user.id,
      },
      include: {
        room: { select: { id: true, roomNumber: true } },
        reportedBy: { select: userPublicSelect },
      },
    });
    this.realtime.emitDamageReport('damage_report.created', row);
    // Whoever reports the damage does not wait for the translation.
    void sendSafely(this.log, `damage report ${row.id}`, () => this.announce(row));
    this.emma?.scheduleRoomStatusSync('damageReports.create');
    return row;
  }

  /** Tells the technicians about a new report, each of them in their language. */
  async announce(report: NewReport) {
    const translations = await waitAtMost(TRANSLATION_WAIT_MS, this.translateDescription(report), {});
    return this.notifications.notifyDamageReported(report, translations);
  }

  /** Stores the description in the other languages. Never rejects: without a translation people read it as written. */
  private async translateDescription({ id, description }: NewReport): Promise<Record<string, string>> {
    try {
      const { byLocale } = await this.translation.translateChatBodyToAllLocales(description, []);
      const descriptionTranslations = Object.fromEntries(byLocale);
      if (byLocale.size > 0) {
        await this.prisma.roomDamageReport.update({ where: { id }, data: { descriptionTranslations } });
        // The chat shows the report already, with the description as it was written.
        this.realtime.emitDamageReport('damage_report.updated', { id });
      }
      return descriptionTranslations;
    } catch (e) {
      this.log.warn(`Damage report ${id} not translated: ${e instanceof Error ? e.message : String(e)}`);
      return {};
    }
  }

  async update(id: string, dto: UpdateDamageReportDto) {
    const row = await this.prisma.roomDamageReport.findUnique({ where: { id } });
    if (!row) throw new NotFoundException();
    if (dto.status === undefined) {
      throw new BadRequestException('No fields to update');
    }
    const updated = await this.prisma.roomDamageReport.update({
      where: { id },
      data: { status: dto.status },
      include: {
        room: { select: { id: true, roomNumber: true } },
        reportedBy: { select: userPublicSelect },
      },
    });
    this.realtime.emitDamageReport('damage_report.updated', updated);
    this.emma?.scheduleRoomStatusSync('damageReports.update');
    return updated;
  }
}
