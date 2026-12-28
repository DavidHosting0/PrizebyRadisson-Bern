import { ConflictException, GoneException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import type { AutomaticPrintKind, PrintJobDto, PrintJobLogDto, PrintJobStatus, PrintProblem } from '@housekeeping/shared';
import { type PrintJob, PrintJobKind, type PrintPrinter, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PrintHub } from './print-hub';
import { PrintStationsService } from './print-stations.service';
import { RegistrationCardService } from './registration-card.service';
import { renderTestPagePdf } from './test-page-pdf';

const TITLES: Record<PrintJobKind, string> = { REGISTRATION_CARD: 'Meldeschein', TEST_PAGE: 'Testseite', SHIFT_HANDOVER: 'Übergabeblatt' };

const SWEEP_MS = 10_000;
/** A job that is stuck in one status this long has failed. Nothing is ever sent twice. */
const STUCK: { status: PrintJobStatus; afterMs: number; message: string }[] = [
  { status: 'PREPARING', afterMs: 2 * 60_000, message: 'Das Dokument konnte nicht erstellt werden.' },
  { status: 'QUEUED', afterMs: 5 * 60_000, message: 'Der Druck-PC hat den Auftrag nicht abgeholt. Es wurde nichts gedruckt.' },
  { status: 'SENT', afterMs: 30_000, message: 'Der Druck-PC hat den Auftrag nicht bestätigt. Es wurde nichts gedruckt.' },
  // The print computer gives up after 5 minutes itself.
  { status: 'PRINTING', afterMs: 6 * 60_000, message: 'Keine Rückmeldung vom Druck-PC. Bitte am Drucker nachsehen, ob das Blatt da ist.' },
];
const KEEP_DAYS = 30;

type JobWithPrinter = PrintJob & { printer: PrintPrinter };

/** Nothing can be printed right now, and nothing was sent. */
export class PrinterUnavailableException extends ConflictException {
  constructor(
    readonly problem: PrintProblem,
    message: string,
  ) {
    super(message);
  }
}

export type StationJob = { id: string; queue: string; title: string; pdf: string };

@Injectable()
export class PrintJobsService implements OnModuleInit {
  private readonly log = new Logger(PrintJobsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly hub: PrintHub,
    private readonly cards: RegistrationCardService,
    private readonly stations: PrintStationsService,
  ) {}

  /** The PDFs were only in memory, so jobs from before a restart cannot be printed any more. */
  async onModuleInit(): Promise<void> {
    await this.prisma.printJob
      .updateMany({
        where: { status: { in: ['PREPARING', 'QUEUED'] } },
        data: { status: 'FAILED', message: 'Der Server wurde neu gestartet. Bitte nochmals drucken.', finishedAt: new Date() },
      })
      .catch((error) => this.log.warn(`Could not close old print jobs: ${String(error)}`));
  }

  printRegistrationCard(printerId: string, reservationId: string, userId: string): Promise<PrintJobDto> {
    return this.create(printerId, PrintJobKind.REGISTRATION_CARD, userId, async () => {
      const file = await this.cards.pdf(reservationId);
      return file.body;
    }, reservationId.trim());
  }

  printTestPage(printerId: string, userId: string): Promise<PrintJobDto> {
    return this.create(printerId, PrintJobKind.TEST_PAGE, userId, (printer) => renderTestPagePdf(printer.name));
  }

  /** For documents the server prints by itself, without anyone choosing a printer. Null: this one is not printed here. */
  async printAutomatically(kind: AutomaticPrintKind, userId: string, render: () => Promise<Buffer>): Promise<PrintJobDto | null> {
    const { state, printerId } = await this.stations.automaticTarget(kind);
    if (state === 'OFF') return null;
    if (!printerId) {
      throw new PrinterUnavailableException('NO_PRINTER_CHOSEN', `Für «${TITLES[kind]}» ist kein Drucker gewählt (Admin → Drucker).`);
    }
    return this.create(printerId, kind, userId, render);
  }

  /** Makes the document and hands it over. Errors reach the person who pressed "print" directly. */
  private async create(
    printerId: string,
    kind: PrintJobKind,
    userId: string,
    render: (printer: PrintPrinter) => Promise<Buffer>,
    reservationId?: string,
  ): Promise<PrintJobDto> {
    const printer = await this.prisma.printPrinter.findUnique({ where: { id: printerId } });
    if (!printer || !printer.enabled) throw new NotFoundException('Diesen Drucker gibt es nicht mehr. Bitte einen anderen wählen.');
    if (!this.hub.isOnline(printer.stationId)) {
      throw new PrinterUnavailableException('PC_OFFLINE', 'Der Druck-PC ist offline. Es wurde nichts gedruckt.');
    }
    if (!printer.present) {
      throw new PrinterUnavailableException(
        'PRINTER_MISSING',
        `Der Druck-PC findet «${printer.name}» nicht. Ist der Drucker eingeschaltet und eingesteckt?`,
      );
    }

    const job = await this.prisma.printJob.create({ data: { printerId, kind, reservationId, createdByUserId: userId } });
    try {
      this.hub.keepDocument(job.id, await render(printer));
    } catch (error) {
      await this.finish(job.id, 'FAILED', error instanceof Error ? error.message.slice(0, 200) : 'Unbekannter Fehler');
      throw error;
    }
    const queued = await this.prisma.printJob.update({ where: { id: job.id }, data: { status: 'QUEUED' }, include: { printer: true } });
    this.hub.wake(printer.stationId);
    return this.toDto(queued);
  }

  /** People see their own jobs, admins all. */
  async get(jobId: string, user: { id: string; role: UserRole }): Promise<PrintJobDto> {
    const job = await this.prisma.printJob.findUnique({ where: { id: jobId }, include: { printer: true } });
    if (!job || (user.role !== UserRole.ADMIN && job.createdByUserId !== user.id)) {
      throw new NotFoundException('Diesen Druckauftrag gibt es nicht.');
    }
    return this.toDto(job);
  }

  async recent(): Promise<PrintJobLogDto[]> {
    const jobs = await this.prisma.printJob.findMany({ orderBy: { createdAt: 'desc' }, take: 50, include: { printer: true } });
    const userIds = [...new Set(jobs.flatMap((job) => job.createdByUserId ?? []))];
    const users = await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } });
    const names = new Map(users.map((user) => [user.id, user.name]));
    return jobs.map((job) => ({
      ...this.toDto(job),
      reservationId: job.reservationId,
      createdByName: names.get(job.createdByUserId ?? '') ?? null,
    }));
  }

  private toDto(job: JobWithPrinter): PrintJobDto {
    return {
      id: job.id,
      kind: job.kind,
      status: job.status,
      printerName: job.printer.name,
      message: job.message,
      createdAt: job.createdAt.toISOString(),
      finishedAt: job.finishedAt?.toISOString() ?? null,
    };
  }

  /** The next job for a print computer. Waits for one up to `waitMs`, then null. */
  async next(stationId: string, waitMs: number, gone: AbortSignal): Promise<StationJob | null> {
    const end = Date.now() + waitMs;
    while (!gone.aborted) {
      const { woken, stop } = this.hub.listen(stationId);
      let timer: NodeJS.Timeout | undefined;
      try {
        const job = await this.claim(stationId, gone);
        if (job) return job;
        const left = end - Date.now();
        if (left <= 0) return null;
        await Promise.race([
          woken,
          new Promise<void>((resolve) => (timer = setTimeout(resolve, left))),
          new Promise<void>((resolve) => gone.addEventListener('abort', () => resolve(), { once: true })),
        ]);
      } finally {
        clearTimeout(timer);
        stop();
      }
    }
    return null;
  }

  private async claim(stationId: string, gone: AbortSignal): Promise<StationJob | null> {
    const jobs = await this.prisma.printJob.findMany({
      where: { status: 'QUEUED', printer: { stationId } },
      orderBy: { createdAt: 'asc' },
      include: { printer: true },
    });
    for (const job of jobs) {
      if (gone.aborted) return null;
      const pdf = this.hub.document(job.id);
      if (!pdf) continue;
      // Only one request can move it out of QUEUED, so a job is handed out at most once.
      const { count } = await this.prisma.printJob.updateMany({ where: { id: job.id, status: 'QUEUED' }, data: { status: 'SENT' } });
      if (!count) continue;
      this.hub.dropDocument(job.id);
      return { id: job.id, queue: job.printer.queue, title: TITLES[job.kind], pdf: pdf.toString('base64') };
    }
    return null;
  }

  /**
   * What the print computer says about a job. It prints only after its "PRINTING" was
   * accepted here, so a job that was given up in the meantime never reaches the paper.
   */
  async report(stationId: string, jobId: string, status: 'PRINTING' | 'PRINTED' | 'FAILED', message?: string): Promise<void> {
    const mine = { id: jobId, printer: { stationId } };
    if (status === 'PRINTING') {
      const { count } = await this.prisma.printJob.updateMany({
        where: { ...mine, status: { in: ['SENT', 'PRINTING'] } },
        data: { status, message: message ?? null },
      });
      if (!count) throw new GoneException('Dieser Druckauftrag ist nicht mehr gültig.');
      return;
    }
    // "PRINTED" may come late, after the job was given up here: then it is the truth.
    await this.prisma.printJob.updateMany({
      where: { ...mine, status: { in: status === 'PRINTED' ? ['SENT', 'PRINTING', 'FAILED'] : ['SENT', 'PRINTING'] } },
      data: { status, message: message ?? null, finishedAt: new Date() },
    });
  }

  private async finish(jobId: string, status: 'FAILED', message: string): Promise<void> {
    this.hub.dropDocument(jobId);
    await this.prisma.printJob.updateMany({ where: { id: jobId }, data: { status, message, finishedAt: new Date() } });
  }

  @Interval(SWEEP_MS)
  async giveUpStuckJobs(now = Date.now()): Promise<void> {
    try {
      for (const { status, afterMs, message } of STUCK) {
        const jobs = await this.prisma.printJob.findMany({
          where: { status, updatedAt: { lt: new Date(now - afterMs) } },
          select: { id: true },
        });
        for (const { id } of jobs) {
          const { count } = await this.prisma.printJob.updateMany({
            where: { id, status },
            data: { status: 'FAILED', message, finishedAt: new Date(now) },
          });
          if (count) this.hub.dropDocument(id);
        }
      }
    } catch (error) {
      this.log.warn(`Could not check print jobs: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  @Interval(6 * 3_600_000)
  async deleteOldJobs(now = Date.now()): Promise<void> {
    await this.prisma.printJob
      .deleteMany({ where: { createdAt: { lt: new Date(now - KEEP_DAYS * 86_400_000) } } })
      .catch((error) => this.log.warn(`Could not delete old print jobs: ${String(error)}`));
  }
}
