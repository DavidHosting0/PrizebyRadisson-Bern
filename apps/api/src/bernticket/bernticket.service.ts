import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { BernTicket, BernTicketImport, Prisma } from '@prisma/client';
import { normalizeBernTicketBookingNumber } from '@housekeeping/shared';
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
import {
  activationCodeFrom,
  bernTicketGap,
  bookingNumberVariants,
  isWorkingTicket,
  pumaBookingFacts,
  toIsoDateOrNull,
  workingBookingByNumber,
} from './puma-logic';

/** Who did it: the signed-in user, or for the arrival check the user who started the run. */
export type BernTicketActor = { id: string | null; name: string | null; email: string | null };

type TicketWithCreator = BernTicket & { createdBy: { id: string; name: string; email: string } | null };

/** A reservation Puma has no ticket for is asked again after this long. */
const RECOVER_ASK_AGAIN_MS = 6 * 60 * 60 * 1000;
/** Tickets are valid for 30 nights at most: older arrival checks do not matter. */
const RECOVER_DAYS = 31;
const DAY_MS = 86_400_000;

/** A guest without a ticket in our list; `items`: arrival check entries that failed at the ticket. */
type MissingTicket = { number: string; arrival: string; items: string[]; actor: BernTicketActor };
const NOBODY: BernTicketActor = { id: null, name: null, email: null };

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
  private readonly log = new Logger('BernTicket');
  /** Reservation numbers Puma has no ticket for, and when we asked. */
  private readonly notOnPuma = new Map<string, number>();
  /** Pause between two questions to Puma while repairing our list. */
  pauseMs = 800;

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
      // "0175792544" copied from EMMA also finds the ticket stored without the zero.
      const number = normalizeBernTicketBookingNumber(search);
      // "Muster Anna" and "Muster, Anna" also find "Anna Muster".
      const words = search.split(/[\s,]+/).filter(Boolean);
      where.OR = [
        ...(words.length > 1
          ? [{ AND: words.map((w) => ({ guestName: { contains: w, mode: 'insensitive' as const } })) }]
          : []),
        ...(number !== search ? [{ bookingNumber: { contains: number, mode: 'insensitive' as const } }] : []),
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

  /** Working tickets on Puma for these reservations, the newest one per (normalised) number. */
  private async workingTickets(bookingNumbers: string[]): Promise<Map<string, TicketWithCreator>> {
    const found = new Map<string, TicketWithCreator>();
    const variants = [...new Set(bookingNumbers.flatMap(bookingNumberVariants))];
    if (variants.length === 0) return found;
    const rows = await this.prisma.bernTicket.findMany({
      where: { bookingNumber: { in: variants }, status: { not: 'INVALIDATED' }, externalId: { not: null } },
      orderBy: { createdAt: 'desc' },
      include: { createdBy: CREATOR },
    });
    for (const t of rows) {
      const number = normalizeBernTicketBookingNumber(t.bookingNumber);
      if (isWorkingTicket(t) && !found.has(number)) found.set(number, t);
    }
    return found;
  }

  /** Our ticket for a Puma booking, if it is already in the list. */
  private ticketByExternalId(externalId: string | null | undefined): Promise<TicketWithCreator | null> {
    if (!externalId) return Promise.resolve(null);
    return this.prisma.bernTicket.findFirst({
      where: { externalId, status: { not: 'INVALIDATED' } },
      orderBy: { createdAt: 'desc' },
      include: { createdBy: CREATOR },
    });
  }

  /** What an existing ticket lacks for this stay (persons, dates), or null when it covers it. */
  private gapOf(
    ticket: TicketWithCreator,
    stay: { validFrom: string; validTo: string; ticketsAmount?: number },
  ): string | null {
    return bernTicketGap(
      { validFrom: ymd(ticket.validFrom), validTo: ymd(ticket.validTo), ticketsAmount: ticket.ticketsAmount },
      stay,
    );
  }

  /** Form: booking or OTA number required, then Puma, then our list. */
  async create(body: BernTicketCreateBody, actor: BernTicketActor): Promise<BernTicketDto> {
    return this.toDto((await this.createOnPuma(body, actor, 'replace')).ticket);
  }

  private async createOnPuma(
    body: BernTicketCreateBody,
    actor: BernTicketActor,
    onExisting: 'replace' | 'keep',
  ): Promise<{ ticket: TicketWithCreator; existed: boolean }> {
    if (!body.bookingNumber?.trim() && !body.otaNumber?.trim()) {
      throw new BadRequestException('Buchungsnummer oder OTA-Nummer muss angegeben werden');
    }
    const validFrom = toIsoDateOrNull(body.validFrom);
    const validTo = toIsoDateOrNull(body.validTo);
    if (!validFrom) throw new BadRequestException('Gültig ab (Datum) erforderlich');
    if (!validTo) throw new BadRequestException('Gültig bis (Datum) erforderlich');
    const ticketsAmount = Math.max(1, Number(body.ticketsAmount) || 1);
    const guestName = body.guestName.trim();
    const bookingNumber = normalizeBernTicketBookingNumber(body.bookingNumber);

    const created = await this.puma.createBooking(
      {
        guestName,
        bookingNumber: bookingNumber || undefined,
        otaNumber: body.otaNumber?.trim(),
        validFrom,
        validTo,
        ticketsAmount,
      },
      { onExisting },
    );
    if (created.replacedBookingId) {
      // Puma cancelled the older booking: our list must not show two working tickets.
      await this.prisma.bernTicket.updateMany({
        where: { externalId: created.replacedBookingId, status: { not: 'INVALIDATED' } },
        data: { status: 'INVALIDATED' },
      });
    }
    // Existed before, or the repair of our list was faster.
    const known = await this.ticketByExternalId(created.bookingId);
    if (known) return { ticket: known, existed: !!created.existed };

    const now = new Date();
    // A ticket that was there already is listed as it is on Puma, not as we wanted it.
    const facts = created.existed ? pumaBookingFacts(created.data) : null;
    const ticket = await this.prisma.bernTicket.create({
      data: {
        guestName,
        bookingNumber: bookingNumber || null,
        otaNumber: body.otaNumber?.trim() || null,
        validFrom: dateOnly(facts?.validFrom ?? validFrom),
        validTo: dateOnly(facts?.validTo ?? validTo),
        ticketsAmount: facts?.ticketsAmount ?? ticketsAmount,
        externalId: created.bookingId ?? null,
        activationCode: created.activationCode,
        rawData: created.data as Prisma.InputJsonValue,
        status: 'CREATED',
        source: 'CREATED',
        platformState: created.bookingId ? (facts?.state ?? 'CREATED') : null,
        platformStateUpdatedAt: created.bookingId ? now : null,
        createdById: actor.id,
        createdByName: actor.name,
        createdByEmail: actor.email,
      },
      include: { createdBy: CREATOR },
    });
    return { ticket, existed: !!created.existed };
  }

  /**
   * For the arrival check: the ticket of this reservation. One from the import,
   * the panel or an earlier run stays as it is; otherwise a new one, created by
   * the user who started the run. `gap` says what an existing ticket lacks for
   * this stay. Throws BtApiError.
   */
  async ensureTicket(
    body: BernTicketCreateBody,
    actor: BernTicketActor,
  ): Promise<{ ticket: BernTicketDto; existed: boolean; gap: string | null }> {
    try {
      const number = normalizeBernTicketBookingNumber(body.bookingNumber);
      const known = number ? (await this.workingTickets([number])).get(number) : undefined;
      const { ticket, existed } = known
        ? { ticket: known, existed: true }
        : await this.createOnPuma(body, actor, 'keep');
      return { ticket: this.toDto(ticket), existed, gap: existed ? this.gapOf(ticket, body) : null };
    } catch (e) {
      if (e instanceof BtApiError) throw e;
      const message = e instanceof Error ? e.message : 'BernTicket-Erstellung fehlgeschlagen.';
      throw new BtApiError(message, 400);
    }
  }

  /**
   * Repair of our list: a ticket can be on Puma without being in our list, when
   * the answer got lost, the API stopped in the middle of a check or an import,
   * or Puma said "exists already" and we could not find it. The guest then has a
   * ticket that neither the list nor the panel shows. Looks up every guest who is
   * here or arrives by tomorrow and has no ticket in our list, and adds what Puma
   * has. Never creates, changes or cancels anything on Puma.
   */
  async recoverMissingTickets(): Promise<{ added: number; problem: string | null }> {
    const missing = (await this.reservationsWithoutTicket()).filter(
      (m) => m.items.length > 0 || Date.now() - (this.notOnPuma.get(m.number) ?? 0) >= RECOVER_ASK_AGAIN_MS,
    );
    if (missing.length === 0) return { added: 0, problem: null };

    let added = 0;
    const take = async (m: MissingTicket, booking: Record<string, unknown> | null, sure = true) => {
      if (!booking) {
        if (sure) this.notOnPuma.set(m.number, Date.now());
        return;
      }
      let ticket = await this.ticketByExternalId(String(booking.id));
      if (!ticket) {
        ticket = await this.listPumaBooking(booking, m.number, m.actor);
        added++;
      }
      await this.markArrivalItems(m.items, ticket.id);
    };

    let problem: string | null = null;
    try {
      const probe = await this.probeTicket();
      const findsByNumber = !probe || !!(await this.puma.lookupBooking(probe.number));
      if (findsByNumber) {
        for (const m of missing) {
          await new Promise((r) => setTimeout(r, this.pauseMs));
          await take(m, await this.puma.lookupBooking(m.number));
        }
      } else {
        // Puma does not even find a ticket we know: go through its list instead.
        const oldest = ymd(new Date(Date.now() - RECOVER_DAYS * DAY_MS))!;
        const from = [probe.validFrom, ...missing.map((m) => m.arrival)].sort()[0]!;
        const all = await this.puma.listBookings(from < oldest ? oldest : from);
        // "Not in the list" only counts when the list shows the ticket we know.
        const complete = all.some((b) => String(b.id) === probe.externalId);
        for (const m of missing) {
          const booking = workingBookingByNumber(all, m.number, true);
          await take(m, booking && (await this.puma.withActivationCode(booking)), complete);
        }
        if (!complete) {
          problem = `Puma zeigt bekannte Tickets weder über die Nummer noch in der Liste (${all.length} Buchungen erhalten)`;
        }
      }
    } catch (e) {
      problem = (e as Error).message;
    }
    this.log.log(
      `Fehlende Tickets: ${missing.length} Reservierung(en) ohne Ticket geprüft, ${added} von Puma nachgetragen` +
        `${problem ? `. Problem: ${problem}` : ''}.`,
    );
    return { added, problem };
  }

  /**
   * Guests who are here or arrive by tomorrow and have no working ticket in our
   * list; those whose arrival check failed at the ticket come first. An arrival
   * check whose guest got a ticket in the meantime is set right on the way.
   */
  private async reservationsWithoutTicket(): Promise<MissingTicket[]> {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const items = await this.prisma.arrivalCheckRunItem.findMany({
      where: {
        bernTicketStatus: { in: ['FAILED', 'PENDING'] },
        status: { not: 'IN_PROGRESS' },
        run: { startedAt: { gte: new Date(today.getTime() - RECOVER_DAYS * DAY_MS) } },
      },
      select: { id: true, reservationId: true, bernTicketError: true, run: { select: { createdBy: CREATOR } } },
      orderBy: { run: { startedAt: 'desc' } },
    });
    const stays = await this.prisma.reservationSnapshot.findMany({
      where: { departureDate: { gte: today }, arrivalDate: { lte: new Date(today.getTime() + DAY_MS) } },
      select: { reservationId: true, arrivalDate: true },
    });

    const byNumber = new Map<string, MissingTicket>();
    for (const stay of stays) {
      const number = normalizeBernTicketBookingNumber(stay.reservationId);
      if (number) byNumber.set(number, { number, arrival: ymd(stay.arrivalDate)!, items: [], actor: NOBODY });
    }
    for (const item of items) {
      // "… — BernTicket nicht erstellt.": our own rules said no, Puma was never asked.
      if (item.bernTicketError?.endsWith('BernTicket nicht erstellt.')) continue;
      const entry = byNumber.get(normalizeBernTicketBookingNumber(item.reservationId));
      if (!entry) continue;
      if (entry.items.length === 0) entry.actor = item.run.createdBy;
      entry.items.push(item.id);
    }

    const known = await this.workingTickets([...byNumber.keys()]);
    for (const [number, ticket] of known) {
      const entry = byNumber.get(number);
      if (entry) await this.markArrivalItems(entry.items, ticket.id);
      byNumber.delete(number);
    }
    return [...byNumber.values()].sort((a, b) => Math.sign(b.items.length) - Math.sign(a.items.length));
  }

  /** The arrival check shows a tick instead of the cross. */
  private async markArrivalItems(itemIds: string[], ticketId: string): Promise<void> {
    if (itemIds.length === 0) return;
    await this.prisma.arrivalCheckRunItem.updateMany({
      where: { id: { in: itemIds }, status: { not: 'IN_PROGRESS' } },
      data: { bernTicketStatus: 'CREATED', bernTicketId: ticketId, bernTicketError: null },
    });
  }

  /** A ticket that is surely on Puma, to see whether its search by number works. */
  private async probeTicket(): Promise<{ number: string; validFrom: string; externalId: string } | null> {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const t = await this.prisma.bernTicket.findFirst({
      where: {
        externalId: { not: null },
        bookingNumber: { not: null },
        validFrom: { not: null },
        validTo: { gte: today },
        status: { not: 'INVALIDATED' },
        platformState: { in: ['CREATED', 'REDEEMED'] },
      },
      orderBy: { createdAt: 'desc' },
    });
    return t ? { number: t.bookingNumber!, validFrom: ymd(t.validFrom)!, externalId: t.externalId! } : null;
  }

  /** Adds a booking that is only on Puma to our list, as Puma has it. */
  private listPumaBooking(
    booking: Record<string, unknown>,
    bookingNumber: string,
    actor: BernTicketActor,
  ): Promise<TicketWithCreator> {
    const facts = pumaBookingFacts(booking);
    return this.prisma.bernTicket.create({
      data: {
        guestName: facts.guestName ?? bookingNumber,
        bookingNumber,
        validFrom: dateOnly(facts.validFrom),
        validTo: dateOnly(facts.validTo),
        ticketsAmount: facts.ticketsAmount ?? 1,
        externalId: String(booking.id),
        activationCode: activationCodeFrom(booking),
        rawData: booking as Prisma.InputJsonValue,
        status: 'CREATED',
        source: 'CREATED',
        platformState: facts.state ?? 'CREATED',
        platformStateUpdatedAt: new Date(),
        createdById: actor.id,
        createdByName: actor.name,
        createdByEmail: actor.email,
      },
      include: { createdBy: CREATOR },
    });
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
    // Only a number that really changes is sent: "0175…" and "175…" are the same reservation.
    const wanted = normalizeBernTicketBookingNumber(body.bookingNumber);
    const bookingNumber =
      !wanted || wanted === normalizeBernTicketBookingNumber(ticket.bookingNumber) ? ticket.bookingNumber : wanted;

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

  /**
   * Excel → stored import → one Puma booking per row → our tickets. Reservations
   * that already have a ticket (arrival check, panel, earlier import) are skipped.
   */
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
    const known = await this.workingTickets(rows.map((r) => r.bookingNumber));
    const numberOf = (r: BernImportRow) => normalizeBernTicketBookingNumber(r.bookingNumber);
    const missing = rows.filter((r) => !known.has(numberOf(r)));
    let existing = 0;
    const gaps: PumaImportResult['errors'] = [];
    const keep = (ticket: TicketWithCreator, row: BernImportRow) => {
      existing++;
      const gap = this.gapOf(ticket, row);
      if (gap) gaps.push({ bookingNumber: numberOf(row), error: gap });
    };
    for (const row of rows) {
      const ticket = known.get(numberOf(row));
      if (ticket) keep(ticket, row);
    }

    const result: PumaImportResult =
      missing.length === 0
        ? { created: [], errors: [] }
        : await this.puma.importBookings(
            missing.map((r) => ({
              bookingNumber: numberOf(r),
              guestName: r.guestName,
              guestEmail: r.guestEmail || undefined,
              validFrom: r.validFrom,
              validTo: r.validTo,
              ticketsAmount: r.ticketsAmount,
              typeOfTicket: r.typeOfTicket || batch.ticketType || 'SINGLE',
            })),
          );

    if (result.errors.length > 0 && result.created.length === 0 && existing === 0) {
      const msg = result.errors.map((e) => `${e.bookingNumber}: ${e.error}`).join('; ');
      throw new BtApiError(`Import fehlgeschlagen: ${msg}`, 502, 'PROXY_ERROR');
    }

    const now = new Date();
    const ids: string[] = [];
    for (const item of result.created) {
      const row = missing.find((r) => numberOf(r) === item.bookingNumber);
      // Meanwhile in our list too (arrival check, the same row twice, or the repair of our list)?
      const listed = await this.ticketByExternalId(item.externalId);
      if (listed && !item.existed) {
        ids.push(listed.id);
        continue;
      }
      if (listed) {
        if (row) keep(listed, row);
        else existing++;
        continue;
      }
      const facts = item.existed ? pumaBookingFacts(item.data) : null;
      const ticket = await this.prisma.bernTicket.create({
        data: {
          guestName: row?.guestName ?? item.bookingNumber,
          bookingNumber: item.bookingNumber || null,
          otaNumber: row?.otaNumber || null,
          validFrom: dateOnly(facts?.validFrom ?? row?.validFrom),
          validTo: dateOnly(facts?.validTo ?? row?.validTo),
          ticketsAmount: facts?.ticketsAmount ?? row?.ticketsAmount ?? 1,
          externalId: item.externalId || null,
          activationCode: item.activationCode,
          rawData: item.data as Prisma.InputJsonValue,
          status: 'IMPORTED',
          source: 'IMPORTED',
          platformState: facts?.state ?? 'CREATED',
          platformStateUpdatedAt: now,
          createdById: actor.id,
          createdByName: actor.name,
          createdByEmail: actor.email,
        },
      });
      ids.push(ticket.id);
      const gap = facts && row ? this.gapOf({ ...ticket, createdBy: null }, row) : null;
      if (gap) gaps.push({ bookingNumber: item.bookingNumber, error: gap });
    }

    await this.prisma.bernTicketImport.update({
      where: { id: batch.id },
      data: { importedAt: now, ticketIds: ids },
    });
    const errors = [...result.errors, ...gaps];
    return {
      imported: ids.length,
      ticketIds: ids,
      existing: existing || undefined,
      errors: errors.length > 0 ? errors : undefined,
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
