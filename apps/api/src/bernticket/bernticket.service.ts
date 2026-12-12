import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { BernTicket, BernTicketImport, Prisma } from '@prisma/client';
import type {
  BernImportRow,
  BernTicketCreateBody,
  BernTicketDto,
  BernTicketImportDetail,
  BernTicketImportResult,
  BernTicketImportSummary,
  BernTicketListResponse,
  BernTicketPdfBody,
  BernTicketStats,
  BernTicketStatus,
  BernTicketUpdateBody,
} from '@housekeeping/shared';
import { PrismaService } from '../prisma/prisma.service';
import { bernRowsToCsvBuffer, parseExcelToBernRows, type ImportTicketType } from './bernticket-excel';
import { BtApiError } from './bernticket.types';
import { PumaClientService, type PumaImportResult } from './puma-client.service';
import { toIsoDateOrNull } from './puma-logic';

/** Who did it: a signed-in user, or a server job (arrival check). */
export type BernTicketActor = { id: string | null; name: string | null; email: string | null };

export const ARRIVAL_CHECK_ACTOR: BernTicketActor = { id: null, name: 'Anreise-Check', email: null };

type TicketWithCreator = BernTicket & { createdBy: { id: string; name: string; email: string } | null };

const CREATOR = { select: { id: true, name: true, email: true } } as const;

function ymd(d: Date | null): string | null {
  return d ? d.toISOString().slice(0, 10) : null;
}

/** YYYY-MM-DD (or ISO) → Date at UTC midnight for @db.Date columns. */
function dateOnly(value: string | null | undefined): Date | null {
  const iso = toIsoDateOrNull(value ?? '');
  return iso ? new Date(`${iso}T00:00:00.000Z`) : null;
}

function escapeCsv(s: string): string {
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * BernTicket: tickets on Puma plus our own list, taken over from the former
 * bernticket.com gateway (routes/tickets.ts). The flows are unchanged; the
 * creator is the prizebern user.
 */
@Injectable()
export class BernTicketService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly puma: PumaClientService,
  ) {}

  toDto(t: TicketWithCreator): BernTicketDto {
    const creator =
      t.createdBy || t.createdByName || t.createdByEmail
        ? {
            id: t.createdBy?.id ?? null,
            name: t.createdBy?.name ?? t.createdByName ?? null,
            email: t.createdBy?.email ?? t.createdByEmail ?? null,
          }
        : null;
    return {
      id: t.id,
      externalId: t.externalId,
      guestName: t.guestName,
      bookingNumber: t.bookingNumber,
      otaNumber: t.otaNumber,
      validFrom: ymd(t.validFrom),
      validTo: ymd(t.validTo),
      ticketsAmount: t.ticketsAmount,
      activationCode: t.activationCode,
      status: t.status,
      source: t.source,
      platformState: t.platformState,
      platformStateUpdatedAt: t.platformStateUpdatedAt?.toISOString() ?? null,
      redeemedAt: t.redeemedAt?.toISOString() ?? null,
      createdBy: creator,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    };
  }

  // ------------------------------------------------------------------- read

  async list(q: {
    status?: BernTicketStatus;
    createdById?: string;
    search?: string;
    from?: string;
    to?: string;
    offset?: number;
    limit?: number;
  }): Promise<BernTicketListResponse> {
    const where: Prisma.BernTicketWhereInput = {};
    if (q.createdById) where.createdById = q.createdById;
    if (q.status) where.status = q.status;
    const createdAt: Prisma.DateTimeFilter = {};
    // A plain date means the whole day in the server's time zone.
    const localDay = (s: string) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00` : s);
    if (q.from) createdAt.gte = localDay(q.from);
    if (q.to) {
      const to = localDay(q.to);
      to.setHours(23, 59, 59, 999);
      createdAt.lte = to;
    }
    if (q.from || q.to) where.createdAt = createdAt;
    const search = q.search?.trim();
    if (search) {
      const contains = { contains: search, mode: 'insensitive' as const };
      where.OR = [
        { guestName: contains },
        { bookingNumber: contains },
        { otaNumber: contains },
        { externalId: contains },
        { activationCode: contains },
      ];
    }
    const take = Math.min(Math.max(q.limit ?? 100, 1), 200);
    const [items, total] = await Promise.all([
      this.prisma.bernTicket.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        skip: q.offset ?? 0,
        include: { createdBy: CREATOR },
      }),
      this.prisma.bernTicket.count({ where }),
    ]);
    return { items: items.map((t) => this.toDto(t)), total };
  }

  async stats(): Promise<BernTicketStats> {
    const [total, byStatus, recent] = await Promise.all([
      this.prisma.bernTicket.count(),
      this.prisma.bernTicket.groupBy({ by: ['status'], _count: { id: true } }),
      this.prisma.bernTicket.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { createdBy: CREATOR },
      }),
    ]);
    const counts: Record<BernTicketStatus, number> = { CREATED: 0, PRINTED: 0, IMPORTED: 0, INVALIDATED: 0 };
    for (const g of byStatus) counts[g.status] = g._count.id;
    return { total, byStatus: counts, recent: recent.map((t) => this.toDto(t)) };
  }

  private async findOrThrow(id: string): Promise<TicketWithCreator> {
    const t = await this.prisma.bernTicket.findUnique({ where: { id }, include: { createdBy: CREATOR } });
    if (!t) throw new NotFoundException('Ticket nicht gefunden');
    return t;
  }

  async get(id: string): Promise<BernTicketDto> {
    return this.toDto(await this.findOrThrow(id));
  }

  // ------------------------------------------------------------------ write

  /** Form: booking or OTA number required, then Puma, then our list. */
  async create(body: BernTicketCreateBody, actor: BernTicketActor): Promise<BernTicketDto> {
    if (!body.bookingNumber?.trim() && !body.otaNumber?.trim()) {
      throw new BadRequestException('Buchungsnummer oder OTA-Nummer muss angegeben werden');
    }
    const validFrom = toIsoDateOrNull(body.validFrom);
    const validTo = toIsoDateOrNull(body.validTo);
    if (!validFrom) throw new BadRequestException('Gültig ab (Datum) erforderlich');
    if (!validTo) throw new BadRequestException('Gültig bis (Datum) erforderlich');
    const ticketsAmount = Math.max(1, Number(body.ticketsAmount) || 1);
    const guestName = body.guestName.trim();

    const created = await this.puma.createBooking({
      guestName,
      bookingNumber: body.bookingNumber?.trim(),
      otaNumber: body.otaNumber?.trim(),
      validFrom,
      validTo,
      ticketsAmount,
    });

    const now = new Date();
    const ticket = await this.prisma.bernTicket.create({
      data: {
        guestName,
        bookingNumber: body.bookingNumber?.trim() || null,
        otaNumber: body.otaNumber?.trim() || null,
        validFrom: dateOnly(validFrom),
        validTo: dateOnly(validTo),
        ticketsAmount,
        externalId: created.bookingId ?? null,
        activationCode: created.activationCode,
        rawData: created.data as Prisma.InputJsonValue,
        status: 'CREATED',
        source: 'CREATED',
        platformState: created.bookingId ? 'CREATED' : null,
        platformStateUpdatedAt: created.bookingId ? now : null,
        createdById: actor.id,
        createdByName: actor.name,
        createdByEmail: actor.email,
      },
      include: { createdBy: CREATOR },
    });
    return this.toDto(ticket);
  }

  /** For the arrival check: same as the form, as "Anreise-Check". Throws BtApiError. */
  async createTicket(body: BernTicketCreateBody): Promise<BernTicketDto> {
    try {
      return await this.create(body, ARRIVAL_CHECK_ACTOR);
    } catch (e) {
      if (e instanceof BtApiError) throw e;
      const message = e instanceof Error ? e.message : 'BernTicket-Erstellung fehlgeschlagen.';
      throw new BtApiError(message, 400);
    }
  }

  async update(id: string, body: BernTicketUpdateBody): Promise<BernTicketDto> {
    const ticket = await this.findOrThrow(id);
    if (ticket.status === 'INVALIDATED') {
      throw new BadRequestException('Ein annulliertes Ticket kann nicht bearbeitet werden.');
    }
    const validFrom = toIsoDateOrNull(body.validFrom);
    const validTo = toIsoDateOrNull(body.validTo);
    if (!validFrom || !validTo) throw new BadRequestException('Gültig ab und Gültig bis sind erforderlich');
    const ticketsAmount = Math.max(1, Number(body.ticketsAmount) || 1);
    const guestName = body.guestName.trim();
    const bookingNumber = body.bookingNumber?.trim() || ticket.bookingNumber;

    if (ticket.externalId) {
      await this.puma.updateBooking(ticket.externalId, {
        bookingNumber: bookingNumber || undefined,
        guestName,
        validFrom,
        validTo,
        ticketType: body.ticketType ?? 'SINGLE',
        nrOfTickets: ticketsAmount,
      });
    }

    const updated = await this.prisma.bernTicket.update({
      where: { id },
      data: {
        guestName,
        bookingNumber,
        validFrom: dateOnly(validFrom),
        validTo: dateOnly(validTo),
        ticketsAmount,
      },
      include: { createdBy: CREATOR },
    });
    return this.toDto(updated);
  }

  /** Cancel on Puma; cannot be undone. */
  async invalidate(id: string): Promise<{ message: string }> {
    const ticket = await this.findOrThrow(id);
    if (!ticket.externalId) {
      throw new BadRequestException('Dieses Ticket hat keine Bern-Ticket-ID und kann nicht annulliert werden.');
    }
    if (ticket.status === 'INVALIDATED') throw new BadRequestException('Ticket ist bereits annulliert.');
    await this.puma.cancelBooking(ticket.externalId);
    await this.prisma.bernTicket.update({ where: { id }, data: { status: 'INVALIDATED' } });
    return { message: 'Ticket annulliert' };
  }

  /**
   * Ticket PDF. The booking needs as many Puma tickets as persons; missing
   * ones are added first, one per guest (first name, name, birth date). The
   * other ticket ids come back so the next PDF can be fetched.
   */
  async pdf(
    id: string,
    body: BernTicketPdfBody,
  ): Promise<{ pdf: Buffer; contentType: string; filename: string; remainingIds: string[]; bernTicketId: string }> {
    const ticket = await this.findOrThrow(id);
    if (!ticket.externalId) {
      throw new BadRequestException('Dieses Ticket hat keine Bern-Ticket-Buchungs-ID.');
    }
    const guestFirstName = body.guestFirstName?.trim() || '';
    const guestName = body.guestName?.trim() || '';
    const guestBirthDate = body.guestBirthDate || '';
    const ticketIdOverride = body.ticketIdOverride?.trim() || '';
    const desired = Number(body.desiredTicketCount);
    const desiredTicketCount = Number.isFinite(desired) && desired > 0 ? Math.floor(desired) : null;
    const guestEntries = (body.guestEntries ?? [])
      .map((e) => ({
        guestFirstName: e.guestFirstName?.trim() || '',
        guestName: e.guestName?.trim() || '',
        guestBirthDate: e.guestBirthDate || '',
      }))
      .filter((e) => e.guestFirstName && e.guestName && e.guestBirthDate);

    const bookingId = ticket.externalId;
    const booking = await this.puma.getBooking(bookingId);
    const active = booking.tickets.filter((t) => t.state !== 'CANCELLED');
    const required = Math.max(1, desiredTicketCount ?? 0, ticket.ticketsAmount || 1);

    let ids: string[];
    if (active.length >= required) {
      ids = active.slice(-required).map((t) => String(t.id));
    } else {
      const missing = required - active.length;
      const guests = guestEntries.length > 0 ? guestEntries.slice(0, missing) : [{ guestFirstName, guestName, guestBirthDate }];
      if (guests.length < missing || guests.some((g) => !g.guestFirstName || !g.guestName || !g.guestBirthDate)) {
        throw new BtApiError(
          `Für diese Buchung müssen ${required} Ticket(s) vorhanden sein. Bitte vollständige Gastdaten pro fehlendem Ticket angeben.`,
          400,
          'GUEST_DATA_REQUIRED',
        );
      }
      const createdIds: string[] = [];
      for (let i = 0; i < missing; i += 1) {
        createdIds.push(await this.puma.addTicket(bookingId, guests[i] ?? guests[0]!));
      }
      ids = [...active.map((t) => String(t.id)), ...createdIds];
    }

    if (ids.length === 0) throw new BtApiError('Keine Ticket-ID für PDF-Download verfügbar.', 502, 'PROXY_ERROR');
    const target = ticketIdOverride || ids[0]!;
    if (!ids.includes(target)) throw new BadRequestException('Ungültige Ticket-ID für PDF-Download.');

    const { pdf, contentType } = await this.puma.downloadTicketPdf(bookingId, target);
    return {
      pdf,
      contentType,
      filename: `bernticket-${ticket.bookingNumber ?? ticket.id}-${target}.pdf`,
      remainingIds: ids.filter((x) => x !== target),
      bernTicketId: target,
    };
  }

  async exportCsv(): Promise<{ csv: string; count: number }> {
    const tickets = await this.prisma.bernTicket.findMany({
      orderBy: { createdAt: 'desc' },
      include: { createdBy: CREATOR },
    });
    const header =
      'id;externalId;guestName;bookingNumber;otaNumber;validFrom;validTo;ticketsAmount;status;source;createdBy;createdAt\n';
    const lines = tickets.map((t) =>
      [
        t.id,
        t.externalId ?? '',
        escapeCsv(t.guestName),
        escapeCsv(t.bookingNumber ?? ''),
        escapeCsv(t.otaNumber ?? ''),
        ymd(t.validFrom) ?? '',
        ymd(t.validTo) ?? '',
        t.ticketsAmount,
        t.status,
        t.source === 'IMPORTED' ? 'imported' : 'created',
        escapeCsv(t.createdBy?.name ?? t.createdByName ?? ''),
        t.createdAt.toISOString(),
      ].join(';'),
    );
    return { csv: '﻿' + header + lines.join('\n'), count: tickets.length };
  }

  // ---------------------------------------------------------------- imports

  previewCsv(file: Buffer, ticketType: ImportTicketType): Buffer {
    return bernRowsToCsvBuffer(this.parse(file, ticketType));
  }

  private parse(file: Buffer, ticketType: ImportTicketType): BernImportRow[] {
    try {
      return parseExcelToBernRows(file, ticketType);
    } catch (e) {
      throw new BadRequestException(e instanceof Error ? e.message : 'Excel-Datei konnte nicht gelesen werden.');
    }
  }

  /** Excel → stored import → one Puma booking per row → our tickets. */
  async importExcel(
    file: { buffer: Buffer; originalname?: string },
    ticketType: ImportTicketType,
    actor: BernTicketActor,
  ): Promise<BernTicketImportResult> {
    const rows = this.parse(file.buffer, ticketType);
    const batch = await this.prisma.bernTicketImport.create({
      data: {
        createdById: actor.id,
        createdByName: actor.name,
        createdByEmail: actor.email,
        originalFileName: file.originalname || null,
        ticketType: ticketType || null,
        rowCount: rows.length,
        rows: rows as unknown as Prisma.InputJsonValue,
      },
    });
    const result = await this.sendImport(batch, rows, actor);
    return { ...result, importId: batch.id };
  }

  /** A stored import that never reached Puma (e.g. 2FA): send it now. Only the uploader's own. */
  async executeImport(id: string, actor: BernTicketActor): Promise<BernTicketImportResult> {
    const batch = await this.prisma.bernTicketImport.findFirst({
      where: { id, ...(actor.id ? { createdById: actor.id } : {}) },
    });
    if (!batch) throw new NotFoundException('Import nicht gefunden');
    if (batch.importedAt) throw new BadRequestException('Dieser Import wurde bereits zu Puma hochgeladen.');
    const rows = this.rowsOf(batch);
    if (rows.length === 0) throw new BadRequestException('Keine Zeilen zum Importieren.');
    return this.sendImport(batch, rows, actor);
  }

  private async sendImport(
    batch: BernTicketImport,
    rows: BernImportRow[],
    actor: BernTicketActor,
  ): Promise<BernTicketImportResult> {
    const result: PumaImportResult = await this.puma.importBookings(
      rows.map((r) => ({
        bookingNumber: r.bookingNumber,
        guestName: r.guestName,
        guestEmail: r.guestEmail || undefined,
        validFrom: r.validFrom,
        validTo: r.validTo,
        ticketsAmount: r.ticketsAmount,
        typeOfTicket: r.typeOfTicket || batch.ticketType || 'SINGLE',
      })),
    );

    if (result.errors.length > 0 && result.created.length === 0) {
      const msg = result.errors.map((e) => `${e.bookingNumber}: ${e.error}`).join('; ');
      throw new BtApiError(`Import fehlgeschlagen: ${msg}`, 502, 'PROXY_ERROR');
    }

    const now = new Date();
    const ids: string[] = [];
    for (const item of result.created) {
      const row = rows.find((r) => r.bookingNumber === item.bookingNumber);
      const ticket = await this.prisma.bernTicket.create({
        data: {
          guestName: row?.guestName ?? item.bookingNumber,
          bookingNumber: item.bookingNumber || null,
          otaNumber: row?.otaNumber || null,
          validFrom: dateOnly(row?.validFrom),
          validTo: dateOnly(row?.validTo),
          ticketsAmount: row?.ticketsAmount ?? 1,
          externalId: item.externalId || null,
          activationCode: item.activationCode,
          rawData: item.data as Prisma.InputJsonValue,
          status: 'IMPORTED',
          source: 'IMPORTED',
          platformState: 'CREATED',
          platformStateUpdatedAt: now,
          createdById: actor.id,
          createdByName: actor.name,
          createdByEmail: actor.email,
        },
      });
      ids.push(ticket.id);
    }

    await this.prisma.bernTicketImport.update({
      where: { id: batch.id },
      data: { importedAt: now, ticketIds: ids },
    });
    return {
      imported: ids.length,
      ticketIds: ids,
      errors: result.errors.length > 0 ? result.errors : undefined,
    };
  }

  private rowsOf(batch: BernTicketImport): BernImportRow[] {
    return Array.isArray(batch.rows) ? (batch.rows as unknown as BernImportRow[]) : [];
  }

  private summary(
    b: BernTicketImport & { createdBy: { name: string; email: string } | null },
  ): BernTicketImportSummary {
    return {
      id: b.id,
      createdAt: b.createdAt.toISOString(),
      originalFileName: b.originalFileName,
      ticketType: b.ticketType,
      rowCount: b.rowCount,
      ticketCount: b.ticketIds.length,
      importedAt: b.importedAt?.toISOString() ?? null,
      createdByName: b.createdBy?.name ?? b.createdByName ?? null,
      createdByEmail: b.createdBy?.email ?? b.createdByEmail ?? null,
    };
  }

  async listImports(): Promise<BernTicketImportSummary[]> {
    const list = await this.prisma.bernTicketImport.findMany({
      orderBy: { createdAt: 'desc' },
      include: { createdBy: { select: { name: true, email: true } } },
    });
    return list.map((b) => this.summary(b));
  }

  async getImport(id: string): Promise<BernTicketImportDetail> {
    const b = await this.prisma.bernTicketImport.findUnique({
      where: { id },
      include: { createdBy: { select: { name: true, email: true } } },
    });
    if (!b) throw new NotFoundException('Import nicht gefunden');
    return { ...this.summary(b), ticketIds: b.ticketIds, rows: this.rowsOf(b) };
  }
}
