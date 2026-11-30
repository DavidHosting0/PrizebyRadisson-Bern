import { ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { canAccessFrontOffice } from './front-office-access';
import type { FrontOfficeBackupOverview } from '@housekeeping/shared';
import {
  formatHotelDateOnly,
  outstandingBalanceFetchedAt,
  resolveOutstandingBalance,
} from '@housekeeping/shared';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmmaBackupModeService } from '../emma/emma-backup-mode.service';
import { readEmmaMetadata, normalizeEmmaRoomNumber } from '../emma/emma-room-status-sync';
import { decryptSensitivePayload } from '../reservations/reservation-sensitive';
import { RoomStatusService } from '../rooms/room-status.service';
import { compareRoomNumbers, floorFromRoomNumber } from '../rooms/room-layout';
import { SettingsService } from '../settings/settings.service';

/** Columns needed for the backup board — omit folioEnc/detailEnc (can be MBs each). */
const backupSnapshotSelect = {
  id: true,
  reservationId: true,
  roomId: true,
  arrivalDate: true,
  departureDate: true,
  checkIn: true,
  checkOut: true,
  checkInQueue: true,
  inTodayArrivals: true,
  sensitiveEnc: true,
  folioFetchedAt: true,
  detailFetchedAt: true,
  syncedAt: true,
} as const;

@Injectable()
export class FrontOfficeBackupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipherService,
    private readonly roomStatus: RoomStatusService,
    private readonly backupMode: EmmaBackupModeService,
    private readonly settings: SettingsService,
  ) {}

  async getOverview(user: AuthenticatedUser, hotelId?: string): Promise<FrontOfficeBackupOverview> {
    const backup = await this.backupMode.getState();
    if (!canAccessFrontOffice(user, backup.active)) {
      throw new ForbiddenException('EMMA backup mode is not active');
    }

    const hid = hotelId?.trim() || process.env.EMMA_HOTEL_ID?.trim() || 'CHBRNPR';
    const generatedAt = new Date();

    const [rooms, snapshots, lastOkSync, lastSyncRun, roomStatusSync] = await Promise.all([
      this.prisma.room.findMany({
        include: {
          checklistStates: {
            take: 1,
            include: { tasks: true },
          },
          inspections: { orderBy: { inspectedAt: 'desc' }, take: 3 },
        },
      }),
      // Only active / arriving guests — never load every historical snapshot + folio blobs
      // (that hits Prisma's napi string limit: "Failed to convert rust String into napi string").
      this.prisma.reservationSnapshot.findMany({
        where: {
          hotelId: hid,
          checkOut: false,
          OR: [{ checkIn: true }, { inTodayArrivals: true }, { checkInQueue: true }],
        },
        select: backupSnapshotSelect,
      }),
      this.prisma.reservationSyncRun.findFirst({
        where: { status: 'ok' },
        orderBy: { finishedAt: 'desc' },
      }),
      this.prisma.reservationSyncRun.findFirst({ orderBy: { startedAt: 'desc' } }),
      this.settings.getEmmaRoomStatusSyncMeta(),
    ]);

    rooms.sort((a, b) => {
      const fa = a.floor ?? floorFromRoomNumber(a.roomNumber) ?? Number.POSITIVE_INFINITY;
      const fb = b.floor ?? floorFromRoomNumber(b.roomNumber) ?? Number.POSITIVE_INFINITY;
      if (fa !== fb) return fa - fb;
      return compareRoomNumbers(a.roomNumber, b.roomNumber);
    });

    const emmaSyncedTimes: number[] = [];
    const roomRows = rooms.map((room) => {
      const state = room.checklistStates[0];
      const tasks = state?.tasks ?? [];
      const emmaMeta = readEmmaMetadata(room.metadata);
      if (emmaMeta?.syncedAt) {
        const ms = new Date(emmaMeta.syncedAt).getTime();
        if (Number.isFinite(ms) && ms > 0) emmaSyncedTimes.push(ms);
      }
      const floor = room.floor ?? floorFromRoomNumber(room.roomNumber) ?? null;
      return {
        roomId: room.id,
        roomNumber: room.roomNumber,
        floor,
        derivedStatus: this.roomStatus.derive(room, tasks, room.inspections, emmaMeta),
        outOfOrder: room.outOfOrder,
        emmaStatusCode: emmaMeta?.statusCode ?? null,
        emmaStatusLabel: emmaMeta?.statusLabel ?? null,
        cleaningDeclaredAt: room.cleaningDeclaredAt?.toISOString() ?? null,
        emmaSyncedAt: emmaMeta?.syncedAt || null,
        updatedAt: room.updatedAt.toISOString(),
      };
    });

    const toReservationRow = (row: (typeof snapshots)[number]) => {
      const s = decryptSensitivePayload(this.cipher, row.sensitiveEnc);
      // Balance is merged into sensitiveEnc after folio/detail fetches (see persistBalanceOnSnapshot).
      const resolved = resolveOutstandingBalance({
        sensitiveBalance: s?.balance,
      });
      const roomNumber = row.roomId?.trim()
        ? normalizeEmmaRoomNumber(row.roomId.trim())
        : null;
      // Folio/detail blobs are not loaded; use their timestamps when balance was merged from them.
      const balanceFetchedAt = outstandingBalanceFetchedAt({
        source: row.folioFetchedAt ? 'folio' : row.detailFetchedAt ? 'detail' : resolved.source,
        folioFetchedAt: row.folioFetchedAt,
        detailFetchedAt: row.detailFetchedAt,
        syncedAt: row.syncedAt,
      });
      return {
        id: row.id,
        reservationId: row.reservationId,
        mainGuestName: s?.mainGuestName ?? null,
        roomId: row.roomId,
        roomNumber,
        arrivalDate: formatHotelDateOnly(row.arrivalDate),
        departureDate: formatHotelDateOnly(row.departureDate),
        checkIn: row.checkIn,
        checkOut: row.checkOut,
        checkInQueue: row.checkInQueue,
        inTodayArrivals: row.inTodayArrivals,
        balance: resolved.balance,
        balanceFetchedAt,
        syncedAt: row.syncedAt.toISOString(),
      };
    };

    const checkedIn = snapshots
      .filter((r) => r.checkIn && !r.checkOut)
      .map(toReservationRow)
      .sort((a, b) => compareRoomNumbers(a.roomNumber ?? '', b.roomNumber ?? ''));

    const pendingCheckIn = snapshots
      .filter(
        (r) =>
          !r.checkIn &&
          !r.checkOut &&
          (r.inTodayArrivals || r.checkInQueue),
      )
      .map(toReservationRow)
      .sort((a, b) => a.mainGuestName?.localeCompare(b.mainGuestName ?? '') ?? 0);

    const activeForSharing = snapshots.filter(
      (r) =>
        !r.checkOut &&
        r.roomId?.trim() &&
        (r.checkIn || r.inTodayArrivals || r.checkInQueue),
    );

    const byRoom = new Map<string, ReturnType<typeof toReservationRow>[]>();
    for (const row of activeForSharing) {
      const key = normalizeEmmaRoomNumber(row.roomId!.trim());
      const list = byRoom.get(key) ?? [];
      list.push(toReservationRow(row));
      byRoom.set(key, list);
    }

    const sharedRooms = [...byRoom.entries()]
      .filter(([, res]) => res.length > 1)
      .map(([roomNumber, reservations]) => ({
        roomNumber,
        reservations: reservations.sort(
          (a, b) => a.mainGuestName?.localeCompare(b.mainGuestName ?? '') ?? 0,
        ),
      }))
      .sort((a, b) => compareRoomNumbers(a.roomNumber, b.roomNumber));

    const sortedEmmaTimes = [...emmaSyncedTimes].sort((a, b) => a - b);
    const newestFromRooms =
      sortedEmmaTimes.length > 0 ? sortedEmmaTimes[sortedEmmaTimes.length - 1]! : null;
    const lastStatusSyncMs = roomStatusSync.lastSyncedAt
      ? new Date(roomStatusSync.lastSyncedAt).getTime()
      : NaN;
    const roomsLastStatusSyncedAt = Number.isFinite(lastStatusSyncMs)
      ? new Date(lastStatusSyncMs).toISOString()
      : newestFromRooms != null
        ? new Date(newestFromRooms).toISOString()
        : null;

    // Ignore stale per-room timestamps left from before we refreshed syncedAt on every sync
    // (or rooms never seen in the latest EMMA pull) when computing "oldest".
    const freshnessAnchorMs = Number.isFinite(lastStatusSyncMs)
      ? lastStatusSyncMs
      : newestFromRooms;
    const recentWindowMs = 15 * 60 * 1000;
    const recentRoomTimes =
      freshnessAnchorMs != null
        ? sortedEmmaTimes.filter((t) => freshnessAnchorMs - t <= recentWindowMs)
        : sortedEmmaTimes;
    const oldestFromRooms =
      (recentRoomTimes.length > 0 ? recentRoomTimes[0] : sortedEmmaTimes[0]) ?? null;

    return {
      freshness: {
        generatedAt: generatedAt.toISOString(),
        reservationsLastSyncedAt: lastOkSync?.finishedAt?.toISOString() ?? null,
        reservationsLastSyncStatus:
          lastSyncRun?.status === 'ok' ||
          lastSyncRun?.status === 'error' ||
          lastSyncRun?.status === 'running'
            ? lastSyncRun.status
            : null,
        reservationsLastSyncError: lastSyncRun?.status === 'error' ? lastSyncRun.error : null,
        roomsLastStatusSyncedAt,
        roomsNewestEmmaSyncedAt:
          newestFromRooms != null ? new Date(newestFromRooms).toISOString() : roomsLastStatusSyncedAt,
        roomsOldestEmmaSyncedAt:
          oldestFromRooms != null
            ? new Date(oldestFromRooms).toISOString()
            : roomsLastStatusSyncedAt,
      },
      rooms: roomRows,
      checkedIn,
      pendingCheckIn,
      sharedRooms,
    };
  }
}
