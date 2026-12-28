import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import {
  ChecklistTaskStatus,
  Prisma,
  ServiceRequestPriority,
  ServiceRequestStatus,
  User,
  UserRole,
} from '@prisma/client';
import { userPublicSelect } from '../common/user-public.select';
import { PrismaService } from '../prisma/prisma.service';
import { RoomsService } from '../rooms/rooms.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CreateServiceRequestDto } from './dto/create-service-request.dto';
import { EmmaService } from '../emma/emma.service';
import { NotificationsService } from '../notifications/notifications.service';

/** How long an urgent request may wait before the supervisors are reminded. */
export const URGENT_REMINDER_AFTER_MS = 5 * 60_000;

const UNCLAIMED_URGENT = {
  priority: ServiceRequestPriority.URGENT,
  status: { in: [ServiceRequestStatus.OPEN, ServiceRequestStatus.CREATED] },
  urgentReminderAt: null,
} satisfies Prisma.ServiceRequestWhereInput;

@Injectable()
export class ServiceRequestsService {
  private readonly log = new Logger(ServiceRequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rooms: RoomsService,
    private readonly realtime: RealtimeGateway,
    private readonly notifications: NotificationsService,
    @Optional()
    @Inject(forwardRef(() => EmmaService))
    private readonly emma?: EmmaService,
  ) {}

  async list(query: {
    status?: ServiceRequestStatus;
    roomId?: string;
    priority?: ServiceRequestPriority;
  }) {
    return this.prisma.serviceRequest.findMany({
      where: {
        status: query.status,
        roomId: query.roomId,
        priority: query.priority,
      },
      include: {
        room: { select: { id: true, roomNumber: true } },
        type: true,
        createdBy: { select: userPublicSelect },
        claimedBy: { select: userPublicSelect },
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async create(dto: CreateServiceRequestDto, user: User) {
    await this.rooms.ensureChecklistState(dto.roomId);
    const req = await this.prisma.$transaction(async (tx) => {
      const created = await tx.serviceRequest.create({
        data: {
          roomId: dto.roomId,
          typeId: dto.typeId,
          priority: dto.priority,
          description: dto.description,
          status: ServiceRequestStatus.OPEN,
          createdByUserId: user.id,
          urgentSince: dto.priority === ServiceRequestPriority.URGENT ? new Date() : null,
        },
        include: {
          room: { select: { id: true, roomNumber: true } },
          type: true,
        },
      });

      const type = await tx.serviceRequestType.findUnique({ where: { id: dto.typeId } });
      if (type?.mapsToChecklistTaskCode) {
        const state = await tx.roomChecklistState.findUnique({ where: { roomId: dto.roomId } });
        if (state) {
          const task = await tx.roomChecklistTask.findFirst({
            where: {
              stateId: state.id,
              templateTask: { code: type.mapsToChecklistTaskCode },
            },
          });
          if (task) {
            await tx.roomChecklistTask.update({
              where: { id: task.id },
              data: {
                status: ChecklistTaskStatus.NOT_STARTED,
                updatedByUserId: user.id,
              },
            });
          }
        }
      }
      return created;
    });

    const room = await this.rooms.findOne(dto.roomId);
    this.realtime.emitRoomStatus(room);
    this.realtime.emitServiceRequest('service_request.created', req);
    await this.tellHousekeeping(`request ${req.id}`, () =>
      this.notifications.notifyServiceRequestCreated(req, user.id),
    );
    this.emma?.scheduleRoomStatusSync('serviceRequests.create');
    return req;
  }

  async claim(id: string, user: User) {
    if (user.role !== UserRole.HOUSEKEEPER && user.role !== UserRole.SUPERVISOR) {
      throw new ForbiddenException();
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const n = await tx.serviceRequest.updateMany({
        where: {
          id,
          status: { in: [ServiceRequestStatus.OPEN, ServiceRequestStatus.CREATED] },
        },
        data: {
          status: ServiceRequestStatus.CLAIMED,
          claimedByUserId: user.id,
          claimedAt: new Date(),
        },
      });
      if (n.count !== 1) {
        throw new ConflictException('Request already claimed or not open');
      }
      return tx.serviceRequest.findUniqueOrThrow({
        where: { id },
        include: {
          room: { select: { id: true, roomNumber: true } },
          type: true,
          claimedBy: { select: userPublicSelect },
        },
      });
    });
    this.realtime.emitServiceRequest('service_request.claimed', updated);
    return updated;
  }

  async patchRequest(
    id: string,
    user: User,
    dto: { status?: ServiceRequestStatus; priority?: ServiceRequestPriority },
  ) {
    const row = await this.prisma.serviceRequest.findUnique({ where: { id } });
    if (!row) throw new NotFoundException();

    if (dto.priority != null) {
      if (
        user.role !== UserRole.RECEPTION &&
        user.role !== UserRole.SUPERVISOR &&
        user.role !== UserRole.ADMIN
      ) {
        throw new ForbiddenException();
      }
    }

    if (dto.status != null) {
      return this.updateStatus(id, user, dto.status, dto.priority);
    }

    const updated = await this.prisma.serviceRequest.update({
      where: { id },
      data: this.priorityChange(row, dto.priority),
      include: {
        room: { select: { id: true, roomNumber: true } },
        type: true,
        claimedBy: { select: userPublicSelect },
      },
    });
    this.realtime.emitServiceRequest('service_request.updated', updated);
    return updated;
  }

  async updateStatus(
    id: string,
    user: User,
    status: ServiceRequestStatus,
    priority?: ServiceRequestPriority,
  ) {
    const row = await this.prisma.serviceRequest.findUnique({ where: { id } });
    if (!row) throw new NotFoundException();

    const isSupervisorOrAdmin =
      user.role === UserRole.SUPERVISOR || user.role === UserRole.ADMIN;
    const isHkOrSupervisor =
      user.role === UserRole.HOUSEKEEPER || user.role === UserRole.SUPERVISOR;

    // Legacy UI status — treat as open queue.
    if (status === ServiceRequestStatus.CREATED) {
      status = ServiceRequestStatus.OPEN;
    }

    if (status === ServiceRequestStatus.CLAIMED) {
      if (!isHkOrSupervisor && !isSupervisorOrAdmin) {
        throw new ForbiddenException();
      }
      if (!row.claimedByUserId && !isHkOrSupervisor && !isSupervisorOrAdmin) {
        throw new ForbiddenException('Claim the request before setting claimed');
      }
    }

    if (status === ServiceRequestStatus.IN_PROGRESS) {
      if (row.claimedByUserId !== user.id && !isSupervisorOrAdmin) {
        throw new ForbiddenException();
      }
    }
    if (status === ServiceRequestStatus.RESOLVED) {
      if (row.claimedByUserId !== user.id && !isSupervisorOrAdmin) {
        throw new ForbiddenException();
      }
    }

    const claimNow =
      status === ServiceRequestStatus.CLAIMED &&
      !row.claimedByUserId &&
      (isHkOrSupervisor || isSupervisorOrAdmin);

    const updated = await this.prisma.serviceRequest.update({
      where: { id },
      data: {
        status,
        ...this.priorityChange(row, priority),
        ...(claimNow
          ? { claimedByUserId: user.id, claimedAt: new Date() }
          : {}),
        resolvedAt: status === ServiceRequestStatus.RESOLVED ? new Date() : undefined,
      },
      include: {
        room: { select: { id: true, roomNumber: true } },
        type: true,
        claimedBy: { select: userPublicSelect },
      },
    });
    if (status === ServiceRequestStatus.RESOLVED) {
      this.realtime.emitServiceRequest('service_request.resolved', updated);
    } else if (claimNow) {
      this.realtime.emitServiceRequest('service_request.claimed', updated);
    } else {
      this.realtime.emitServiceRequest('service_request.updated', updated);
    }
    this.emma?.scheduleRoomStatusSync('serviceRequests.updateStatus');
    return updated;
  }

  async cancel(id: string, user: User) {
    if (user.role !== UserRole.RECEPTION && user.role !== UserRole.SUPERVISOR && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException();
    }
    const before = await this.prisma.serviceRequest.findUnique({
      where: { id },
      include: { room: { select: { roomNumber: true } }, type: { select: { label: true } } },
    });
    if (!before) throw new NotFoundException();
    const updated = await this.prisma.serviceRequest.update({
      where: { id },
      data: { status: ServiceRequestStatus.CANCELLED },
    });
    // The lists on the phones drop the request at once.
    this.realtime.emitServiceRequest('service_request.updated', updated);
    const claimedBy = before.claimedByUserId;
    const inWork: ServiceRequestStatus[] = [ServiceRequestStatus.CLAIMED, ServiceRequestStatus.IN_PROGRESS];
    if (claimedBy && claimedBy !== user.id && inWork.includes(before.status)) {
      await this.tellHousekeeping(`cancelled request ${id}`, () =>
        this.notifications.notifyServiceRequestCancelled(before, claimedBy),
      );
    }
    this.emma?.scheduleRoomStatusSync('serviceRequests.cancel');
    return updated;
  }

  /**
   * Reminds the supervisors of urgent requests nobody has claimed for some minutes.
   * Once per escalation; called every half minute.
   */
  async remindUnclaimedUrgent(now = new Date()): Promise<number> {
    const waiting = await this.prisma.serviceRequest.findMany({
      where: {
        ...UNCLAIMED_URGENT,
        urgentSince: { lte: new Date(now.getTime() - URGENT_REMINDER_AFTER_MS) },
      },
      include: { room: { select: { roomNumber: true } }, type: { select: { label: true } } },
    });
    let reminded = 0;
    for (const req of waiting) {
      // Checked again while marking: somebody may have claimed it in this second.
      const marked = await this.prisma.serviceRequest.updateMany({
        where: { id: req.id, ...UNCLAIMED_URGENT },
        data: { urgentReminderAt: now },
      });
      if (marked.count === 0) continue;
      reminded++;
      const minutes = Math.floor((now.getTime() - req.urgentSince!.getTime()) / 60_000);
      await this.tellHousekeeping(`reminder for request ${req.id}`, () =>
        this.notifications.notifyServiceRequestUrgentOpen(req, minutes),
      );
    }
    return reminded;
  }

  /** The time of waiting starts when a request becomes urgent, also by "Escalate" later on. */
  private priorityChange(
    row: { priority: ServiceRequestPriority },
    priority?: ServiceRequestPriority,
  ): Prisma.ServiceRequestUncheckedUpdateInput {
    if (priority === undefined) return {};
    if (priority === row.priority) return { priority };
    return {
      priority,
      urgentSince: priority === ServiceRequestPriority.URGENT ? new Date() : null,
      urgentReminderAt: null,
    };
  }

  /** The request itself is saved already, so a problem with the messages must not look like an error. */
  private async tellHousekeeping(what: string, send: () => Promise<unknown>) {
    try {
      await send();
    } catch (e) {
      this.log.error(`Notification failed for ${what}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  types() {
    return this.prisma.serviceRequestType.findMany({
      where: {
        code: {
          in: ['pillows', 'blanket', 'towels', 'room_cleaning', 'other'],
        },
      },
      orderBy: { label: 'asc' },
    });
  }
}
