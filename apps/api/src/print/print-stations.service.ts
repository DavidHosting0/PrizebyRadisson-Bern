import { GoneException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import type { AutomaticPrintDto, AutomaticPrintKind, PrintPairingCodeDto, PrintPrinterOption, PrintStationDto } from '@housekeeping/shared';
import type { PrintPrinter, PrintStation } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PrintHub } from './print-hub';
import type { ReportedPrinterDto, UpdatePrinterDto } from './print.dto';
import { newPairingCode, newStationKey, pairingCodeHash, sha256 } from './print-secrets';

const CODE_VALID_MS = 15 * 60_000;
/** The file for the USB stick: until the computer is set up a few days may pass, so its code is long. */
const STICK_CODE_VALID_MS = 14 * 24 * 60 * 60_000;
const STICK_CODE_GROUPS = 6;
const LAST_SEEN_WRITE_MS = 60_000;
/** All wrong codes together; a real one is typed or pasted once. */
const MAX_WRONG_CODES = 20;
const WRONG_CODE_WINDOW_MS = 10 * 60_000;

/** Print computers and their printers. */
@Injectable()
export class PrintStationsService {
  private wrongCodes: number[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly hub: PrintHub,
  ) {}

  async list(): Promise<PrintStationDto[]> {
    const stations = await this.prisma.printStation.findMany({
      orderBy: { createdAt: 'asc' },
      include: { printers: { orderBy: { createdAt: 'asc' } } },
    });
    return stations.map((station) => ({
      id: station.id,
      name: station.name,
      paired: station.keyHash != null,
      codeOpen: station.pairingCodeHash != null && (station.pairingExpiresAt?.getTime() ?? 0) > Date.now(),
      online: this.hub.isOnline(station.id),
      lastSeenAt: station.lastSeenAt?.toISOString() ?? null,
      agentVersion: station.agentVersion,
      printers: station.printers.map((printer) => ({
        ...this.option(printer),
        queue: printer.queue,
        model: printer.model,
        enabled: printer.enabled,
      })),
    }));
  }

  /** The printers people can choose. */
  async options(): Promise<PrintPrinterOption[]> {
    const printers = await this.prisma.printPrinter.findMany({
      where: { enabled: true },
      orderBy: [{ station: { createdAt: 'asc' } }, { createdAt: 'asc' }],
    });
    return printers.map((printer) => this.option(printer));
  }

  /** Where a document goes that the server prints by itself: the chosen printer, or the only one there is. */
  async automaticTarget(kind: AutomaticPrintKind): Promise<AutomaticPrintDto> {
    const [choice, printers] = await Promise.all([
      this.prisma.printAutomatic.findUnique({ where: { kind } }),
      this.prisma.printPrinter.findMany({ where: { enabled: true }, select: { id: true } }),
    ]);
    if (!printers.length || (choice && !choice.printerId)) return { kind, state: 'OFF', printerId: null };
    const printer = choice ? printers.find(({ id }) => id === choice.printerId) : printers.length === 1 ? printers[0] : undefined;
    return printer ? { kind, state: 'ON', printerId: printer.id } : { kind, state: 'UNCHOSEN', printerId: null };
  }

  /** `printerId` null: do not print this document. */
  async chooseAutomatic(kind: AutomaticPrintKind, printerId: string | null): Promise<AutomaticPrintDto> {
    if (printerId && !(await this.prisma.printPrinter.findUnique({ where: { id: printerId, enabled: true } }))) {
      throw new NotFoundException('Diesen Drucker gibt es nicht mehr.');
    }
    await this.prisma.printAutomatic.upsert({ where: { kind }, create: { kind, printerId }, update: { printerId } });
    return this.automaticTarget(kind);
  }

  private option(printer: PrintPrinter): PrintPrinterOption {
    return {
      id: printer.id,
      name: printer.name,
      available: printer.present && this.hub.isOnline(printer.stationId),
      problem: printer.problem,
    };
  }

  async create(name: string): Promise<PrintPairingCodeDto> {
    const station = await this.prisma.printStation.create({ data: { name: name.trim() } });
    return this.newCode(station.id);
  }

  /** A new code for a computer; an earlier one stops working. Its current key keeps working until the code is used. */
  async newCode(stationId: string, forStick = false): Promise<PrintPairingCodeDto> {
    const code = newPairingCode(forStick ? STICK_CODE_GROUPS : undefined);
    const expiresAt = new Date(Date.now() + (forStick ? STICK_CODE_VALID_MS : CODE_VALID_MS));
    const { count } = await this.prisma.printStation.updateMany({
      where: { id: stationId },
      data: { pairingCodeHash: pairingCodeHash(code), pairingExpiresAt: expiresAt },
    });
    if (!count) throw new NotFoundException('Dieser Druck-PC existiert nicht mehr.');
    return { stationId, code, expiresAt: expiresAt.toISOString() };
  }

  /** Removes the computer, its printers and its jobs; its key stops working at once. */
  async remove(stationId: string): Promise<void> {
    await this.prisma.printStation.deleteMany({ where: { id: stationId } });
    this.hub.forget(stationId);
  }

  async updatePrinter(printerId: string, dto: UpdatePrinterDto): Promise<void> {
    const { count } = await this.prisma.printPrinter.updateMany({
      where: { id: printerId },
      data: { name: dto.name?.trim(), enabled: dto.enabled },
    });
    if (!count) throw new NotFoundException('Diesen Drucker gibt es nicht mehr.');
  }

  /** Exchanges the one-time code for the key of the computer. */
  async pair(code: string, version?: string): Promise<{ key: string; name: string }> {
    const now = Date.now();
    this.wrongCodes = this.wrongCodes.filter((at) => now - at < WRONG_CODE_WINDOW_MS);
    if (this.wrongCodes.length >= MAX_WRONG_CODES) {
      throw new HttpException('Zu viele falsche Codes. Bitte in 10 Minuten nochmals versuchen.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const hash = pairingCodeHash(code);
    const key = newStationKey();
    // One statement, so two computers cannot use the same code.
    const { count } = await this.prisma.printStation.updateMany({
      where: { pairingCodeHash: hash, pairingExpiresAt: { gt: new Date(now) } },
      data: { keyHash: sha256(key), pairingCodeHash: null, pairingExpiresAt: null, agentVersion: version ?? null },
    });
    if (!count) {
      this.wrongCodes.push(now);
      // 410, not 404: a server that does not know this address yet answers 404, and then the computer must keep its code.
      throw new GoneException('Der Code ist falsch oder abgelaufen. Bitte auf der Seite «Drucker» einen neuen erstellen.');
    }
    const station = await this.prisma.printStation.findUniqueOrThrow({ where: { keyHash: sha256(key) } });
    return { key, name: station.name };
  }

  /** The computer that belongs to the key; also notes that it is there. */
  async authenticate(key: string): Promise<PrintStation | null> {
    const station = await this.prisma.printStation.findUnique({ where: { keyHash: sha256(key) } });
    if (!station) return null;
    this.hub.seen(station.id);
    if (Date.now() - (station.lastSeenAt?.getTime() ?? 0) > LAST_SEEN_WRITE_MS) {
      await this.prisma.printStation.updateMany({ where: { id: station.id }, data: { lastSeenAt: new Date() } });
    }
    return station;
  }

  /**
   * New printers are added, missing ones are kept (name and history) but cannot be chosen.
   * Answers with the names people gave them here, for the screen of the print computer.
   */
  async reportPrinters(stationId: string, printers: ReportedPrinterDto[], version?: string): Promise<{ printers: { queue: string; name: string }[] }> {
    const queues = printers.map((p) => p.queue);
    await this.prisma.$transaction([
      ...(version ? [this.prisma.printStation.updateMany({ where: { id: stationId }, data: { agentVersion: version } })] : []),
      this.prisma.printPrinter.updateMany({ where: { stationId, queue: { notIn: queues } }, data: { present: false } }),
      ...printers.map(({ queue, name, model, problem }) =>
        this.prisma.printPrinter.upsert({
          where: { stationId_queue: { stationId, queue } },
          create: { stationId, queue, name: name?.trim() || queue, model, problem },
          update: { present: true, model: model ?? null, problem: problem ?? null },
        }),
      ),
    ]);
    return {
      printers: await this.prisma.printPrinter.findMany({ where: { stationId, present: true }, select: { queue: true, name: true } }),
    };
  }
}
