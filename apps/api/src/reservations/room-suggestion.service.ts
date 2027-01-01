import { Inject, Injectable, Logger, NotFoundException, forwardRef } from '@nestjs/common';
import { ChecklistTaskStatus, type RoomSuggestionLock } from '@prisma/client';
import {
  DerivedRoomStatus,
  allHotelRoomNumbers,
  bookedRoomCategory,
  canonicalRoom,
  floorFromRoomNumber,
  formatHotelDateOnly,
  hotelLocalHour,
  isPlaceholderGuestName,
  physicalRoomCategory,
  repeatGuestNameKey,
  roomAutoFigures,
  roomsHeldForStay,
  suggestAdjacentRoom,
  suggestAllRooms,
  suggestRoomForReservation,
  type RoomAutoFigures,
  type RoomSuggestGuest,
  type RoomSuggestReason,
  type RoomSuggestRoom,
  type RoomSuggestion,
} from '@housekeeping/shared';
import { PrismaService } from '../prisma/prisma.service';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import type { EmmaRoomsNow } from '../emma/emma-room-assignment';
import { readEmmaMetadata } from '../emma/emma-room-status-sync';
import { RoomStatusService } from '../rooms/room-status.service';
import { decryptDetailBundle } from './reservation-detail-bundle';
import {
  decryptSensitivePayload,
  dateOnlyFromIso,
  todayIsoDate,
  type ReservationSensitivePayload,
} from './reservation-sensitive';
import { ReservationsService } from './reservations.service';
import { RoomHoldsService, holdRules, hotelIdOrDefault } from './room-holds.service';

const NAME_CACHE_DAY = 'name-counts';

/**
 * How long a room written to EMMA counts as given out although the last sync does not show it yet.
 * The sync runs every 3 minutes and may have read EMMA just before the room was written.
 */
const ACCEPTED_MS = 8 * 60_000;
/** An "EMMA shows no room" that arrives this soon after the assignment was read before it. */
const JUST_ACCEPTED_MS = 30_000;
/** Inspections and checklists change without touching the room row. */
const PLAN_MAX_AGE_MS = 45_000;
/** From check-in time on a finished room is worth going one floor down. */
const CHECK_IN_HOUR = 15;
const READINESS_WEIGHT_FROM_CHECK_IN = 4;
/** EMMA refused a room: plan without it for a while. The reason may be gone later. */
const REFUSED_MS = 30 * 60_000;
/** Refused for this many guests, the room itself is the problem and nobody is offered it. */
const REFUSED_FOR_ALL = 2;
/** Refused in this many rooms, the guest's reservation is the problem and says nothing about rooms. */
const REFUSED_EVERYWHERE = 5;
/** detailEnc can be large, so never all arrivals at once. */
const DETAIL_CHUNK = 20;

type NameCache = { day: string; hotelId: string; counts: Map<string, number> };

/** Everything the pages show about today's arrivals. */
export type RoomSuggestionPlan = {
  items: RoomSuggestionListItem[];
  /** Arrivals that have a room. */
  assigned: AssignedArrival[];
  figures: RoomAutoFigures;
};

type PlanCache = {
  hotelId: string;
  day: string;
  fingerprint: string;
  computedAt: number;
  plan: RoomSuggestionPlan;
};

export type RoomSuggestionResponse = {
  suggestion: RoomSuggestion | null;
};

export type RoomSuggestionListItem = {
  reservationId: string;
  guestName: string | null;
  roomType: string | null;
  arrivalDate: string;
  departureDate: string;
  nights: number | null;
  numPax: number | null;
  children: number;
  vipDesc: string | null;
  tier: string | null;
  /** The guest is already here and waits for the room. */
  waiting: boolean;
  /** Somebody picked this room with "higher", "lower" or "arriving now". */
  chosen: boolean;
  suggestion: RoomSuggestion | null;
};

export type AssignedArrival = Pick<
  RoomSuggestionListItem,
  'reservationId' | 'guestName' | 'roomType' | 'nights' | 'numPax' | 'children' | 'waiting'
> & { roomNumber: string; roomStatus: string | null; stillOccupied: boolean };

type ArrivalRow = {
  reservationId: string;
  roomId: string | null;
  arrivalDate: Date;
  departureDate: Date;
  nightsStay: number | null;
  roomType: string | null;
  tier: string | null;
  numPax: number | null;
  checkIn: boolean;
  checkOut: boolean;
  checkInQueue: boolean;
  sensitiveEnc: string;
  detailFetchedAt: Date | null;
};

type OccupyingRow = Pick<
  ArrivalRow,
  'reservationId' | 'roomId' | 'arrivalDate' | 'departureDate' | 'checkIn' | 'checkOut'
>;

type LockKind = 'accepted' | 'now' | 'shift';

export type RoomRefusal = { reservationId: string; roomNumber: string; message?: string };

@Injectable()
export class RoomSuggestionService {
  private readonly log = new Logger(RoomSuggestionService.name);
  private nameCache: NameCache | null = null;
  private nameInflight: { key: string; promise: Promise<Map<string, number>> } | null = null;
  private planCache: PlanCache | null = null;
  private planInflight: { key: string; promise: Promise<RoomSuggestionPlan> } | null = null;
  private previousPlan: { hotelId: string; day: string; rooms: Record<string, string> } | null = null;
  /** Rooms EMMA did not give to a guest. In memory: after a restart EMMA is simply asked again. */
  private refusals: Array<{ hotelId: string; reservationId: string; room: string; at: number }> = [];
  private refusalCount = 0;
  /** Guest country per reservation; the detail bundle it comes from is only opened when it is new. */
  private readonly countries = new Map<string, { fetchedAt: number; country: string | null }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipherService,
    @Inject(forwardRef(() => RoomStatusService))
    private readonly roomStatus: RoomStatusService,
    private readonly reservations: ReservationsService,
    private readonly holds: RoomHoldsService,
  ) {}

  async suggest(reservationId: string, hotelId?: string): Promise<RoomSuggestionResponse> {
    const hid = hotelIdOrDefault(hotelId);
    const target = await this.findSnapshot(hid, reservationId);
    if (!target) throw new NotFoundException('Reservation not found');
    const { items } = await this.list(hid);
    const suggestion =
      items.find((item) => sameReservation(item.reservationId, target.reservationId))?.suggestion ?? null;
    return { suggestion };
  }

  /** The room was written to EMMA. */
  async accept(reservationId: string, roomNumber: string, hotelId?: string): Promise<RoomSuggestionResponse> {
    const hid = hotelIdOrDefault(hotelId);
    const room = canonicalRoom(roomNumber);
    if (floorFromRoomNumber(room) == null) throw new NotFoundException('Room not found');
    const accepted = await this.storeAccepted(hid, [{ reservationId, roomNumber: room }]);
    if (!accepted.length) throw new NotFoundException('Reservation not found');
    return { suggestion: acceptedSuggestion(accepted[0]!.reservationId, room) };
  }

  /** Several rooms at once, after "assign all" in EMMA. */
  async acceptMany(
    items: Array<{ reservationId: string; roomNumber: string }>,
    hotelId?: string,
  ): Promise<{ items: RoomSuggestionListItem[] }> {
    const hid = hotelIdOrDefault(hotelId);
    await this.storeAccepted(
      hid,
      items
        .map((item) => ({ ...item, roomNumber: canonicalRoom(item.roomNumber) }))
        .filter((item) => floorFromRoomNumber(item.roomNumber) != null),
    );
    return this.list(hid);
  }

  private async storeAccepted(
    hotelId: string,
    items: Array<{ reservationId: string; roomNumber: string }>,
  ): Promise<Array<{ reservationId: string; roomNumber: string }>> {
    if (!items.length) return [];
    const snapshots = await this.findSnapshots(
      hotelId,
      items.map((item) => item.reservationId),
    );
    const accepted = items.flatMap((item) => {
      const row = snapshots.find((snapshot) => sameReservation(snapshot.reservationId, item.reservationId));
      return row ? [{ reservationId: row.reservationId, roomNumber: item.roomNumber }] : [];
    });
    if (!accepted.length) return [];
    await this.prisma.$transaction([
      this.prisma.roomSuggestionLock.deleteMany({
        where: {
          hotelId,
          OR: [
            { reservationId: { in: accepted.map((item) => item.reservationId) } },
            { roomNumber: { in: accepted.map((item) => item.roomNumber) } },
          ],
        },
      }),
      this.prisma.roomSuggestionLock.createMany({
        data: accepted.map((item) => ({
          hotelId,
          ...lockData(acceptedSuggestion(item.reservationId, item.roomNumber), 'accepted'),
        })),
        skipDuplicates: true,
      }),
      ...accepted.map((item) =>
        this.prisma.reservationSnapshot.update({
          where: { hotelId_reservationId: { hotelId, reservationId: item.reservationId } },
          data: { roomId: item.roomNumber },
          select: { id: true },
        }),
      ),
    ]);
    this.planCache = null;
    return accepted;
  }

  async arrivingNow(reservationId: string, hotelId?: string): Promise<RoomSuggestionResponse> {
    const hid = hotelIdOrDefault(hotelId);
    const target = await this.findSnapshot(hid, reservationId);
    if (!target) throw new NotFoundException('Reservation not found');
    await this.prisma.roomSuggestionLock.deleteMany({
      where: { hotelId: hid, reservationId: target.reservationId, kind: { in: ['now', 'shift'] } },
    });
    const board = await this.loadBoard(hid);
    const suggestion = suggestRoomForReservation({
      ...board.input,
      mode: 'now',
      reservationId: target.reservationId,
    });
    if (suggestion) {
      await this.releaseRoom(hid, suggestion.roomNumber, target.reservationId);
      await this.upsertLock(hid, suggestion, 'now');
    }
    this.planCache = null;
    return { suggestion };
  }

  async shift(
    reservationId: string,
    direction: 'up' | 'down',
    hotelId?: string,
  ): Promise<RoomSuggestionResponse> {
    const hid = hotelIdOrDefault(hotelId);
    const target = await this.findSnapshot(hid, reservationId);
    if (!target) throw new NotFoundException('Reservation not found');
    const board = await this.loadBoard(hid);
    const suggestion = suggestAdjacentRoom(
      { ...board.input, mode: 'plan', reservationId: target.reservationId },
      direction,
    );
    if (!suggestion) return { suggestion: null };
    await this.releaseRoom(hid, suggestion.roomNumber, target.reservationId);
    await this.upsertLock(hid, suggestion, 'shift');
    this.planCache = null;
    return { suggestion };
  }

  /**
   * Rooms as EMMA shows them this moment, read by the extension. They are newer than the last sync,
   * so nobody is offered a room for a guest who already has one.
   */
  async applyEmmaRooms(
    rooms: Array<{ reservationId: string; roomNumber: string | null }>,
    hotelId?: string,
    refused: ReadonlyArray<RoomRefusal> = [],
  ): Promise<{ items: RoomSuggestionListItem[] }> {
    const hid = hotelIdOrDefault(hotelId);
    this.noteRefusals(hid, refused);
    if (rooms.length) await this.storeEmmaRooms(hid, rooms);
    return this.list(hid);
  }

  /** EMMA did not give these guests these rooms. The next plan looks for others. */
  noteRefusals(hotelId: string, refused: ReadonlyArray<RoomRefusal>): void {
    if (!refused.length) return;
    const now = Date.now();
    const known = this.refusals.filter((row) => now - row.at < REFUSED_MS);
    for (const row of refused) {
      const reservationId = row.reservationId.trim();
      const room = canonicalRoom(row.roomNumber);
      known.push({ hotelId, reservationId, room, at: now });
      this.log.warn(
        `[Room assign] EMMA refused room ${room} for reservation=${reservationId}: ` +
          (row.message ?? '').replace(/\s+/g, ' ').slice(0, 200),
      );
    }
    this.refusals = known;
    this.refusalCount += 1;
  }

  /** Rooms this guest must not be offered at the moment because EMMA refused them. */
  private refusedRooms(hotelId: string): (reservationId: string) => string[] {
    const now = Date.now();
    const rows = this.refusals.filter((row) => row.hotelId === hotelId && now - row.at < REFUSED_MS);
    const roomsOf = new Map<string, Set<string>>();
    const key = (id: string) => id.replace(/^0+/, '') || id;
    for (const row of rows) {
      const id = key(row.reservationId);
      roomsOf.set(id, (roomsOf.get(id) ?? new Set()).add(row.room));
    }
    const guestsOf = new Map<string, number>();
    for (const rooms of roomsOf.values()) {
      if (rooms.size >= REFUSED_EVERYWHERE) continue;
      for (const room of rooms) guestsOf.set(room, (guestsOf.get(room) ?? 0) + 1);
    }
    const forAll = [...guestsOf].flatMap(([room, guests]) => (guests >= REFUSED_FOR_ALL ? [room] : []));
    return (reservationId) => [...forAll, ...(roomsOf.get(key(reservationId)) ?? [])];
  }

  private async storeEmmaRooms(
    hid: string,
    rooms: Array<{ reservationId: string; roomNumber: string | null }>,
  ): Promise<void> {
    const snapshots = await this.findSnapshots(
      hid,
      rooms.map((item) => item.reservationId),
    );
    const locks = await this.prisma.roomSuggestionLock.findMany({ where: { hotelId: hid } });
    const lockOf = new Map(locks.map((lock) => [lock.reservationId, lock]));
    const now = Date.now();
    const newRooms: Array<{ reservationId: string; roomId: string | null }> = [];
    const oldLocks: string[] = [];
    for (const item of rooms) {
      const row = snapshots.find((snapshot) => sameReservation(snapshot.reservationId, item.reservationId));
      if (!row) {
        // Booked since the last sync.
        this.reservations.scheduleSyncOnView('room-suggestions');
        continue;
      }
      if (row.checkOut || row.checkIn) continue;
      const live = item.roomNumber ? canonicalRoom(item.roomNumber) : null;
      const known = row.roomId ? canonicalRoom(row.roomId) : null;
      const lock = lockOf.get(row.reservationId);
      const accepted = lock?.kind === 'accepted' ? lock : null;
      if (!live && accepted && now - accepted.updatedAt.getTime() < JUST_ACCEPTED_MS) continue;
      if (lock && (live ? !accepted || canonicalRoom(accepted.roomNumber) !== live : accepted)) {
        oldLocks.push(lock.id);
      }
      if (live !== known) newRooms.push({ reservationId: row.reservationId, roomId: live });
    }
    if (oldLocks.length || newRooms.length) {
      await this.prisma.$transaction([
        this.prisma.roomSuggestionLock.deleteMany({ where: { id: { in: oldLocks } } }),
        ...newRooms.map((item) =>
          this.prisma.reservationSnapshot.update({
            where: { hotelId_reservationId: { hotelId: hid, reservationId: item.reservationId } },
            data: { roomId: item.roomId },
            select: { id: true },
          }),
        ),
      ]);
      this.planCache = null;
    }
  }

  /**
   * Extensions up to 1.1.49 report rows whose room cell looks empty. That cell is often just not
   * redrawn yet, and clearing the room here gave guests a second one. So only ask EMMA again.
   */
  async noteEmmaUnassigned(hotelId?: string): Promise<{ items: RoomSuggestionListItem[] }> {
    this.reservations.scheduleSyncOnView('room-suggestions');
    return this.list(hotelId);
  }

  async list(hotelId?: string): Promise<{ items: RoomSuggestionListItem[] }> {
    return { items: (await this.plan(hotelId)).items };
  }

  async plan(hotelId?: string): Promise<RoomSuggestionPlan> {
    const hid = hotelIdOrDefault(hotelId);
    const day = todayIsoDate();
    const fingerprint = await this.planFingerprint(hid);
    if (
      this.planCache &&
      this.planCache.hotelId === hid &&
      this.planCache.day === day &&
      this.planCache.fingerprint === fingerprint &&
      Date.now() - this.planCache.computedAt < PLAN_MAX_AGE_MS
    ) {
      return this.planCache.plan;
    }
    const key = `${hid}|${day}|${fingerprint}`;
    if (this.planInflight?.key === key) return this.planInflight.promise;
    const promise = this.computePlan(hid)
      .then((plan) => {
        this.planCache = { hotelId: hid, day, fingerprint, computedAt: Date.now(), plan };
        this.previousPlan = {
          hotelId: hid,
          day,
          rooms: Object.fromEntries(
            plan.items.flatMap((item) =>
              item.suggestion ? [[item.reservationId, item.suggestion.roomNumber]] : [],
            ),
          ),
        };
        return plan;
      })
      .finally(() => {
        if (this.planInflight?.key === key) this.planInflight = null;
      });
    this.planInflight = { key, promise };
    return promise;
  }

  private async computePlan(hid: string): Promise<RoomSuggestionPlan> {
    const board = await this.loadBoard(hid);
    const planned = new Map(
      suggestAllRooms({ ...board.input, mode: 'plan' }).map((row) => [row.reservationId, row]),
    );
    const rooms = new Map(board.input.rooms.map((room) => [room.roomNumber, room]));
    const items: RoomSuggestionListItem[] = [];
    const assigned: AssignedArrival[] = [];
    for (const guest of board.input.guests) {
      const stay = board.stays.get(guest.reservationId)!;
      const row = {
        reservationId: guest.reservationId,
        guestName: guest.guestName,
        roomType: guest.roomType,
        nights: guest.nights,
        numPax: guest.numPax,
        children: (guest.children ?? 0) + (guest.babies ?? 0),
        waiting: guest.waiting === true,
      };
      if (guest.assignedRoom) {
        const room = rooms.get(guest.assignedRoom);
        assigned.push({
          ...row,
          roomNumber: guest.assignedRoom,
          roomStatus: room?.status ?? null,
          stillOccupied: room?.occupiedNow === true,
        });
        continue;
      }
      const chosen = board.chosen.get(guest.reservationId);
      // Web bookings that were never confirmed get no room, so they are not open either.
      if (!chosen && isPlaceholderGuestName(guest.guestName)) continue;
      items.push({
        ...row,
        arrivalDate: stay.arrivalDate,
        departureDate: stay.departureDate,
        vipDesc: guest.vipDesc,
        tier: guest.tier,
        chosen: chosen != null,
        suggestion: chosen ?? planned.get(guest.reservationId) ?? null,
      });
    }
    return { items, assigned, figures: board.figures };
  }

  /**
   * The board for the automatic assignment, with the rooms EMMA shows this moment. The guests in
   * `ownGuests` count as open: their rooms are part of the plan again.
   */
  async boardForAuto(hotelId: string, now: EmmaRoomsNow, ownGuests: ReadonlySet<string>) {
    await this.storeEmmaRooms(
      hotelId,
      [...now.arrivals.values()].map((row) => ({ reservationId: row.reservationId, roomNumber: row.room })),
    );
    return this.loadBoard(hotelId, { now, ownGuests });
  }

  /** The server wrote this room to EMMA. */
  async noteServerRoom(hotelId: string, reservationId: string, roomNumber: string): Promise<void> {
    await this.storeAccepted(hotelId, [{ reservationId, roomNumber: canonicalRoom(roomNumber) }]);
  }

  /** EMMA check-in list: arrivals still due, plus the queue. Checked-in and cancelled stays are out. */
  private checkInListWhere(hotelId: string) {
    return {
      hotelId,
      checkOut: false,
      OR: [{ inTodayArrivals: true }, { checkInQueue: true, inCheckInDone: false }],
    };
  }

  private planFingerprint(hotelId: string): Promise<string> {
    return Promise.all([
      this.prisma.reservationSnapshot.aggregate({
        where: this.checkInListWhere(hotelId),
        _count: true,
        _max: { updatedAt: true },
      }),
      this.prisma.reservationSnapshot.aggregate({
        where: { hotelId, checkIn: true, checkOut: false },
        _count: true,
        _max: { updatedAt: true },
      }),
      this.prisma.room.aggregate({
        _count: true,
        _max: { updatedAt: true, cleaningDeclaredAt: true },
      }),
      this.prisma.roomSuggestionLock.aggregate({
        where: { hotelId },
        _count: true,
        _max: { updatedAt: true },
      }),
      this.prisma.roomHold.aggregate({
        where: { hotelId },
        _count: true,
        _max: { updatedAt: true },
      }),
      this.prisma.roomAutoAssignment.aggregate({
        where: { hotelId, preview: false },
        _count: true,
        _max: { updatedAt: true },
      }),
    ]).then(([arrivals, inHouse, rooms, locks, holds, auto]) =>
      [
        arrivals._count,
        arrivals._max.updatedAt?.toISOString() ?? '',
        inHouse._count,
        inHouse._max.updatedAt?.toISOString() ?? '',
        rooms._count,
        rooms._max.updatedAt?.toISOString() ?? '',
        rooms._max.cleaningDeclaredAt?.toISOString() ?? '',
        locks._count,
        locks._max.updatedAt?.toISOString() ?? '',
        holds._count,
        holds._max.updatedAt?.toISOString() ?? '',
        auto._count,
        auto._max.updatedAt?.toISOString() ?? '',
        readinessWeight(),
        this.refusalCount,
      ].join('|'),
    );
  }

  private async loadBoard(hid: string, auto?: { now: EmmaRoomsNow; ownGuests: ReadonlySet<string> }) {
    const today = todayIsoDate();
    const todayDate = dateOnlyFromIso(today);
    const arrivals: ArrivalRow[] = await this.prisma.reservationSnapshot.findMany({
      where: this.checkInListWhere(hid),
      select: {
        reservationId: true,
        roomId: true,
        arrivalDate: true,
        departureDate: true,
        nightsStay: true,
        roomType: true,
        tier: true,
        numPax: true,
        checkIn: true,
        checkOut: true,
        checkInQueue: true,
        sensitiveEnc: true,
        detailFetchedAt: true,
      },
    });
    const stays = new Map(
      arrivals.map((row) => [
        row.reservationId,
        { arrivalDate: formatHotelDateOnly(row.arrivalDate), departureDate: formatHotelDateOnly(row.departureDate) },
      ]),
    );

    const lockRows = await this.prisma.roomSuggestionLock.findMany({
      where: { hotelId: hid },
      orderBy: { updatedAt: 'asc' },
    });
    const { assigned, picks, dropped } = sortLocks(arrivals, lockRows, Date.now());

    // Rooms the server is writing to EMMA right now, or wrote after the last sync had read EMMA.
    const pendingRooms: Array<{ reservationId: string; room: string }> = [];
    const ledger = await this.prisma.roomAutoAssignment.findMany({
      where: { hotelId: hid, preview: false, updatedAt: { gte: new Date(Date.now() - ACCEPTED_MS) } },
      select: { reservationId: true, roomNumber: true, previousRoom: true, pendingRoom: true, assignedAt: true, state: true },
    });
    for (const row of ledger) {
      if (row.pendingRoom) pendingRooms.push({ reservationId: row.reservationId, room: row.pendingRoom });
      const shown = assigned.get(row.reservationId) ?? null;
      const fresh = Date.now() - row.assignedAt.getTime() < ACCEPTED_MS;
      if (!auto && row.roomNumber && row.state !== 'person' && fresh && shown === row.previousRoom) {
        if (stays.has(row.reservationId)) assigned.set(row.reservationId, row.roomNumber);
      }
    }
    for (const id of auto?.ownGuests ?? []) assigned.delete(id);

    const lastDeparture = [...stays.values()].reduce(
      (max, stay) => (stay.departureDate > max ? stay.departureDate : max),
      today,
    );
    const stored = await this.prisma.reservationSnapshot.findMany({
      where: {
        hotelId: hid,
        roomId: { not: null },
        checkOut: false,
        arrivalDate: { lte: dateOnlyFromIso(lastDeparture) },
        departureDate: { gte: todayDate },
        // A booking that is due but on no EMMA list any more is cancelled or a no-show.
        OR: [
          { checkIn: true },
          { inTodayArrivals: true },
          { checkInQueue: true },
          { arrivalDate: { gt: todayDate } },
        ],
      },
      select: {
        reservationId: true,
        roomId: true,
        arrivalDate: true,
        departureDate: true,
        checkIn: true,
        checkOut: true,
      },
    });
    const arrivalIds = new Set(arrivals.map((row) => row.reservationId));
    const occupying: OccupyingRow[] = [
      ...stored.filter((row) => !arrivalIds.has(row.reservationId)),
      ...arrivals.flatMap((row) => {
        const roomId = assigned.get(row.reservationId);
        return roomId ? [{ ...row, roomId }] : [];
      }),
    ];

    // Rooms only EMMA knows about yet: bookings and check-ins since the last sync.
    const onlyInEmma = new Set(auto?.now.otherRooms ?? []);
    for (const row of auto?.now.arrivals.values() ?? []) {
      if (row.room && !stays.has(row.reservationId)) onlyInEmma.add(row.room);
    }
    for (const row of occupying) onlyInEmma.delete(canonicalRoom(row.roomId!));

    const [counts, countries, inventory, holdRows, postponed] = await Promise.all([
      this.previousStayCounts(hid, todayDate),
      this.guestCountries(hid, arrivals),
      this.inventory(occupying, today),
      this.holds.current(hid),
      this.prisma.roomCleaningDeferral.findMany({
        where: { clearedAt: null, deferredUntil: { gt: todayDate } },
        select: { room: { select: { roomNumber: true } } },
      }),
    ]);
    const holds = holdRows.map(holdRules);
    const sensitive = new Map(
      arrivals.map((row) => [row.reservationId, decryptSensitivePayload(this.cipher, row.sensitiveEnc)]),
    );
    const groups = groupKeys(sensitive);
    const guests = arrivals.map((row): RoomSuggestGuest => {
      const payload = sensitive.get(row.reservationId) ?? null;
      const name = payload?.mainGuestName ?? null;
      const key = repeatGuestNameKey(name);
      return {
        reservationId: row.reservationId,
        guestName: name,
        roomType: row.roomType,
        nights: row.nightsStay,
        numPax: row.numPax,
        children: payload?.numPax2 ?? 0,
        babies: (payload?.numPax3 ?? 0) + (payload?.numPax4 ?? 0),
        vipDesc: payload?.vipDesc ?? null,
        tier: row.tier,
        country: countries.get(row.reservationId) ?? null,
        previousStays: key ? (counts.get(key) ?? 0) : 0,
        assignedRoom: assigned.get(row.reservationId) ?? null,
        groupKey: groups.get(row.reservationId) ?? null,
        waiting: row.checkInQueue,
      };
    });

    const refusedFor = this.refusedRooms(hid);
    const blockedRoomsByGuest: Record<string, string[]> = {};
    for (const [reservationId, stay] of stays) {
      // Refused to others, or shown a little late: whoever has the room in EMMA has it.
      const own = auto?.now.arrivals.get(reservationId)?.room;
      blockedRoomsByGuest[reservationId] = [
        ...occupying
          .filter(
            (row) =>
              row.reservationId !== reservationId &&
              formatHotelDateOnly(row.arrivalDate) < stay.departureDate &&
              formatHotelDateOnly(row.departureDate) > stay.arrivalDate,
          )
          .map((row) => canonicalRoom(row.roomId!)),
        ...roomsHeldForStay(stay, holds),
        ...pendingRooms.flatMap((row) => (row.reservationId === reservationId ? [] : [row.room])),
        ...onlyInEmma,
        ...refusedFor(reservationId).filter((room) => room !== own),
      ];
    }

    // A room picked by hand stays reserved for that guest, unless it is no longer possible.
    const chosen = new Map<string, RoomSuggestion>();
    const heldRooms: Record<string, string> = {};
    const takenRooms = new Set(assigned.values());
    const roomByNumber = new Map(inventory.map((room) => [room.roomNumber, room]));
    for (const lock of picks) {
      const number = canonicalRoom(lock.roomNumber);
      const room = roomByNumber.get(number);
      const guest = guests.find((row) => row.reservationId === lock.reservationId)!;
      const possible =
        room &&
        !takenRooms.has(number) &&
        room.status !== DerivedRoomStatus.OUT_OF_ORDER &&
        !(room.occupiedNow && !room.departsToday) &&
        !blockedRoomsByGuest[lock.reservationId]?.includes(number) &&
        (lock.kind !== 'now' || isReady(room));
      if (!possible) {
        dropped.push(lock.id);
        continue;
      }
      takenRooms.add(number);
      heldRooms[lock.reservationId] = number;
      chosen.set(lock.reservationId, chosenSuggestion(lock, guest, room));
    }
    if (dropped.length) {
      await this.prisma.roomSuggestionLock.deleteMany({ where: { id: { in: dropped } } });
    }

    const previous =
      this.previousPlan?.hotelId === hid && this.previousPlan.day === today ? this.previousPlan.rooms : undefined;
    const tomorrow = new Date(todayDate);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const tonight = { arrivalDate: today, departureDate: formatHotelDateOnly(tomorrow) };
    return {
      stays,
      chosen,
      figures: roomAutoFigures(
        inventory,
        new Set(roomsHeldForStay(tonight, holds)),
        new Set(postponed.map((row) => canonicalRoom(row.room.roomNumber))),
      ),
      input: {
        guests,
        rooms: inventory,
        blockedRoomsByGuest,
        heldRooms,
        previousPlan: previous,
        readinessWeight: readinessWeight(),
      },
    };
  }

  private async guestCountries(hotelId: string, arrivals: ArrivalRow[]): Promise<Map<string, string | null>> {
    const missing: string[] = [];
    const current = new Set<string>();
    for (const row of arrivals) {
      if (!row.detailFetchedAt) continue;
      const key = `${hotelId}|${row.reservationId}`;
      current.add(key);
      if (this.countries.get(key)?.fetchedAt !== row.detailFetchedAt.getTime()) missing.push(row.reservationId);
    }
    for (let i = 0; i < missing.length; i += DETAIL_CHUNK) {
      const rows = await this.prisma.reservationSnapshot.findMany({
        where: { hotelId, reservationId: { in: missing.slice(i, i + DETAIL_CHUNK) } },
        select: { reservationId: true, detailEnc: true, detailFetchedAt: true },
      });
      for (const row of rows) {
        const detail = row.detailEnc ? decryptDetailBundle(this.cipher, row.detailEnc) : null;
        this.countries.set(`${hotelId}|${row.reservationId}`, {
          fetchedAt: row.detailFetchedAt?.getTime() ?? 0,
          country: countryFromDetail(detail?.guests),
        });
      }
    }
    for (const key of this.countries.keys()) {
      if (key.startsWith(`${hotelId}|`) && !current.has(key)) this.countries.delete(key);
    }
    return new Map(
      arrivals.map((row) => [
        row.reservationId,
        this.countries.get(`${hotelId}|${row.reservationId}`)?.country ?? null,
      ]),
    );
  }

  private releaseRoom(hotelId: string, roomNumber: string, exceptReservationId: string) {
    return this.prisma.roomSuggestionLock.deleteMany({
      where: { hotelId, roomNumber: canonicalRoom(roomNumber), reservationId: { not: exceptReservationId } },
    });
  }

  private upsertLock(hotelId: string, suggestion: RoomSuggestion, kind: LockKind) {
    const { reservationId, ...data } = lockData(suggestion, kind);
    return this.prisma.roomSuggestionLock.upsert({
      where: { hotelId_reservationId: { hotelId, reservationId } },
      create: { hotelId, reservationId, ...data },
      update: data,
    });
  }

  private async findSnapshot(hotelId: string, reservationId: string) {
    const rows = await this.findSnapshots(hotelId, [reservationId]);
    return rows.find((row) => row.reservationId === reservationId.trim()) ?? rows[0] ?? null;
  }

  /** EMMA writes reservation numbers with and without leading zeros. */
  private findSnapshots(hotelId: string, reservationIds: string[]) {
    const ids = new Set<string>();
    for (const value of reservationIds) {
      const raw = value.trim();
      if (!raw) continue;
      const stripped = raw.replace(/^0+/, '') || raw;
      ids.add(raw).add(stripped);
      if (/^\d+$/.test(stripped)) ids.add(stripped.padStart(10, '0'));
    }
    return this.prisma.reservationSnapshot.findMany({
      where: { hotelId, reservationId: { in: [...ids] } },
      select: { reservationId: true, roomId: true, checkIn: true, checkOut: true },
    });
  }

  private async previousStayCounts(hotelId: string, today: Date): Promise<Map<string, number>> {
    const day = formatHotelDateOnly(today);
    if (this.nameCache && this.nameCache.hotelId === hotelId && this.nameCache.day === day) {
      return this.nameCache.counts;
    }
    const key = `${hotelId}|${day}|${NAME_CACHE_DAY}`;
    if (this.nameInflight?.key === key) return this.nameInflight.promise;
    const promise = this.prisma.reservationSnapshot
      .findMany({
        where: { hotelId, departureDate: { lt: today } },
        select: { sensitiveEnc: true },
      })
      .then((past) => {
        const counts = new Map<string, number>();
        for (const row of past) {
          const name = decryptSensitivePayload(this.cipher, row.sensitiveEnc)?.mainGuestName;
          if (!name) continue;
          const normalized = repeatGuestNameKey(name);
          if (!normalized) continue;
          counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
        }
        this.nameCache = { day, hotelId, counts };
        return counts;
      })
      .finally(() => {
        if (this.nameInflight?.key === key) this.nameInflight = null;
      });
    this.nameInflight = { key, promise };
    return promise;
  }

  private async inventory(
    occupying: OccupyingRow[],
    today: string,
  ): Promise<RoomSuggestRoom[]> {
    const dbRooms = await this.prisma.room.findMany({
      select: {
        roomNumber: true,
        outOfOrder: true,
        cleaningDeclaredAt: true,
        metadata: true,
        inspections: {
          orderBy: { inspectedAt: 'desc' },
          take: 3,
          select: { passed: true, inspectedAt: true },
        },
        checklistStates: {
          take: 1,
          select: { tasks: { select: { status: true } } },
        },
      },
    });
    const occupancy = roomOccupancy(occupying, today);
    const byNumber = new Map<string, RoomSuggestRoom>();
    for (const room of dbRooms) {
      const roomNumber = String(parseInt(room.roomNumber, 10));
      const emma = readEmmaMetadata(room.metadata);
      const tasks = room.checklistStates[0]?.tasks ?? [];
      const status = this.roomStatus.derive(
        room,
        tasks.map((task) => ({ status: task.status as ChecklistTaskStatus })),
        room.inspections,
        emma,
      );
      const occ = occupancy.get(roomNumber);
      byNumber.set(roomNumber, {
        roomNumber,
        status: room.outOfOrder ? DerivedRoomStatus.OUT_OF_ORDER : status,
        occupiedNow: occ?.occupiedNow ?? false,
        departsToday: occ?.departsToday ?? false,
      });
    }
    for (const roomNumber of allHotelRoomNumbers()) {
      if (byNumber.has(roomNumber)) continue;
      const occ = occupancy.get(roomNumber);
      byNumber.set(roomNumber, {
        roomNumber,
        status: DerivedRoomStatus.DIRTY,
        occupiedNow: occ?.occupiedNow ?? false,
        departsToday: occ?.departsToday ?? false,
      });
    }
    return [...byNumber.values()];
  }
}

function countryFromDetail(guests: Record<string, unknown>[] | undefined): string | null {
  if (!guests?.length) return null;
  const main =
    guests.find((guest) => guest.MainGuest === true || guest.MainGuest === 'X') ??
    guests.find((guest) => String(guest.GuestId ?? '').trim() === '01') ??
    guests[0];
  const value = main?.Country ?? main?.Nationality;
  if (value == null) return null;
  const text = String(value).trim();
  return text.length ? text : null;
}

/**
 * Splits the stored locks: rooms already written to EMMA, rooms picked by hand, and leftovers.
 * A room in the last sync always wins; without one, a fresh "accepted" fills the gap until EMMA
 * has been read again.
 */
export function sortLocks(
  arrivals: Array<Pick<ArrivalRow, 'reservationId' | 'roomId'>>,
  locks: RoomSuggestionLock[],
  now: number,
): { assigned: Map<string, string>; picks: RoomSuggestionLock[]; dropped: string[] } {
  const assigned = new Map<string, string>();
  for (const row of arrivals) {
    if (row.roomId) assigned.set(row.reservationId, canonicalRoom(row.roomId));
  }
  const known = new Set(arrivals.map((row) => row.reservationId));
  const picks: RoomSuggestionLock[] = [];
  const dropped: string[] = [];
  for (const lock of locks) {
    const accepted = lock.kind === 'accepted';
    const fresh = now - lock.updatedAt.getTime() < ACCEPTED_MS;
    const room = assigned.get(lock.reservationId);
    if (!known.has(lock.reservationId)) dropped.push(lock.id);
    else if (accepted && fresh && (!room || room === canonicalRoom(lock.roomNumber))) {
      assigned.set(lock.reservationId, canonicalRoom(lock.roomNumber));
    } else if (accepted || room) dropped.push(lock.id);
    else picks.push(lock);
  }
  return { assigned, picks, dropped };
}

/** Reservations that belong together: same booking file, same group, or the same guest name twice. */
export function groupKeys(
  payloads: Map<string, Pick<ReservationSensitivePayload, 'bookingFileId' | 'groupId' | 'mainGuestName'> | null>,
): Map<string, string> {
  const id = (value: string | null | undefined) => (value ?? '').trim().replace(/^0+/, '');
  const rules: Array<[string, (row: NonNullable<ReturnType<typeof payloads.get>>) => string]> = [
    ['file', (row) => id(row.bookingFileId)],
    ['group', (row) => id(row.groupId)],
    ['name', (row) => repeatGuestNameKey(row.mainGuestName)],
  ];
  const result = new Map<string, string>();
  for (const [prefix, valueOf] of rules) {
    const members = new Map<string, string[]>();
    for (const [reservationId, row] of payloads) {
      const value = row ? valueOf(row) : '';
      if (value) members.set(value, [...(members.get(value) ?? []), reservationId]);
    }
    for (const [value, ids] of members) {
      if (ids.length < 2) continue;
      for (const reservationId of ids) {
        if (!result.has(reservationId)) result.set(reservationId, `${prefix}:${value}`);
      }
    }
  }
  return result;
}

function readinessWeight(): number {
  return hotelLocalHour(new Date()) >= CHECK_IN_HOUR ? READINESS_WEIGHT_FROM_CHECK_IN : 1;
}

function isReady(room: RoomSuggestRoom): boolean {
  return !room.occupiedNow && (room.status === 'CLEAN' || room.status === 'INSPECTED');
}

function sameReservation(a: string, b: string): boolean {
  const strip = (value: string) => value.trim().replace(/^0+/, '') || value;
  return a === b || strip(a) === strip(b);
}

function acceptedSuggestion(reservationId: string, roomNumber: string): RoomSuggestion {
  return {
    reservationId,
    roomNumber,
    floor: floorFromRoomNumber(roomNumber),
    category: physicalRoomCategory(roomNumber),
    bookedCategory: 'standard',
    readyNow: true,
    reasons: [],
  };
}

function lockData(suggestion: RoomSuggestion, kind: LockKind) {
  return {
    reservationId: suggestion.reservationId,
    roomNumber: canonicalRoom(suggestion.roomNumber),
    kind,
    floor: suggestion.floor,
    category: suggestion.category,
    bookedCategory: suggestion.bookedCategory,
    readyNow: suggestion.readyNow,
    reasons: JSON.stringify(suggestion.reasons),
  };
}

/** A room picked by hand, with the state the room has now and not when it was picked. */
function chosenSuggestion(lock: RoomSuggestionLock, guest: RoomSuggestGuest, room: RoomSuggestRoom): RoomSuggestion {
  let reasons: RoomSuggestReason[] = [];
  try {
    const parsed = JSON.parse(lock.reasons) as unknown;
    if (Array.isArray(parsed)) {
      reasons = parsed.filter((item): item is RoomSuggestReason => typeof item === 'string' && item !== 'not_ready');
    }
  } catch {
    reasons = [];
  }
  const readyNow = isReady(room);
  return {
    reservationId: lock.reservationId,
    roomNumber: room.roomNumber,
    floor: floorFromRoomNumber(room.roomNumber),
    category: physicalRoomCategory(room.roomNumber),
    bookedCategory: bookedRoomCategory(guest.roomType),
    readyNow,
    roomStatus: room.status,
    stillOccupied: room.occupiedNow === true,
    reasons: readyNow ? reasons : [...reasons, 'not_ready'],
  };
}

function roomOccupancy(
  rows: OccupyingRow[],
  today: string,
): Map<string, { occupiedNow: boolean; departsToday: boolean }> {
  const map = new Map<string, { occupiedNow: boolean; departsToday: boolean }>();
  for (const row of rows) {
    if (!row.roomId || row.checkOut || !row.checkIn) continue;
    const arrival = formatHotelDateOnly(row.arrivalDate);
    const departure = formatHotelDateOnly(row.departureDate);
    if (arrival > today || departure < today) continue;
    const roomNumber = String(parseInt(row.roomId, 10));
    const prev = map.get(roomNumber);
    map.set(roomNumber, {
      occupiedNow: true,
      departsToday: (prev?.departsToday ?? false) || departure === today,
    });
  }
  return map;
}
