import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { RoomHold } from '@prisma/client';
import {
  compareRoomNumbers,
  floorFromRoomNumber,
  formatHotelDateOnly,
  roomsOfHold,
  stayTouchesHold,
  type RoomHoldConflictDto,
  type RoomHoldDto,
  type RoomHoldInput,
} from '@housekeeping/shared';
import { PrismaService } from '../prisma/prisma.service';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { dateOnlyFromIso, decryptSensitivePayload, todayIsoDate } from './reservation-sensitive';

const MAX_DAYS = 400;

@Injectable()
export class RoomHoldsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipherService,
  ) {}

  /** Holds that are running or still to come. */
  async list(hotelId?: string): Promise<{ holds: RoomHoldDto[] }> {
    const rows = await this.current(hotelIdOrDefault(hotelId));
    const names = await this.userNames(rows);
    return { holds: rows.map((row) => toDto(row, names)) };
  }

  /** Same rows without names, for the room plan. */
  async current(hotelId: string): Promise<RoomHold[]> {
    return this.prisma.roomHold.findMany({
      where: { hotelId, toDate: { gte: dateOnlyFromIso(todayIsoDate()) } },
      orderBy: [{ fromDate: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async create(input: RoomHoldInput, userId: string, hotelId?: string): Promise<RoomHoldDto> {
    const data = validated(input);
    const row = await this.prisma.roomHold.create({
      data: { hotelId: hotelIdOrDefault(hotelId), createdById: userId, ...data },
    });
    return toDto(row, await this.userNames([row]));
  }

  async update(id: string, input: RoomHoldInput): Promise<RoomHoldDto> {
    const data = validated(input);
    await this.mustExist(id);
    const row = await this.prisma.roomHold.update({ where: { id }, data });
    return toDto(row, await this.userNames([row]));
  }

  async remove(id: string): Promise<{ ok: true }> {
    await this.mustExist(id);
    await this.prisma.roomHold.delete({ where: { id } });
    return { ok: true };
  }

  /** Guests who already have one of the rooms and would be in it during the hold. */
  async conflicts(input: RoomHoldInput, hotelId?: string): Promise<{ conflicts: RoomHoldConflictDto[] }> {
    const data = validated(input);
    const today = todayIsoDate();
    const rooms = new Set(roomsOfHold(data));
    const hold = {
      fromDate: input.fromDate,
      toDate: input.toDate,
      allowDepartureOnFirstDay: data.allowDepartureOnFirstDay,
    };
    const rows = await this.prisma.reservationSnapshot.findMany({
      where: {
        hotelId: hotelIdOrDefault(hotelId),
        roomId: { not: null },
        checkOut: false,
        arrivalDate: { lte: data.toDate },
        departureDate: { gte: data.fromDate },
        OR: [
          { checkIn: true },
          { inTodayArrivals: true },
          { checkInQueue: true },
          { arrivalDate: { gt: dateOnlyFromIso(today) } },
        ],
      },
      select: {
        reservationId: true,
        roomId: true,
        arrivalDate: true,
        departureDate: true,
        checkIn: true,
        sensitiveEnc: true,
      },
    });
    const conflicts = rows
      .map((row) => ({
        reservationId: row.reservationId,
        roomNumber: String(parseInt(row.roomId ?? '', 10)),
        guestName: decryptSensitivePayload(this.cipher, row.sensitiveEnc)?.mainGuestName ?? null,
        arrivalDate: formatHotelDateOnly(row.arrivalDate),
        departureDate: formatHotelDateOnly(row.departureDate),
        inHouse: row.checkIn,
      }))
      .filter((row) => rooms.has(row.roomNumber) && stayTouchesHold(row, hold))
      .sort((a, b) => compareRoomNumbers(a.roomNumber, b.roomNumber));
    return { conflicts };
  }

  private async mustExist(id: string): Promise<void> {
    const row = await this.prisma.roomHold.findUnique({ where: { id }, select: { id: true } });
    if (!row) throw new NotFoundException('Room hold not found');
  }

  private async userNames(rows: RoomHold[]): Promise<Map<string, string>> {
    const ids = [...new Set(rows.map((row) => row.createdById).filter((id): id is string => !!id))];
    if (!ids.length) return new Map();
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return new Map(users.map((user) => [user.id, user.name]));
  }
}

export function hotelIdOrDefault(hotelId?: string): string {
  return hotelId?.trim() || process.env.EMMA_HOTEL_ID?.trim() || 'CHBRNPR';
}

/** The plain rule data of a stored hold, as the shared date rules expect it. */
export function holdRules(row: RoomHold) {
  return {
    fromDate: formatHotelDateOnly(row.fromDate),
    toDate: formatHotelDateOnly(row.toDate),
    allowDepartureOnFirstDay: row.allowDepartureOnFirstDay,
    floors: row.floors,
    roomNumbers: row.roomNumbers,
  };
}

function toDto(row: RoomHold, names: Map<string, string>): RoomHoldDto {
  const name = row.createdById ? names.get(row.createdById) : undefined;
  return {
    id: row.id,
    ...holdRules(row),
    note: row.note,
    createdBy: row.createdById && name ? { id: row.createdById, name } : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function isRealDay(iso: string): boolean {
  const date = new Date(`${iso}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso;
}

function validated(input: RoomHoldInput) {
  if (!isRealDay(input.fromDate) || !isRealDay(input.toDate)) throw new BadRequestException('Invalid date');
  if (input.toDate < input.fromDate) throw new BadRequestException('The last day is before the first day');
  if (input.toDate < todayIsoDate()) throw new BadRequestException('The hold is already over');
  const fromDate = dateOnlyFromIso(input.fromDate);
  const toDate = dateOnlyFromIso(input.toDate);
  if (toDate.getTime() - fromDate.getTime() > MAX_DAYS * 86_400_000) {
    throw new BadRequestException('The hold is too long');
  }
  const floors = [...new Set(input.floors)].sort((a, b) => b - a);
  const roomNumbers = [...new Set(input.roomNumbers.map((room) => String(parseInt(room, 10))))]
    // A room on a chosen floor is covered already.
    .filter((room) => {
      const floor = floorFromRoomNumber(room);
      return floor != null && !floors.includes(floor);
    })
    .sort(compareRoomNumbers);
  if (!floors.length && !roomNumbers.length) throw new BadRequestException('Choose at least one room');
  return {
    fromDate,
    toDate,
    floors,
    roomNumbers,
    note: input.note?.trim() || null,
    allowDepartureOnFirstDay: input.allowDepartureOnFirstDay === true,
  };
}
