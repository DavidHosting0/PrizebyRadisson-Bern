import { Inject, Injectable } from '@nestjs/common';
import { EmmaService } from '../emma/emma.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmmaInvoiceBridge } from './puzzel-emma-invoices';
import { PuzzelEmmaReaderService, homeHotelId, type EmmaReservationReader } from './puzzel-emma-reader.service';
import type { EmmaInvoiceReads, HotelEmma } from './puzzel-hotel-emma';
import { PuzzelHotelEmmaService } from './puzzel-hotel-emma.service';
import { hotelLabel, isHomeTeam } from './puzzel-hotels';
import { NotConnectedInvoiceBridge, type PuzzelInvoiceBridge } from './puzzel-invoice-bridge';
import { readPuzzelConfig } from './puzzel-sync-logic';

type Team = { id: string; name: string } | null | undefined;

/**
 * Which hotel's EMMA a ticket gets, decided here and nowhere else: by the
 * Puzzel team the ticket is in. The home team gets Bern's EMMA, another team
 * the sign-in of its own hotel or, without one, no EMMA at all. Never the
 * other way round, and never Bern's as a stand-in.
 */
@Injectable()
export class PuzzelTicketHotelService {
  private readonly homeTeam = readPuzzelConfig().defaultTeamName;
  private readonly home: HotelEmma;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PuzzelEmmaReaderService) reader: EmmaReservationReader,
    @Inject(EmmaService) invoices: EmmaInvoiceReads,
    private readonly others: PuzzelHotelEmmaService,
  ) {
    this.home = { hotelId: homeHotelId(), label: hotelLabel(this.homeTeam), home: true, reader, invoices };
  }

  async ofTeam(team: Team): Promise<HotelEmma | null> {
    if (!team) return null;
    return isHomeTeam(team.name, this.homeTeam) ? this.home : this.others.of(team);
  }

  /** Another hotel's EMMA sign-in was stopped after refusals; an admin has to test it. */
  async waitsForAdmin(team: Team): Promise<boolean> {
    return !!team && !isHomeTeam(team.name, this.homeTeam) && this.others.waitsForAdmin(team.id);
  }

  /** Can its reservations be searched now? Bern's always: PrizeBern keeps them too. */
  async canSearch(hotel: HotelEmma | null): Promise<boolean> {
    return !!hotel && (hotel.home || (await hotel.reader.isAvailable().catch(() => false)));
  }

  async ofTicket(ticketId: string): Promise<HotelEmma | null> {
    const ticket = await this.prisma.puzzelTicket.findUnique({ where: { id: ticketId }, select: { team: { select: { id: true, name: true } } } });
    return this.ofTeam(ticket?.team);
  }

  /** Where the invoices of this ticket's reservations come from. */
  async bridgeOf(ticketId: string): Promise<PuzzelInvoiceBridge> {
    const hotel = await this.ofTicket(ticketId);
    return hotel ? new EmmaInvoiceBridge(hotel.invoices) : new NotConnectedInvoiceBridge();
  }
}

/** Said to staff where a ticket's hotel has no EMMA. */
export const NO_EMMA = 'Für dieses Hotel ist kein EMMA-Zugang eingetragen (Admin → Puzzel). Reservierungen und Rechnungen bitte von Hand.';
