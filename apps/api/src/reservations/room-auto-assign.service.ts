import { ConflictException, Inject, Injectable, Logger, forwardRef } from '@nestjs/common';
import { PrintJobKind, PrintJobStatus, type RoomAutoAssignment } from '@prisma/client';
import {
  canonicalRoom,
  roomAutoHours,
  roomAutoSteps,
  type EmmaRoomState,
  type RoomAutoDto,
  type RoomAutoProblem,
  type RoomAutoStep,
} from '@housekeeping/shared';
import { EmmaBackupModeService } from '../emma/emma-backup-mode.service';
import type { EmmaRoomAssignmentResult, EmmaRoomsNow } from '../emma/emma-room-assignment';
import { EmmaService } from '../emma/emma.service';
import { PrismaService } from '../prisma/prisma.service';
import { dateOnlyFromIso, todayIsoDate } from './reservation-sensitive';
import { hotelIdOrDefault } from './room-holds.service';
import { RoomSuggestionService } from './room-suggestion.service';

/**
 * What an admin has set. The first version had its own switch for the front office under
 * `roomAutoAssign`; it no longer counts, so the assignment starts with the update.
 */
const SETTINGS_KEY = 'guestRoomAutoAssign';
/** The reservations are synced every 3 minutes. Older than this, the plan would be guesswork. */
const SYNC_MAX_AGE_MS = 12 * 60_000;
/** A run ends after this many rooms EMMA did not take over. */
const MAX_FAILURES = 3;
const KEEP_ROWS_DAYS = 14;
/**
 * A guest keeps the room, so it is replaced only when it cannot be used for a while. Housekeeping
 * and EMMA put things right within a few minutes, and that is no reason to move anybody.
 */
const UNUSABLE_FOR_MS = 9 * 60_000;

type LedgerRow = RoomAutoAssignment;

/**
 * Gives arriving guests a room in EMMA by itself. The rules are in `room-auto-assign.ts` of the
 * shared package; this service keeps the list of the rooms it gave (`RoomAutoAssignment`).
 *
 * Every other room counts as given by a person. As soon as EMMA shows another room than the list,
 * the reservation belongs to a person as well and is never touched again.
 */
@Injectable()
export class RoomAutoAssignService {
  private readonly log = new Logger(RoomAutoAssignService.name);
  private running: Promise<void> | null = null;
  private problem: RoomAutoProblem | null = null;
  /** Guests who cannot use their room, and since when: "reservation room" → time. */
  private unusable = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly suggestions: RoomSuggestionService,
    @Inject(forwardRef(() => EmmaService))
    private readonly emma: EmmaService,
    @Inject(forwardRef(() => EmmaBackupModeService))
    private readonly backupMode: EmmaBackupModeService,
  ) {}

  /* ---------- For the website and the extension ---------- */

  async overview(hotelId?: string): Promise<RoomAutoDto> {
    const hid = hotelIdOrDefault(hotelId);
    const [enabled, plan, rows] = await Promise.all([
      this.enabled(),
      this.suggestions.plan(hid),
      this.prisma.roomAutoAssignment.findMany({
        where: { hotelId: hid, roomNumber: { not: null }, state: { in: ['auto', 'kept'] }, preview: false },
      }),
    ]);
    const assigned = new Map(plan.assigned.map((row) => [row.reservationId, row]));
    const rooms = rows.flatMap((row): RoomAutoDto['rooms'] => {
      const guest = assigned.get(row.reservationId);
      if (!guest || guest.roomNumber !== row.roomNumber) return [];
      return [
        {
          reservationId: row.reservationId,
          guestName: guest.guestName,
          roomType: guest.roomType,
          nights: guest.nights,
          numPax: guest.numPax,
          children: guest.children,
          roomNumber: row.roomNumber!,
          previousRoom: row.previousRoom,
          assignedAt: row.assignedAt.toISOString(),
          roomStatus: guest.roomStatus,
          stillOccupied: guest.stillOccupied,
          kept: row.state === 'kept',
          waiting: guest.waiting,
        },
      ];
    });
    return {
      enabled,
      figures: { ...plan.figures, withoutRoom: plan.items.length },
      rooms,
      problem: enabled && this.hours().open ? this.problem : null,
    };
  }

  /** An admin switches it on or off. Off: rooms already given stay as they are. */
  async change(enabled: boolean, userId: string): Promise<void> {
    const next = { enabled, setAt: new Date().toISOString(), setBy: userId };
    const row = (await this.prisma.hotelSettings.findFirst()) ?? (await this.prisma.hotelSettings.create({ data: {} }));
    await this.prisma.hotelSettings.update({
      where: { id: row.id },
      data: { settings: { ...asRecord(row.settings), [SETTINGS_KEY]: next } as object },
    });
    this.log.log(`[Room auto assign] ${enabled ? 'on' : 'off'}`);
    // A run that is still going has read the old setting.
    if (enabled) void Promise.resolve(this.running).then(() => this.run());
  }

  /** A person wants to keep the room, or lets the server decide again. */
  async keep(reservationId: string, roomNumber: string, keep: boolean, userId: string, hotelId?: string): Promise<void> {
    const { count } = await this.prisma.roomAutoAssignment.updateMany({
      where: {
        hotelId: hotelIdOrDefault(hotelId),
        reservationId: reservationId.trim(),
        roomNumber: canonicalRoom(roomNumber),
        // While the guest is being moved, this room is gone the next second.
        pendingRoom: null,
        // A colleague may have been faster; the result is the same.
        state: { in: ['auto', 'kept'] },
      },
      data: { state: keep ? 'kept' : 'auto', keptByUserId: keep ? userId : null },
    });
    if (!count) throw new ConflictException('The room of this guest has changed');
  }

  /* ---------- The run every few minutes ---------- */

  /** One run at a time; a second call waits for the running one. */
  run(): Promise<void> {
    this.running ??= this.runOnce()
      .catch((err: Error) => {
        this.report('emma');
        this.log.warn(`[Room auto assign] stopped: ${err.message}`);
      })
      .finally(() => {
        this.running = null;
      });
    return this.running;
  }

  private async runOnce(): Promise<void> {
    if (!(await this.mayWrite())) return;
    if ((await this.backupMode.getState()).active) return this.report('backup');
    if (!(await this.syncIsFresh())) return this.report('sync');

    const hotelId = hotelIdOrDefault();
    const today = todayIsoDate();
    const now = await this.emma.fetchRoomsNow(hotelId, today);
    // Without the queue and the house nobody can say which rooms are empty.
    if (!now.otherRooms) return this.report('emma');

    const work = await this.compareWithEmma(hotelId, today, now);
    const board = await this.suggestions.boardForAuto(hotelId, now, new Set(Object.keys(work.own)));

    // Whoever is not on EMMA's Arrivals tab waits at the desk, is checked in or has cancelled.
    const leaveAlone = new Set(work.leaveAlone);
    for (const guest of board.input.guests) {
      const live = now.arrivals.get(guest.reservationId);
      if (!live || live.closed || live.waiting || live.checkedIn) leaveAlone.add(guest.reservationId);
    }

    const planned = roomAutoSteps({
      ...board.input,
      own: work.own,
      settled: work.settled,
      leaveAlone,
      figures: board.figures,
      hour: this.hours().hour,
    });
    const steps = this.withoutHaste(planned);
    const picked = board.input.heldRooms;
    let failures = 0;
    for (const step of steps) {
      if (!(await this.mayWrite())) return;
      if (step.from) {
        this.log.log(
          `[Room auto assign] reservation=${step.reservationId} ${step.from}→${step.to}: ${step.problem}`,
        );
      }
      const result = await this.write(hotelId, today, step, picked[step.reservationId] === step.to);
      if (!result || result.outcome === 'assigned') continue;
      // A guest who has moved to the queue or a room somebody else took is no fault of EMMA's.
      const failed = result.outcome === 'refused' || result.why === 'unclear';
      if (failed && ++failures >= MAX_FAILURES) return this.report('emma');
    }
    if (failures === 0) this.problem = null;
    else this.report('emma');
  }

  /** Leaves out guests whose room has been unusable for only a few minutes. */
  private withoutHaste(steps: RoomAutoStep[]): RoomAutoStep[] {
    const now = this.time();
    const before = this.unusable;
    this.unusable = new Map();
    return steps.filter((step) => {
      if (!step.from) return true;
      const key = `${step.reservationId} ${step.from}`;
      const since = before.get(key) ?? now;
      this.unusable.set(key, since);
      return now - since >= UNUSABLE_FOR_MS;
    });
  }

  /** Compares the list with EMMA and says which rooms are the server's own. */
  private async compareWithEmma(hotelId: string, today: string, now: EmmaRoomsNow) {
    // Left over from the first version, which could also only show what it would do.
    await this.prisma.roomAutoAssignment.deleteMany({ where: { hotelId, preview: true } });
    const rows = await this.prisma.roomAutoAssignment.findMany({ where: { hotelId } });
    const printed = await this.printedCards(today);
    const own: Record<string, string> = {};
    const leaveAlone = new Set<string>();
    let settled = 0;
    for (const stored of rows) {
      const live = now.arrivals.get(stored.reservationId);
      // Not on the Arrivals tab any more: nothing to do, and the room is none of our business now.
      if (!live) continue;
      const row = await this.reconcile(stored, live);
      if (!row) continue;
      if (row.state === 'person') leaveAlone.add(row.reservationId);
      else if (row.state === 'kept' || live.noMove || live.closed || printed.has(row.reservationId)) settled += 1;
      else own[row.reservationId] = row.roomNumber!;
    }
    return { own, leaveAlone, settled };
  }

  /** Null = the row is gone: the first room never arrived in EMMA. */
  private async reconcile(row: LedgerRow, live: EmmaRoomState): Promise<LedgerRow | null> {
    if (row.state === 'person') return row;
    const update = (data: Partial<LedgerRow>) =>
      this.prisma.roomAutoAssignment.update({ where: { id: row.id }, data });
    if (live.room && live.room === row.pendingRoom) {
      return update({
        roomNumber: row.pendingRoom,
        previousRoom: row.roomNumber,
        pendingRoom: null,
        assignedAt: new Date(),
      });
    }
    if (live.room && live.room === row.roomNumber) return row.pendingRoom ? update({ pendingRoom: null }) : row;
    if (!live.room && !row.roomNumber) {
      await this.prisma.roomAutoAssignment.delete({ where: { id: row.id } });
      return null;
    }
    // Somebody gave the guest another room or took ours away.
    this.log.log(`[Room auto assign] reservation=${row.reservationId}: room changed by a person`);
    return update({ state: 'person', pendingRoom: null });
  }

  private async printedCards(today: string): Promise<Set<string>> {
    const jobs = await this.prisma.printJob.findMany({
      where: {
        kind: PrintJobKind.REGISTRATION_CARD,
        reservationId: { not: null },
        status: { not: PrintJobStatus.FAILED },
        // The hotel is up to two hours ahead of UTC; a few hours too many do no harm.
        createdAt: { gte: new Date(dateOnlyFromIso(today).getTime() - 3 * 60 * 60_000) },
      },
      select: { reservationId: true },
    });
    return new Set(jobs.map((job) => job.reservationId!.trim()));
  }

  /** Null = nothing was tried, because a person or another run was faster. */
  private async write(
    hotelId: string,
    dayIso: string,
    step: RoomAutoStep,
    picked: boolean,
  ): Promise<EmmaRoomAssignmentResult | null> {
    const { reservationId, from, to } = step;
    // Noted first: if the server stops in the middle, the next run finds out in EMMA what happened.
    const noted = from
      ? await this.prisma.roomAutoAssignment.updateMany({
          where: { hotelId, reservationId, state: 'auto', roomNumber: from, pendingRoom: null },
          data: { pendingRoom: to },
        })
      : await this.prisma.roomAutoAssignment.createMany({
          data: [{ hotelId, reservationId, pendingRoom: to, state: picked ? 'kept' : 'auto' }],
          skipDuplicates: true,
        });
    if (!noted.count) return null;
    const result = await this.emma.assignGuestRoom({ hotelId, reservationId, dayIso, from, to });
    if (result.outcome === 'refused') {
      this.suggestions.noteRefusals(hotelId, [{ reservationId, roomNumber: to, message: result.message }]);
    }
    await this.settle(hotelId, step, result);
    return result;
  }

  private async settle(hotelId: string, step: RoomAutoStep, result: EmmaRoomAssignmentResult): Promise<void> {
    const where = { hotelId_reservationId: { hotelId, reservationId: step.reservationId } };
    if (result.outcome === 'assigned') {
      await this.prisma.roomAutoAssignment.update({
        where,
        data: {
          roomNumber: step.to,
          previousRoom: step.from,
          pendingRoom: null,
          assignedAt: new Date(),
          ...(step.from ? { moves: { increment: 1 } } : {}),
        },
      });
      await this.suggestions.noteServerRoom(hotelId, step.reservationId, step.to);
      return;
    }
    if (result.outcome === 'refused' && result.room === undefined) return; // The next run compares with EMMA.
    // An unclear answer says nothing about the room.
    const unclear = result.outcome === 'blocked' && result.why === 'unclear';
    if (step.from && (unclear || result.room === step.from)) {
      await this.prisma.roomAutoAssignment.update({ where, data: { pendingRoom: null } });
    } else if (!result.room && (!step.from || result.outcome === 'refused')) {
      // Still without a room, so the guest is open again.
      await this.prisma.roomAutoAssignment.delete({ where });
    } else {
      await this.prisma.roomAutoAssignment.update({ where, data: { pendingRoom: null, state: 'person' } });
    }
  }

  /* ---------- Small things ---------- */

  async purge(): Promise<void> {
    const before = new Date(Date.now() - KEEP_ROWS_DAYS * 24 * 60 * 60_000);
    await this.prisma.roomAutoAssignment.deleteMany({ where: { updatedAt: { lt: before } } });
  }

  /** Overridden in tests. */
  protected hours() {
    return roomAutoHours();
  }

  /** Overridden in tests. */
  protected time() {
    return Date.now();
  }

  private async mayWrite(): Promise<boolean> {
    return this.hours().open && (await this.enabled());
  }

  private report(code: RoomAutoProblem['code']): void {
    if (this.problem?.code !== code) this.log.warn(`[Room auto assign] paused: ${code}`);
    this.problem = this.problem?.code === code ? this.problem : { code, at: new Date().toISOString() };
  }

  private async syncIsFresh(): Promise<boolean> {
    const last = await this.prisma.reservationSyncRun.findFirst({
      where: { status: 'ok' },
      orderBy: { startedAt: 'desc' },
      select: { startedAt: true },
    });
    return last != null && Date.now() - last.startedAt.getTime() < SYNC_MAX_AGE_MS;
  }

  /**
   * On until an admin switches it off. Only on the hotel's server: a developer's computer that is
   * signed in to EMMA must not give out rooms by itself.
   */
  private async enabled(): Promise<boolean> {
    const row = await this.prisma.hotelSettings.findFirst({ select: { settings: true } });
    const { enabled } = asRecord(asRecord(row?.settings)[SETTINGS_KEY]);
    return typeof enabled === 'boolean' ? enabled : process.env.NODE_ENV === 'production';
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? { ...(value as Record<string, unknown>) } : {};
}
