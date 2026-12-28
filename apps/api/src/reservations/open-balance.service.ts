import { Inject, Injectable, Logger, forwardRef } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isNightAuditWindow, openBalanceFromFolios, type OpenBalance } from '@housekeeping/shared';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { EmmaService } from '../emma/emma.service';
import { PrismaService } from '../prisma/prisma.service';
import { nightAuditDone } from './night-audit';
import { decryptFolioBundle } from './reservation-folio-bundle';

/** Amounts older than this are read again. */
const MAX_AGE_MS = 15 * 60_000;
/** Reservations per round. The sync starts a round every three minutes, so a full house is through in about ten. */
const PER_ROUND = 60;

/** Everybody in the house or expected today: the guests on the backup report. */
export function currentGuestsWhere(hotelId: string) {
  return {
    hotelId,
    checkOut: false,
    OR: [{ checkIn: true }, { inTodayArrivals: true }, { checkInQueue: true }],
  } satisfies Prisma.ReservationSnapshotWhereInput;
}

export function openBalanceColumns(open: OpenBalance, askedAt: Date) {
  return {
    openBalance: open.amount,
    openBalanceCurrency: open.currency,
    openBalanceByFolio: open.byFolio,
    openBalanceFetchedAt: askedAt,
  } satisfies Prisma.ReservationSnapshotUpdateInput;
}

/**
 * Keeps the open amount of every current guest up to date, so the backup report has it
 * when EMMA goes down, with or without an arrival check. Only reads from EMMA: nothing is opened or
 * locked there, so nobody working on the same reservation notices. One amount per reservation is
 * kept here, a new one replaces the old one.
 */
@Injectable()
export class OpenBalanceService {
  private readonly log = new Logger(OpenBalanceService.name);
  private running = false;
  private storedFoliosTaken = false;
  /** Last attempt per reservation, so one EMMA cannot answer for does not hold up the others. */
  private readonly triedAt = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipherService,
    @Inject(forwardRef(() => EmmaService))
    private readonly emma: EmmaService,
  ) {}

  async refresh(hotelId = process.env.EMMA_HOTEL_ID?.trim() || 'CHBRNPR'): Promise<{ asked: number; stored: number }> {
    if (this.running || process.env.EMMA_OPEN_BALANCE_REFRESH === 'false') return { asked: 0, stored: 0 };
    this.running = true;
    try {
      // EMMA has its own work to do on the folios then. Everybody's amount was read after midnight.
      if (isNightAuditWindow(new Date()) && !(await nightAuditDone(this.prisma))) return { asked: 0, stored: 0 };
      await this.takeFromStoredFolios(hotelId);
      const ids = await this.due(hotelId);
      if (ids.length === 0) return { asked: 0, stored: 0 };

      const askedAt = new Date();
      for (const id of ids) this.triedAt.set(id, askedAt.getTime());
      const balances = await this.emma.fetchOpenBalancesFromEmma(ids, hotelId);
      let stored = 0;
      for (const [reservationId, open] of balances) stored += await this.store(hotelId, reservationId, open, askedAt);
      this.log.log(`[Open balances] ${stored} of ${ids.length} amounts updated`);
      return { asked: ids.length, stored };
    } finally {
      this.running = false;
    }
  }

  private async due(hotelId: string): Promise<string[]> {
    const before = Date.now() - MAX_AGE_MS;
    for (const [id, at] of this.triedAt) if (at < before) this.triedAt.delete(id);
    const rows = await this.prisma.reservationSnapshot.findMany({
      where: {
        ...currentGuestsWhere(hotelId),
        AND: [{ OR: [{ openBalanceFetchedAt: null }, { openBalanceFetchedAt: { lt: new Date(before) } }] }],
      },
      orderBy: { openBalanceFetchedAt: { sort: 'asc', nulls: 'first' } },
      select: { reservationId: true },
    });
    return rows
      .map((r) => r.reservationId)
      .filter((id) => !this.triedAt.has(id))
      .slice(0, PER_ROUND);
  }

  /**
   * Once after the start: folios read before there were columns for the amount.
   * One at a time, a folio can be several MB.
   */
  private async takeFromStoredFolios(hotelId: string): Promise<void> {
    if (this.storedFoliosTaken) return;
    const rows = await this.prisma.reservationSnapshot.findMany({
      where: { ...currentGuestsWhere(hotelId), openBalanceFetchedAt: null, folioFetchedAt: { not: null } },
      select: { id: true, reservationId: true },
    });
    for (const { id, reservationId } of rows) {
      const row = await this.prisma.reservationSnapshot.findUnique({
        where: { id },
        select: { folioEnc: true, folioFetchedAt: true },
      });
      const folio = decryptFolioBundle(this.cipher, row?.folioEnc);
      const open = folio && openBalanceFromFolios(folio.reservation, folio.folios);
      if (open && row?.folioFetchedAt) await this.store(hotelId, reservationId, open, row.folioFetchedAt);
    }
    this.storedFoliosTaken = true;
  }

  /** Never over a newer amount: the arrival check may have moved or paid something in the meantime. */
  private async store(hotelId: string, reservationId: string, open: OpenBalance, askedAt: Date): Promise<number> {
    const { count } = await this.prisma.reservationSnapshot.updateMany({
      where: {
        hotelId,
        reservationId,
        OR: [{ openBalanceFetchedAt: null }, { openBalanceFetchedAt: { lt: askedAt } }],
      },
      data: openBalanceColumns(open, askedAt),
    });
    return count;
  }
}
