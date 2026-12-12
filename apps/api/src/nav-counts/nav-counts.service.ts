import { Injectable } from '@nestjs/common';
import {
  BreakfastWishStatus,
  GuestComplaintStatus,
  PermissionCode,
  PuzzelTicketStatus,
  RoomDamageReportStatus,
  ServiceRequestPriority,
  ServiceRequestStatus,
  UserRole,
} from '@prisma/client';
import type { NavCountsDto } from '@housekeeping/shared';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { EMMA_DEFAULT_HOTEL_ID } from '../emma/emma-odata-client';
import { PrismaService } from '../prisma/prisma.service';
import { dateOnlyFromIso, todayIsoDate } from '../reservations/reservation-sensitive';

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

@Injectable()
export class NavCountsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Counts for the reception sidebar; only for pages the user may read. */
  async forUser(user: AuthenticatedUser): Promise<NavCountsDto> {
    const can = (code: PermissionCode) =>
      user.role === UserRole.ADMIN || (user.effectivePermissions ?? []).includes(code);
    const when = <T>(allowed: boolean, run: () => Promise<T>) =>
      allowed ? run() : Promise.resolve(null);

    const canRequests = can(PermissionCode.SERVICE_REQUEST_READ);
    const today = dateOnlyFromIso(todayIsoDate());

    const [
      serviceRequestsOpen,
      serviceRequestsUrgent,
      damageReportsOpen,
      complaintsOpen,
      breakfastWishesOpenToday,
      loansActive,
      puzzelOpen,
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
      when(can(PermissionCode.PUZZEL_ACCESS), () =>
        this.prisma.puzzelTicket.count({
          where: { status: PuzzelTicketStatus.OPEN, team: { syncEnabled: true } },
        }),
      ),
    ]);

    return {
      serviceRequestsOpen,
      serviceRequestsUrgent,
      damageReportsOpen,
      complaintsOpen,
      breakfastWishesOpenToday,
      loansActive,
      puzzelOpen,
    };
  }
}
