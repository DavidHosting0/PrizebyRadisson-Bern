import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { formatHotelDateOnly, handoverAdvancesCalendarDay, type PrintJobDto, type ShiftHandoverSheetDto } from '@housekeeping/shared';
import type { ShiftHandoverLog } from '@prisma/client';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { PrintJobsService, PrinterUnavailableException } from '../print/print-jobs.service';
import { PrintStationsService } from '../print/print-stations.service';
import { PrismaService } from '../prisma/prisma.service';
import { type HandoverSheet, renderHandoverSheetPdf } from './handover-sheet-pdf';
import { HandoverNotesService } from './handover-notes.service';
import { TaskLabelsService } from './task-labels.service';

/** One task as it stood when the shift was handed over (ShiftHandoverLog.snapshot). */
export type HandedOverTask = {
  id: string;
  label: string;
  code: string;
  sortOrder: number;
  completed: boolean;
  completedAt: string | null;
  completedByUserId: string | null;
};

/** The paper that comes out of the printer after every handover, to be signed. */
@Injectable()
export class HandoverSheetService {
  private readonly log = new Logger(HandoverSheetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: PrintJobsService,
    private readonly stations: PrintStationsService,
    private readonly labels: TaskLabelsService,
    private readonly notes: HandoverNotesService,
  ) {}

  async isPrintedHere(): Promise<boolean> {
    return (await this.stations.automaticTarget('SHIFT_HANDOVER')).state !== 'OFF';
  }

  /** Never throws: the shift is handed over, whatever the printer does. Null: the hotel does not print the sheet. */
  async print(handover: ShiftHandoverLog, userId: string): Promise<ShiftHandoverSheetDto | null> {
    try {
      const job = await this.jobs.printAutomatically('SHIFT_HANDOVER', userId, async () => renderHandoverSheetPdf(await this.sheet(handover)));
      return job && { job, problem: null };
    } catch (error) {
      if (error instanceof PrinterUnavailableException) return { job: null, problem: error.problem };
      this.log.error(`Handover sheet not printed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
      return { job: null, problem: 'FAILED' };
    }
  }

  async printLast(userId: string): Promise<ShiftHandoverSheetDto> {
    const last = await this.prisma.shiftHandoverLog.findFirst({ orderBy: { createdAt: 'desc' } });
    if (!last) throw new NotFoundException('Es wurde noch keine Schicht übergeben.');
    return (await this.print(last, userId)) ?? { job: null, problem: 'NO_PRINTER_CHOSEN' };
  }

  job(jobId: string, user: AuthenticatedUser): Promise<PrintJobDto> {
    return this.jobs.get(jobId, user);
  }

  private async sheet(handover: ShiftHandoverLog): Promise<HandoverSheet> {
    const tasks = handover.snapshot as HandedOverTask[];
    const [english, notes] = await Promise.all([
      this.labels.inLanguageNow(tasks.map((task) => task.label), 'en'),
      this.notes.inEnglish(handover.id),
    ]);
    const userIds = [handover.handedOverByUserId, ...tasks.flatMap((task) => task.completedByUserId ?? []), ...notes.map((note) => note.userId)];
    const users = await this.prisma.user.findMany({ where: { id: { in: [...new Set(userIds)] } }, select: { id: true, name: true } });
    const names = new Map(users.map((user) => [user.id, user.name]));
    // Older entries have no operating day; a night shift started the day before.
    const started = new Date(handover.createdAt.getTime() - (handoverAdvancesCalendarDay(handover.fromShift) ? 86_400_000 : 0));
    const handedOverBy = names.get(handover.handedOverByUserId) ?? 'Unknown';
    return {
      forDate: handover.forDate?.toISOString().slice(0, 10) ?? formatHotelDateOnly(started),
      fromShift: handover.fromShift,
      toShift: handover.toShift,
      handedOverBy,
      handedOverAt: handover.createdAt,
      signedBy: [handedOverBy],
      tasks: tasks.map((task) => ({
        label: english.get(task.label) ?? task.label,
        completed: task.completed,
        completedBy: task.completedByUserId ? (names.get(task.completedByUserId) ?? 'Unknown') : null,
        completedAt: task.completedAt ? new Date(task.completedAt) : null,
      })),
      notes: notes.map(({ text, userId, at }) => ({ text, writtenBy: names.get(userId) ?? 'Unknown', writtenAt: at })),
    };
  }
}
