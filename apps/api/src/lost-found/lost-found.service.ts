import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AssignmentStatus, LostFoundStatus, Prisma, User, UserRole } from '@prisma/client';
import { userPublicSelect } from '../common/user-public.select';
import { NotificationsService } from '../notifications/notifications.service';
import { sendSafely } from '../notifications/send-safely';
import { PrismaService } from '../prisma/prisma.service';
import { S3Service } from '../storage/s3.service';
import { CreateLostFoundDto } from './dto/create-lost-found.dto';
import { UpdateLostFoundDto } from './dto/update-lost-found.dto';

@Injectable()
export class LostFoundService {
  private readonly log = new Logger(LostFoundService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly notifications: NotificationsService,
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

  async presign(user: User, roomId: string | undefined, contentType: string) {
    if (user.role === UserRole.HOUSEKEEPER) {
      if (!roomId) throw new BadRequestException('roomId is required');
      await this.assertHousekeeperRoom(user, roomId);
    }
    const mime = contentType || 'image/jpeg';
    const ext = mime.includes('png') ? 'png' : 'jpg';
    const key = this.s3.buildLostFoundKey(ext);
    const { url } = await this.s3.presignPut(key, mime);
    return { uploadUrl: url, key };
  }

  async list(query: { status?: LostFoundStatus; q?: string; roomId?: string }) {
    const where: Prisma.LostFoundItemWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.roomId) where.roomId = query.roomId;
    if (query.q) {
      where.description = { contains: query.q, mode: 'insensitive' };
    }
    const rows = await this.prisma.lostFoundItem.findMany({
      where,
      include: {
        room: { select: { id: true, roomNumber: true } },
        reportedBy: { select: userPublicSelect },
      },
      orderBy: { createdAt: 'desc' },
    });
    return Promise.all(
      rows.map(async (item) => {
        let photoUrl: string | null = null;
        if (item.photoS3Key) {
          try {
            photoUrl = (await this.s3.presignGet(item.photoS3Key)).url;
          } catch {
            photoUrl = null;
          }
        }
        return { ...item, photoUrl };
      }),
    );
  }

  async create(dto: CreateLostFoundDto, user: User) {
    if (
      user.role !== UserRole.HOUSEKEEPER &&
      user.role !== UserRole.SUPERVISOR &&
      user.role !== UserRole.ADMIN &&
      user.role !== UserRole.RECEPTION
    ) {
      throw new ForbiddenException();
    }
    if (user.role === UserRole.HOUSEKEEPER && dto.roomId) {
      await this.assertHousekeeperRoom(user, dto.roomId);
    }
    const status = dto.status ?? LostFoundStatus.FOUND;
    const item = await this.prisma.lostFoundItem.create({
      data: {
        roomId: dto.roomId ?? undefined,
        description: dto.description,
        photoS3Key: dto.photoS3Key,
        status,
        foundAt: new Date(),
        storedAt: status === LostFoundStatus.STORED ? new Date() : null,
        storedLocation: dto.storedLocation ?? null,
        reportedByUserId: user.id,
      },
      include: {
        room: { select: { id: true, roomNumber: true } },
      },
    });
    // Reception has nothing to do for its own entries, nor for items that are in a box already.
    if (status === LostFoundStatus.FOUND && user.role !== UserRole.RECEPTION) {
      await sendSafely(this.log, `found item ${item.id}`, () => this.notifications.notifyItemFound(item));
    }
    return item;
  }

  async update(id: string, dto: UpdateLostFoundDto, user: User) {
    if (user.role !== UserRole.RECEPTION && user.role !== UserRole.SUPERVISOR && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException();
    }
    const row = await this.prisma.lostFoundItem.findUnique({ where: { id } });
    if (!row) throw new NotFoundException();
    return this.prisma.lostFoundItem.update({
      where: { id },
      data: {
        status: dto.status,
        storedAt:
          dto.status == null
            ? undefined
            : dto.status === LostFoundStatus.FOUND
              ? null
              : dto.status === LostFoundStatus.STORED
                ? row.storedAt ?? new Date()
                : row.storedAt,
        storedLocation: dto.storedLocation,
        guestContactedAt:
          dto.guestContacted === undefined
            ? undefined
            : dto.guestContacted
              ? row.guestContactedAt ?? new Date()
              : null,
        claimedByGuestInfo: dto.claimedByGuestInfo === undefined ? undefined : (dto.claimedByGuestInfo as object),
      },
      include: {
        room: { select: { id: true, roomNumber: true } },
      },
    });
  }
}
