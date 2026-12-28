import { ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { canAccessFrontOffice } from './front-office-access';
import type { FrontOfficeBackupOverview, FrontOfficeBackupReservationRow } from '@housekeeping/shared';
import {
  formatHotelDateOnly,
  type OpenBalance,
} from '@housekeeping/shared';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmmaBackupModeService } from '../emma/emma-backup-mode.service';
import { readEmmaMetadata, normalizeEmmaRoomNumber } from '../emma/emma-room-status-sync';
import { nightAuditDone } from '../reservations/night-audit';
import { currentGuestsWhere } from '../reservations/open-balance.service';
import { dateOnlyFromIso, decryptSensitivePayload } from '../reservations/reservation-sensitive';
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
  openBalance: true,
  openBalanceCurrency: true,
  openBalanceByFolio: true,
  openBalanceFetchedAt: true,
  syncedAt: true,
} as const;

const GUEST_FOLIO = '01';
const DAY_MS = 24 * 60 * 60 * 1000;

const money = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** By name, then number; guests without a name last. */
function byGuest(a: FrontOfficeBackupReservationRow, b: FrontOfficeBackupReservationRow): number {
  if (!a.mainGuestName !== !b.mainGuestName) return a.mainGuestName ? -1 : 1;
  return (
    (a.mainGuestName ?? '').localeCompare(b.mainGuestName ?? '', 'de') ||
    a.reservationId.localeCompare(b.reservationId)
  );
}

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

    const [rooms, currentGuests, lateArrivals, lastOkSync, lastSyncRun, roomStatusSync] = await Promise.all([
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
        where: currentGuestsWhere(hid),
        select: backupSnapshotSelect,
      }),
      this.lateArrivals(hid, generatedAt),
      this.prisma.reservationSyncRun.findFirst({
        where: { status: 'ok' },
        orderBy: { finishedAt: 'desc' },
      }),
      this.prisma.reservationSyncRun.findFirst({ orderBy: { startedAt: 'desc' } }),
      this.settings.getEmmaRoomStatusSyncMeta(),
    ]);

    const isPending = (r: (typeof currentGuests)[number]) => !r.checkIn && (r.inTodayArrivals || r.checkInQueue);
    const listed = new Set(currentGuests.map((r) => r.id));
    const pending = [...currentGuests.filter(isPending), ...lateArrivals.filter((r) => !listed.has(r.id))];
    const inHouse = currentGuests.filter((r) => r.checkIn);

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

    const toReservationRow = (row: (typeof currentGuests)[number]): FrontOfficeBackupReservationRow => {
      const s = decryptSensitivePayload(this.cipher, row.sensitiveEnc);
      const roomNumber = row.roomId?.trim()
        ? normalizeEmmaRoomNumber(row.roomId.trim())
        : null;
      const open = row.openBalance == null ? null : Number(row.openBalance);
      const currency = row.openBalanceCurrency ? ` ${row.openBalanceCurrency}` : '';
      const folios = ((row.openBalanceByFolio ?? []) as OpenBalance['byFolio']).filter((f) => f.amount !== 0);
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
        balance: open == null ? null : `${money.format(open)}${currency}`,
        balanceOpen: open != null && (open !== 0 || folios.length > 0),
        balanceFolios: folios.some((f) => f.folio !== GUEST_FOLIO)
          ? folios.map((f) => ({ folio: f.folio, amount: money.format(f.amount) }))
          : [],
        balanceFetchedAt: open == null ? null : (row.openBalanceFetchedAt?.toISOString() ?? null),
        syncedAt: row.syncedAt.toISOString(),
      };
    };

    const checkedIn = inHouse
      .map(toReservationRow)
      .sort((a, b) => compareRoomNumbers(a.roomNumber ?? '', b.roomNumber ?? '') || byGuest(a, b));

    // Those still expected from yesterday first.
    const pendingCheckIn = pending
      .map(toReservationRow)
      .sort((a, b) => a.arrivalDate.localeCompare(b.arrivalDate) || byGuest(a, b));

    const activeForSharing = [...inHouse, ...pending].filter((r) => r.roomId?.trim());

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
        reservations: reservations.sort(byGuest),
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

  /**
   * Yesterday's guests who are still expected. From midnight on the sync reads the arrivals of the new
   * day, although yesterday's late arrivals can come until the night audit is through. After it nobody of
   * yesterday is an arrival any more. They are the ones the last sync of yesterday still had on its list.
   */
  private async lateArrivals(hotelId: string, now: Date) {
    if (await nightAuditDone(this.prisma, now)) return [];
    const yesterday = new Date(dateOnlyFromIso(formatHotelDateOnly(now)).getTime() - DAY_MS);
    const lastSync = await this.prisma.reservationSyncRun.findFirst({
      where: {
        status: 'ok',
        startedAt: { gte: new Date(now.getTime() - 2 * DAY_MS) },
        overview: { path: ['checkInBusinessDateIso'], equals: yesterday.toISOString().slice(0, 10) },
      },
      orderBy: { startedAt: 'desc' },
      select: { startedAt: true },
    });
    if (!lastSync) return [];
    return this.prisma.reservationSnapshot.findMany({
      where: {
        hotelId,
        arrivalDate: yesterday,
        checkInBusinessDate: yesterday,
        checkIn: false,
        checkOut: false,
        syncedAt: { gte: lastSync.startedAt },
      },
      select: backupSnapshotSelect,
    });
  }
}
