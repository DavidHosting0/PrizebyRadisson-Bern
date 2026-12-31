import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PuzzelReservationDecision } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeAnalysisDetails, type StoredSearchResult } from './puzzel-guest-request';
import { DecisionInputError, confirmedStays, parseChoice, parseChoices, reservationIdFrom, searchQuality, searchedAs, type DecisionChange, type SearchQuality } from './puzzel-reservation-decision';
import { NO_EMMA, PuzzelTicketHotelService } from './puzzel-ticket-hotel.service';

/** The hit rate looks back this far, so it shows how the search is now. */
export const QUALITY_DAYS = 90;

/** What the ticket page shows about a person's decision. */
export type DecisionView = { reservationId: string; requestIndex: number; byName: string | null; at: Date };

function checked<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof DecisionInputError) throw new BadRequestException(e.message);
    throw e;
  }
}

/** Another request with this reservation: it keeps it. */
const otherWith = (results: StoredSearchResult[], reservationId: string, not: number[]) =>
  results.find((r) => !not.includes(r.requestIndex) && confirmedStays(r).some((s) => s.reservationId === reservationId));

/** Keeps what people decide about a ticket's reservations. Writes nothing to Puzzel or EMMA. */
@Injectable()
export class PuzzelReservationDecisionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hotels: PuzzelTicketHotelService,
  ) {}

  private async load(ticketId: string) {
    const ticket = await this.prisma.puzzelTicket.findUnique({
      where: { id: ticketId },
      select: { team: { select: { id: true, name: true } }, analysis: { select: { details: true } } },
    });
    if (!ticket) throw new NotFoundException('Puzzel-Ticket nicht gefunden');
    if (!(await this.hotels.ofTeam(ticket.team))) throw new BadRequestException(NO_EMMA);
    return normalizeAnalysisDetails(ticket.analysis?.details);
  }

  /** "This is the right one", or "these are", for one or more requests at once. Replaces what was confirmed for them before. */
  async confirm(ticketId: string, userId: string, raw: unknown): Promise<DecisionChange> {
    const details = await this.load(ticketId);
    const choices = checked(() => parseChoices(raw, details.requests.length));
    const results = details.reservationSearch?.results ?? [];
    const asked = choices.map((c) => c.requestIndex);
    const given = results
      .filter((r) => asked.includes(r.requestIndex))
      .flatMap(confirmedStays)
      .map((s) => s.reservationId)
      .filter((id) => !choices.some((c) => c.reservationId === id));
    const replaced = given.filter((id) => !otherWith(results, id, asked));
    const used = [...results.flatMap(confirmedStays), ...choices].map((s) => s.reservationId);
    // Two requests about the same reservation: one decision.
    const unique = choices.filter((c, i) => choices.findIndex((x) => x.reservationId === c.reservationId) === i);
    await this.prisma.$transaction(async (tx) => {
      const where = { ticketId, decision: PuzzelReservationDecision.CONFIRMED, reservationId: { in: replaced } };
      const before = replaced.length ? await tx.puzzelTicketReservation.findMany({ where }) : [];
      if (before.length) await tx.puzzelTicketReservation.deleteMany({ where });
      for (const id of given) await this.moveOn(tx, ticketId, id, asked, results);
      // From a mail before, and not used for any request of this one (assignConfirmed): with the next mail it would come back beside the new one.
      if (details.reservationSearch) {
        await tx.puzzelTicketReservation.deleteMany({
          where: { ticketId, decision: PuzzelReservationDecision.CONFIRMED, requestIndex: { in: unique.map((c) => c.requestIndex) }, reservationId: { notIn: used } },
        });
      }
      for (const c of unique) {
        // Corrected after a first click: what the search had said then still counts for the hit rate.
        const first = before.find((b) => b.requestIndex === c.requestIndex);
        const searched = first ? { searchStatus: first.searchStatus, searchVia: first.searchVia, suggested: false } : searchedAs(details.reservationSearch, c);
        await this.save(tx, ticketId, userId, PuzzelReservationDecision.CONFIRMED, c, searched);
      }
    });
    return { chosen: choices };
  }

  /** A request no longer has this reservation, but another one does: from now on it counts for that one. */
  private async moveOn(db: Prisma.TransactionClient, ticketId: string, reservationId: string, from: number[], results: StoredSearchResult[]): Promise<boolean> {
    const other = otherWith(results, reservationId, from);
    if (!other) return false;
    await db.puzzelTicketReservation.updateMany({ where: { ticketId, reservationId, requestIndex: { in: from } }, data: { requestIndex: other.requestIndex } });
    return true;
  }

  /** "Not this one": the search leaves it out for this ticket, or only for this request when another one has it. One that it offers for another request stays there. */
  async reject(ticketId: string, userId: string, raw: unknown): Promise<DecisionChange> {
    const details = await this.load(ticketId);
    const choice = checked(() => parseChoice(raw, details.requests.length));
    if (await this.moveOn(this.prisma, ticketId, choice.reservationId, [choice.requestIndex], details.reservationSearch?.results ?? [])) return { released: choice };
    await this.save(this.prisma, ticketId, userId, PuzzelReservationDecision.REJECTED, choice, searchedAs(details.reservationSearch, choice));
    return { released: choice };
  }

  private save(
    db: Prisma.TransactionClient,
    ticketId: string,
    userId: string,
    decision: PuzzelReservationDecision,
    choice: { requestIndex: number; reservationId: string },
    searched: { searchStatus: string | null; searchVia: string | null; suggested: boolean },
  ) {
    const data = { decision, requestIndex: choice.requestIndex, decidedByUserId: userId };
    return db.puzzelTicketReservation.upsert({
      where: { ticketId_reservationId: { ticketId, reservationId: choice.reservationId } },
      create: { ticketId, reservationId: choice.reservationId, ...data, ...searched },
      // How the search had it the first time is what counts: a second click only corrects the first.
      update: data,
    });
  }

  /** Take a decision back; the search decides again. */
  async undo(ticketId: string, rawReservationId: string): Promise<DecisionChange> {
    await this.load(ticketId);
    const reservationId = checked(() => reservationIdFrom(rawReservationId));
    await this.prisma.puzzelTicketReservation.deleteMany({ where: { ticketId, reservationId } });
    return { forgiven: reservationId };
  }

  /** The decisions of a ticket with the names of who made them, for the ticket page. */
  async view(ticketId: string): Promise<{ confirmed: DecisionView[]; rejected: DecisionView[] }> {
    const rows = await this.prisma.puzzelTicketReservation.findMany({ where: { ticketId }, orderBy: { updatedAt: 'asc' } });
    const users = rows.length
      ? await this.prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.decidedByUserId))] } }, select: { id: true, name: true } })
      : [];
    const of = (decision: PuzzelReservationDecision): DecisionView[] =>
      rows
        .filter((r) => r.decision === decision)
        .map((r) => ({
          reservationId: r.reservationId,
          requestIndex: r.requestIndex,
          byName: users.find((u) => u.id === r.decidedByUserId)?.name ?? null,
          at: r.updatedAt,
        }));
    return { confirmed: of(PuzzelReservationDecision.CONFIRMED), rejected: of(PuzzelReservationDecision.REJECTED) };
  }

  /** How often the search was right, from the decisions of the last months. Numbers only. */
  async quality(now = new Date()): Promise<SearchQuality & { days: number }> {
    const rows = await this.prisma.puzzelTicketReservation.findMany({
      where: { createdAt: { gte: new Date(now.getTime() - QUALITY_DAYS * 86_400_000) } },
      select: { ticketId: true, reservationId: true, decision: true, requestIndex: true, searchStatus: true, suggested: true },
    });
    return { ...searchQuality(rows), days: QUALITY_DAYS };
  }
}
