import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, forwardRef } from '@nestjs/common';
import { PrintJobKind, PrintJobStatus, type RoomAutoAssignment } from '@prisma/client';
import {
  canonicalRoom,
  roomAutoHours,
  roomAutoSteps,
  suggestRoomForReservation,
  type EmmaRoomState,
  type RoomAutoDto,
  type RoomAutoProblem,
  type RoomAutoStep,
  type RoomAutoTestStep,
} from '@housekeeping/shared';
import { EmmaBackupModeService } from '../emma/emma-backup-mode.service';
import type { EmmaRoomAssignmentResult, EmmaRoomsNow } from '../emma/emma-room-assignment';
import { EmmaService } from '../emma/emma.service';
import { PrismaService } from '../prisma/prisma.service';
import { dateOnlyFromIso, todayIsoDate } from './reservation-sensitive';
import { hotelIdOrDefault } from './room-holds.service';
import { RoomSuggestionService } from './room-suggestion.service';

const SETTINGS_KEY = 'roomAutoAssign';
/** The reservations are synced every 3 minutes. Older than this, the plan would be guesswork. */
const SYNC_MAX_AGE_MS = 12 * 60_000;
/** A run ends after this many rooms EMMA did not take over. */
const MAX_FAILURES = 3;
/** EMMA refused this guest and room: do not ask again for a while. */
const REFUSED_MS = 2 * 60 * 60_000;
const KEEP_ROWS_DAYS = 14;

/** `live: false` = only show what would happen. */
type StoredSettings = { enabled: boolean; live: boolean; setAt?: string; setBy?: string };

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
  /** `reservation|room` → when EMMA refused it. */
  private readonly refused = new Map<string, number>();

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
    const [settings, plan, rows] = await Promise.all([
      this.settings(),
      this.suggestions.plan(hid),
      this.prisma.roomAutoAssignment.findMany({
        where: { hotelId: hid, roomNumber: { not: null }, state: { in: ['auto', 'kept'] } },
      }),
    ]);
    const preview = settings.enabled && !settings.live;
    const assigned = new Map(plan.assigned.map((row) => [row.reservationId, row]));
    const open = new Map(plan.items.map((row) => [row.reservationId, row]));
    const rooms = rows.flatMap((row): RoomAutoDto['rooms'] => {
      // A room only shown on this page belongs to a guest who has none in EMMA, all others to one who has it.
      const guest = row.preview ? open.get(row.reservationId) : assigned.get(row.reservationId);
      if (!guest || (row.preview && !preview)) return [];
      if ('roomNumber' in guest && guest.roomNumber !== row.roomNumber) return [];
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
          roomStatus: 'roomStatus' in guest ? guest.roomStatus : 'INSPECTED',
          stillOccupied: 'stillOccupied' in guest && guest.stillOccupied,
          kept: row.state === 'kept',
          waiting: guest.waiting,
          preview: row.preview,
        },
      ];
    });
    return {
      enabled: settings.enabled,
      preview,
      figures: {
        ...plan.figures,
        withoutRoom: plan.items.length - rooms.filter((row) => row.preview).length,
      },
      rooms,
      problem: settings.enabled && this.hours().open ? this.problem : null,
    };
  }

  /** The first time it is switched on, it only shows what it would do. `live` starts it for real. */
  async change(input: { enabled?: boolean; live?: boolean }, userId: string): Promise<void> {
    const before = await this.settings();
    const next: StoredSettings = {
      enabled: input.live === true || (input.enabled ?? before.enabled),
      live: before.live || input.live === true,
      setAt: new Date().toISOString(),
      setBy: userId,
    };
    const row = (await this.prisma.hotelSettings.findFirst()) ?? (await this.prisma.hotelSettings.create({ data: {} }));
    await this.prisma.hotelSettings.update({
      where: { id: row.id },
      data: { settings: { ...asRecord(row.settings), [SETTINGS_KEY]: next } as object },
    });
    this.log.log(`[Room auto assign] ${next.enabled ? (next.live ? 'on' : 'on, only showing') : 'off'}`);
    // A run that is still going has read the old setting.
    if (next.enabled) void Promise.resolve(this.running).then(() => this.run());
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
        preview: false,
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
    const settings = await this.settings();
    if (!settings.enabled || !this.hours().open) return;
    if ((await this.backupMode.getState()).active) return this.report('backup');
    if (!(await this.syncIsFresh())) return this.report('sync');

    const hotelId = hotelIdOrDefault();
    const today = todayIsoDate();
    const now = await this.emma.fetchRoomsNow(hotelId, today);
    // Without the queue and the house nobody can say which rooms are empty.
    if (!now.otherRooms) return this.report('emma');

    const work = settings.live
      ? await this.liveWork(hotelId, today, now)
      : await this.previewWork(hotelId, now);
    const board = await this.suggestions.boardForAuto(hotelId, now, new Set(Object.keys(work.movable)));

    // Whoever is not on EMMA's Arrivals tab waits at the desk, is checked in or has cancelled.
    const leaveAlone = new Set(work.leaveAlone);
    for (const guest of board.input.guests) {
      const live = now.arrivals.get(guest.reservationId);
      if (!live || live.closed || live.waiting || live.checkedIn) leaveAlone.add(guest.reservationId);
    }
    const blockedRoomsByGuest = { ...board.input.blockedRoomsByGuest };
    for (const [key, at] of this.refused) {
      const [id, room] = key.split('|') as [string, string];
      if (Date.now() - at > REFUSED_MS) this.refused.delete(key);
      else blockedRoomsByGuest[id] = [...(blockedRoomsByGuest[id] ?? []), room];
    }

    const steps = roomAutoSteps({
      ...board.input,
      blockedRoomsByGuest,
      movable: work.movable,
      settled: work.settled,
      leaveAlone,
      figures: board.figures,
      hour: this.hours().hour,
    });
    const picked = board.input.heldRooms;
    if (!settings.live) {
      for (const step of steps) await this.showOnly(hotelId, step);
      this.problem = null;
      return;
    }

    let failures = 0;
    for (const step of steps) {
      if (!(await this.mayWrite())) return;
      const result = await this.write(hotelId, today, step, picked[step.reservationId] === step.to);
      if (!result || result.outcome === 'assigned') continue;
      // A guest who has moved to the queue or a room somebody else took is no fault of EMMA's.
      const failed = result.outcome === 'refused' || result.why === 'unclear';
      if (failed && ++failures >= MAX_FAILURES) return this.report('emma');
    }
    if (failures === 0) this.problem = null;
    else this.report('emma');
  }

  /** Compares the list with EMMA and says which guests may still be moved. */
  private async liveWork(hotelId: string, today: string, now: EmmaRoomsNow) {
    await this.prisma.roomAutoAssignment.deleteMany({ where: { hotelId, preview: true } });
    const rows = await this.prisma.roomAutoAssignment.findMany({ where: { hotelId } });
    const printed = await this.printedCards(today);
    const movable: Record<string, { room: string; moves: number }> = {};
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
      else movable[row.reservationId] = { room: row.roomNumber!, moves: row.moves };
    }
    return { movable, leaveAlone, settled };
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
          where: { hotelId, reservationId, state: 'auto', roomNumber: from, pendingRoom: null, preview: false },
          data: { pendingRoom: to },
        })
      : await this.prisma.roomAutoAssignment.createMany({
          data: [{ hotelId, reservationId, pendingRoom: to, state: picked ? 'kept' : 'auto' }],
          skipDuplicates: true,
        });
    if (!noted.count) return null;
    const result = await this.emma.assignGuestRoom({ hotelId, reservationId, dayIso, from, to });
    if (result.outcome === 'refused') this.refused.set(`${reservationId}|${to}`, Date.now());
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
          ...(step.why === 'better' ? { moves: { increment: 1 } } : {}),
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

  /* ---------- Only showing ---------- */

  private async previewWork(hotelId: string, now: EmmaRoomsNow) {
    const rows = await this.prisma.roomAutoAssignment.findMany({ where: { hotelId } });
    const movable: Record<string, { room: string; moves: number }> = {};
    let settled = 0;
    const gone: string[] = [];
    for (const row of rows) {
      const live = now.arrivals.get(row.reservationId);
      if (!row.preview) {
        // Really given in the live test.
        if (live?.room && live.room === row.roomNumber) settled += 1;
      } else if (live && !live.room && !live.closed && row.roomNumber) {
        movable[row.reservationId] = { room: row.roomNumber, moves: row.moves };
      } else {
        gone.push(row.id);
      }
    }
    if (gone.length) await this.prisma.roomAutoAssignment.deleteMany({ where: { id: { in: gone } } });
    return { movable, leaveAlone: new Set<string>(), settled };
  }

  private async showOnly(hotelId: string, step: RoomAutoStep): Promise<void> {
    const data = { roomNumber: step.to, previousRoom: step.from, preview: true, assignedAt: new Date() };
    await this.prisma.roomAutoAssignment.upsert({
      where: { hotelId_reservationId: { hotelId, reservationId: step.reservationId } },
      create: { hotelId, reservationId: step.reservationId, ...data },
      update: { ...data, ...(step.why === 'better' ? { moves: { increment: 1 } } : {}) },
    });
  }

  /**
   * The live test with one guest: give the planned room, change it to another free one and back.
   * Works only while nothing is written to EMMA otherwise, and with the same checks as always.
   */
  async test(reservationId: string, hotelId?: string): Promise<{ steps: RoomAutoTestStep[] }> {
    const hid = hotelIdOrDefault(hotelId);
    const settings = await this.settings();
    if (!settings.enabled || settings.live) throw new BadRequestException('Only while nothing is written to EMMA');
    if (this.running) await this.running;
    const id = reservationId.trim();
    const row = await this.prisma.roomAutoAssignment.findUnique({
      where: { hotelId_reservationId: { hotelId: hid, reservationId: id } },
    });
    if (!row?.preview || !row.roomNumber) throw new NotFoundException('No room planned for this guest');

    const work = this.liveTest(hid, id, row.roomNumber);
    // No run in between; it would compare the list with a half-finished test.
    this.running = work.then(
      () => undefined,
      () => undefined,
    );
    try {
      return { steps: await work };
    } finally {
      this.running = null;
    }
  }

  private async liveTest(hotelId: string, reservationId: string, first: string): Promise<RoomAutoTestStep[]> {
    const today = todayIsoDate();
    const now = await this.emma.fetchRoomsNow(hotelId, today);
    const { input } = await this.suggestions.boardForAuto(hotelId, now, new Set());
    const second = suggestRoomForReservation({
      ...input,
      mode: 'now',
      reservationId,
      heldRooms: {},
      blockedRoomsByGuest: {
        ...input.blockedRoomsByGuest,
        [reservationId]: [...(input.blockedRoomsByGuest[reservationId] ?? []), first],
      },
    });
    await this.prisma.roomAutoAssignment.deleteMany({ where: { hotelId, reservationId, preview: true } });

    const steps: RoomAutoTestStep[] = [];
    const go = async (from: string | null, to: string) => {
      const result = await this.write(hotelId, today, { reservationId, from, to, why: 'first' }, false);
      const ok = result?.outcome === 'assigned';
      steps.push({ room: to, ok, message: result?.outcome === 'refused' ? result.message : null });
      return ok;
    };
    if (!(await go(null, first))) return steps;
    if (!second) return steps;
    if (await go(first, second.roomNumber)) await go(second.roomNumber, first);
    return steps;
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

  private async mayWrite(): Promise<boolean> {
    const settings = await this.settings();
    return settings.enabled && settings.live && this.hours().open;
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

  private async settings(): Promise<StoredSettings> {
    const row = await this.prisma.hotelSettings.findFirst({ select: { settings: true } });
    const stored = asRecord(asRecord(row?.settings)[SETTINGS_KEY]);
    return { enabled: stored.enabled === true, live: stored.live === true };
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? { ...(value as Record<string, unknown>) } : {};
}
