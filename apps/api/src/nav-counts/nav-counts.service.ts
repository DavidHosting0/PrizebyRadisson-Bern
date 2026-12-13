import { Injectable } from '@nestjs/common';
import {
  AssignmentStatus,
  BreakfastWishStatus,
  GuestComplaintStatus,
  PermissionCode,
  PuzzelTicketStatus,
  RoomDamageReportStatus,
  ServiceRequestPriority,
  ServiceRequestStatus,
  UserRole,
} from '@prisma/client';
import {
  DerivedRoomStatus,
  hotelTodayIso,
  type NavCountsDto,
  type NavRoomStatusCounts,
} from '@housekeeping/shared';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { dateOnlyFromIso as dateOnlyFromPlanIso } from '../assignments/assignment-balancer';
import { readEmmaMetadata } from '../emma/emma-room-status-sync';
import { EMMA_DEFAULT_HOTEL_ID } from '../emma/emma-odata-client';
import { PrismaService } from '../prisma/prisma.service';
import { maySwitchHotel, visibleTeams } from '../puzzle/puzzel-hotels';
import { readPuzzelConfig } from '../puzzle/puzzel-sync-logic';
import { dateOnlyFromIso, todayIsoDate } from '../reservations/reservation-sensitive';
import { RoomStatusService } from '../rooms/room-status.service';

const OPEN_REQUEST_STATUSES: ServiceRequestStatus[] = [
  ServiceRequestStatus.CREATED,
  ServiceRequestStatus.OPEN,
  ServiceRequestStatus.CLAIMED,
  ServiceRequestStatus.IN_PROGRESS,
];

const OPEN_DAMAGE_STATUSES: RoomDamageReportStatus[] = [
  RoomDamageReportStatus.REPORTED,
  RoomDamageReportStatus.ACKNOWLEDGED,
];

type RoomNumbers = { rooms: NavRoomStatusCounts; unassigned: number | null };

@Injectable()
export class NavCountsService {
  private readonly puzzelHomeTeam = readPuzzelConfig().defaultTeamName;

  constructor(
    private readonly prisma: PrismaService,
    private readonly roomStatus: RoomStatusService,
  ) {}

  /** Counts for the reception and supervisor sidebars; only for pages the user may read. */
  async forUser(user: AuthenticatedUser): Promise<NavCountsDto> {
    const can = (code: PermissionCode) =>
      user.role === UserRole.ADMIN || (user.effectivePermissions ?? []).includes(code);
    const when = <T>(allowed: boolean, run: () => Promise<T>) =>
      allowed ? run() : Promise.resolve(null);

    const canRequests = can(PermissionCode.SERVICE_REQUEST_READ);
    const canRooms = can(PermissionCode.ROOMS_READ);
    const canAssignments = can(PermissionCode.ASSIGNMENT_READ);
    const today = dateOnlyFromIso(todayIsoDate());

    const [
      serviceRequestsOpen,
      serviceRequestsUrgent,
      damageReportsOpen,
      complaintsOpen,
      breakfastWishesOpenToday,
      loansActive,
      puzzelOpen,
      roomNumbers,
    ] = await Promise.all([
      when(canRequests, () =>
        this.prisma.serviceRequest.count({ where: { status: { in: OPEN_REQUEST_STATUSES } } }),
      ),
      when(canRequests, () =>
        this.prisma.serviceRequest.count({
          where: { status: { in: OPEN_REQUEST_STATUSES }, priority: ServiceRequestPriority.URGENT },
        }),
      ),
      when(can(PermissionCode.DAMAGE_REPORT_READ), () =>
        this.prisma.roomDamageReport.count({ where: { status: { in: OPEN_DAMAGE_STATUSES } } }),
      ),
      when(can(PermissionCode.COMPLAINTS_READ), () =>
        this.prisma.guestComplaint.count({ where: { status: GuestComplaintStatus.OPEN } }),
      ),
      when(can(PermissionCode.BREAKFAST_WISHES_READ), () =>
        this.prisma.breakfastSpecialWish.count({
          where: { hotelId: EMMA_DEFAULT_HOTEL_ID, serviceDate: today, status: BreakfastWishStatus.OPEN },
        }),
      ),
      when(can(PermissionCode.LOANS_READ), () =>
        this.prisma.roomLoan.count({ where: { returnedAt: null } }),
      ),
      when(can(PermissionCode.PUZZEL_ACCESS), () => this.puzzelOpen(user)),
      when(canRooms || canAssignments, () => this.roomNumbers(canAssignments)),
    ]);

    return {
      serviceRequestsOpen,
      serviceRequestsUrgent,
      damageReportsOpen,
      complaintsOpen,
      breakfastWishesOpenToday,
      loansActive,
      puzzelOpen,
      rooms: canRooms ? (roomNumbers?.rooms ?? null) : null,
      roomsUnassigned: roomNumbers?.unassigned ?? null,
    };
  }

  /**
   * Board status per room, worked out like GET /rooms (RoomStatusService.derive), but read-only:
   * unlike RoomsService.findAll it does not schedule an EMMA sync, so polling it is safe.
   * "Unassigned" follows the assignment board: dirty / in progress, no pending or active
   * assignment of an active cleaner, and no open deferral to a later day.
   */
  /** Open Puzzel tickets of the hotels this user sees (Bern; with the hotel switch all switched-on teams). */
  private async puzzelOpen(user: AuthenticatedUser): Promise<number> {
    const teams = await this.prisma.puzzelTeam.findMany({
      where: { syncEnabled: true },
      select: { id: true, name: true, syncEnabled: true },
    });
    const ids = visibleTeams(teams, this.puzzelHomeTeam, maySwitchHotel(user)).map((t) => t.id);
    if (!ids.length) return 0;
    return this.prisma.puzzelTicket.count({ where: { status: PuzzelTicketStatus.OPEN, teamId: { in: ids } } });
  }

  private async roomNumbers(withUnassigned: boolean): Promise<RoomNumbers> {
    const rooms = await this.prisma.room.findMany({
      select: {
        id: true,
        outOfOrder: true,
        cleaningDeclaredAt: true,
        metadata: true,
        checklistStates: { take: 1, select: { tasks: { select: { status: true } } } },
        inspections: {
          orderBy: { inspectedAt: 'desc' },
          take: 3,
          select: { passed: true, inspectedAt: true },
        },
      },
    });

    const counts: NavRoomStatusCounts = { dirty: 0, inProgress: 0, toInspect: 0, done: 0, total: 0 };
    const waitingForCleaning: string[] = [];
    for (const room of rooms) {
      const status = this.roomStatus.derive(
        room,
        room.checklistStates[0]?.tasks ?? [],
        room.inspections,
        readEmmaMetadata(room.metadata),
      );
      if (status === DerivedRoomStatus.OUT_OF_ORDER) continue;
      counts.total += 1;
      if (status === DerivedRoomStatus.DIRTY) counts.dirty += 1;
      if (status === DerivedRoomStatus.IN_PROGRESS) counts.inProgress += 1;
      if (status === DerivedRoomStatus.CLEAN) counts.toInspect += 1;
      if (status === DerivedRoomStatus.CLEAN || status === DerivedRoomStatus.INSPECTED) counts.done += 1;
      if (status === DerivedRoomStatus.DIRTY || status === DerivedRoomStatus.IN_PROGRESS) {
        waitingForCleaning.push(room.id);
      }
    }

    if (!withUnassigned) return { rooms: counts, unassigned: null };

    const [assigned, deferred] = await Promise.all([
      this.prisma.roomAssignment.findMany({
        where: {
          roomId: { in: waitingForCleaning },
          status: { in: [AssignmentStatus.PENDING, AssignmentStatus.ACTIVE] },
          housekeeper: { isActive: true },
        },
        select: { roomId: true },
      }),
      this.prisma.roomCleaningDeferral.findMany({
        where: {
          roomId: { in: waitingForCleaning },
          clearedAt: null,
          deferredUntil: { gt: dateOnlyFromPlanIso(hotelTodayIso()) },
        },
        select: { roomId: true },
      }),
    ]);
    const taken = new Set([...assigned, ...deferred].map((row) => row.roomId));
    const unassigned = waitingForCleaning.filter((id) => !taken.has(id)).length;
    return { rooms: counts, unassigned };
  }
}
