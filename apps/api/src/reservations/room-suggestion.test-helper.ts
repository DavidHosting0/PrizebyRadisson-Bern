import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import type { PrismaService } from '../prisma/prisma.service';
import { RoomStatusService } from '../rooms/room-status.service';
import { buildSensitivePayload, dateOnlyFromIso, encryptSensitivePayload, todayIsoDate } from './reservation-sensitive';
import type { ReservationsService } from './reservations.service';
import { RoomHoldsService } from './room-holds.service';
import { RoomSuggestionService } from './room-suggestion.service';

/** All guests and bookings are invented. */
export const HOTEL = 'CHBRNPR';
const cipher = new SecretCipherService({ get: () => 'test-key' } as unknown as ConfigService);
const today = todayIsoDate();
export const day = (offset: number) => {
  const date = dateOnlyFromIso(today);
  date.setUTCDate(date.getUTCDate() + offset);
  return date;
};
export const iso = (offset: number) => day(offset).toISOString().slice(0, 10);

export type Row = Record<string, any>;

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, expected]) => {
    if (key === 'OR') return (expected as Row[]).some((item) => matches(row, item));
    if (key === 'hotelId_reservationId') return matches(row, expected as Row);
    const value = row[key] instanceof Date ? row[key].getTime() : (row[key] ?? null);
    const plain = (x: unknown) => (x instanceof Date ? x.getTime() : x);
    if (expected === null || typeof expected !== 'object' || expected instanceof Date) return value === plain(expected);
    const rule = expected as Row;
    if ('in' in rule && !rule.in.includes(value)) return false;
    if ('not' in rule && value === plain(rule.not)) return false;
    if ('gte' in rule && !(value >= (plain(rule.gte) as number))) return false;
    if ('lte' in rule && !(value <= (plain(rule.lte) as number))) return false;
    if ('gt' in rule && !(value > (plain(rule.gt) as number))) return false;
    if ('lt' in rule && !(value < (plain(rule.lt) as number))) return false;
    return true;
  });
}

/** Just enough of Prisma to run the service on arrays. */
export function table(rows: Row[], defaults: Row = {}, unique?: string) {
  let next = 0;
  const touch = (row: Row, data: Row) => {
    for (const [key, value] of Object.entries(data)) row[key] = value?.increment ? row[key] + value.increment : value;
    return Object.assign(row, { updatedAt: new Date() });
  };
  return {
    rows,
    findMany: async ({ where }: Row = {}) => rows.filter((row) => matches(row, where)).map((row) => ({ ...row })),
    findUnique: async ({ where }: Row) => rows.find((row) => matches(row, where)) ?? null,
    findFirst: async ({ where }: Row = {}) => rows.find((row) => matches(row, where)) ?? null,
    aggregate: async ({ where }: Row = {}) => {
      const found = rows.filter((row) => matches(row, where));
      const newest = found.reduce<Date | null>((max, r) => (!max || r.updatedAt > max ? r.updatedAt : max), null);
      return { _count: found.length, _max: { updatedAt: newest, cleaningDeclaredAt: null } };
    },
    create: async ({ data }: Row) => {
      const row = { id: `new-${next++}`, createdAt: new Date(), updatedAt: new Date(), ...defaults, ...data };
      rows.push(row);
      return row;
    },
    createMany: async ({ data }: Row) => {
      const added = (data as Row[]).filter((item) => !unique || !rows.some((row) => row[unique] === item[unique]));
      for (const item of added) rows.push({ id: `new-${next++}`, updatedAt: new Date(), ...defaults, ...item });
      return { count: added.length };
    },
    update: async ({ where, data }: Row) => touch(rows.find((row) => matches(row, where))!, data),
    upsert: async ({ where, create, update }: Row) => {
      const row = rows.find((item) => matches(item, where));
      if (row) return touch(row, update);
      const made = { id: `new-${next++}`, updatedAt: new Date(), ...defaults, ...create };
      rows.push(made);
      return made;
    },
    updateMany: async ({ where, data }: Row) => {
      const found = rows.filter((row) => matches(row, where));
      for (const row of found) touch(row, data);
      return { count: found.length };
    },
    delete: async ({ where }: Row) => rows.splice(rows.findIndex((row) => matches(row, where)), 1)[0],
    deleteMany: async ({ where }: Row) => {
      const before = rows.length;
      for (let i = rows.length - 1; i >= 0; i--) if (matches(rows[i]!, where)) rows.splice(i, 1);
      return { count: before - rows.length };
    },
  };
}

export function snapshot(reservationId: string, partial: Row = {}, emma: Row = {}): Row {
  return {
    id: `id-${reservationId}`,
    hotelId: HOTEL,
    reservationId,
    roomId: null,
    arrivalDate: day(0),
    departureDate: day(1),
    nightsStay: 1,
    roomType: 'BSTD',
    tier: null,
    numPax: 2,
    checkIn: false,
    checkOut: false,
    checkInQueue: false,
    inTodayArrivals: true,
    inCheckInDone: false,
    detailFetchedAt: null,
    detailEnc: null,
    updatedAt: new Date(),
    sensitiveEnc: encryptSensitivePayload(
      cipher,
      buildSensitivePayload(
        { ReservationId: reservationId, MainGuestName: `Muster ${reservationId}`, ...emma },
        new Logger('test'),
      ),
    ),
    ...partial,
  };
}

export function setup(snapshots: Row[], openRooms = ['624', '623', '524', '523']) {
  let syncs = 0;
  const reservationSnapshot = table(snapshots);
  const roomSuggestionLock = table([]);
  const roomHold = table([]);
  // Every room that is not listed is out of order, so the tests stay readable.
  const room = table(
    Array.from({ length: 24 }, (_, i) => [601 + i, 501 + i])
      .flat()
      .map((number) => ({
        roomNumber: String(number),
        outOfOrder: !openRooms.includes(String(number)),
        cleaningDeclaredAt: new Date(),
        metadata: { emma: { statusCode: 'IN' } },
        inspections: [{ passed: true, inspectedAt: new Date(Date.now() + 1_000) }],
        checklistStates: [],
        updatedAt: new Date(),
      })),
  );
  const roomAutoAssignment = table(
    [],
    {
      roomNumber: null,
      previousRoom: null,
      pendingRoom: null,
      state: 'auto',
      preview: false,
      moves: 0,
      keptByUserId: null,
      get assignedAt() {
        return new Date();
      },
    },
    'reservationId',
  );
  const hotelSettings = table([{ id: 'settings', settings: { other: 1 } }]);
  const printJob = table([]);
  const reservationSyncRun = table([{ status: 'ok', startedAt: new Date() }]);
  const roomCleaningDeferral = table([]);
  const prisma = {
    roomAutoAssignment,
    roomCleaningDeferral,
    hotelSettings,
    printJob,
    reservationSyncRun,
    reservationSnapshot,
    roomSuggestionLock,
    roomHold,
    room,
    user: table([]),
    $transaction: async (steps: Promise<unknown>[]) => Promise.all(steps),
  } as unknown as PrismaService;
  const holds = new RoomHoldsService(prisma, cipher);
  const service = new RoomSuggestionService(
    prisma,
    cipher,
    new RoomStatusService(),
    { scheduleSyncOnView: () => void syncs++ } as unknown as ReservationsService,
    holds,
  );
  // Rooms of the other floors exist in the hotel but not in this table: take them away.
  const outside = (service as any).inventory.bind(service);
  (service as any).inventory = async (...args: unknown[]) =>
    (await outside(...args)).filter((item: Row) => /^[56]\d\d$/.test(item.roomNumber));
  return {
    prisma,
    service,
    holds,
    auto: roomAutoAssignment.rows,
    settings: hotelSettings.rows[0]!,
    printJobs: printJob.rows,
    syncRuns: reservationSyncRun.rows,
    postponed: roomCleaningDeferral.rows,
    room: (number: string) => room.rows.find((row) => row.roomNumber === number)!,
    locks: roomSuggestionLock.rows,
    snapshot: (id: string) => snapshots.find((row) => row.reservationId === id)!,
    syncs: () => syncs,
  };
}

