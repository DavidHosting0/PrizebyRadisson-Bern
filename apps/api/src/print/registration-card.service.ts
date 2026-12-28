import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { ReservationEmmaDetailBundle } from '@housekeeping/shared';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { EMMA_DEFAULT_HOTEL_ID } from '../emma/emma-odata-client';
import { EmmaService } from '../emma/emma.service';
import { PrismaService } from '../prisma/prisma.service';
import { decryptDetailBundle } from '../reservations/reservation-detail-bundle';
import { buildRegistrationCard } from './registration-card-data';
import { renderRegistrationCardPdf } from './registration-card-pdf';

/** Somebody is waiting at the desk: after this the stored data has to do. */
const EMMA_WAIT_MS = 15_000;

export type RegistrationCardFile = {
  filename: string;
  body: Buffer;
  /** Set when EMMA did not answer and the data is from an earlier fetch. */
  storedAt: Date | null;
};

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`EMMA did not answer within ${ms / 1000} s`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Registration card of one reservation. EMMA is only read, and neither the PDF nor the
 * guest data fetched for it is stored.
 */
@Injectable()
export class RegistrationCardService {
  private readonly log = new Logger(RegistrationCardService.name);

  constructor(
    private readonly emma: EmmaService,
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipherService,
  ) {}

  async pdf(reservationNumber: string): Promise<RegistrationCardFile> {
    const number = reservationNumber.trim();
    if (!/^\d{6,10}$/.test(number)) throw new BadRequestException('Ungültige Reservationsnummer.');
    // EMMA shows "175…" but stores the number with ten digits.
    const reservationId = number.padStart(10, '0');

    const { detail, folios, storedAt } = await this.load(reservationId);
    return {
      filename: `registration-card-${number.replace(/^0+/, '')}.pdf`,
      body: await renderRegistrationCardPdf(buildRegistrationCard(detail, folios)),
      storedAt,
    };
  }

  private async load(reservationId: string): Promise<{
    detail: ReservationEmmaDetailBundle;
    folios: Record<string, unknown>[] | null;
    storedAt: Date | null;
  }> {
    const hotelId = process.env.EMMA_HOTEL_ID?.trim() || EMMA_DEFAULT_HOTEL_ID;
    try {
      const { bundle, folios } = await withTimeout(
        this.emma.fetchReservationDetailFromEmma(reservationId, hotelId, { folios: true }),
        EMMA_WAIT_MS,
      );
      return { detail: bundle, folios, storedAt: null };
    } catch (error) {
      this.log.warn(`EMMA failed for ${reservationId}: ${error instanceof Error ? error.message : String(error)}`);
    }
    const row = await this.prisma.reservationSnapshot.findUnique({
      where: { hotelId_reservationId: { hotelId, reservationId } },
      select: { detailEnc: true, detailFetchedAt: true },
    });
    const detail = decryptDetailBundle(this.cipher, row?.detailEnc);
    if (!detail) {
      throw new ServiceUnavailableException('EMMA antwortet nicht, und für diese Reservation sind keine Daten gespeichert.');
    }
    return { detail, folios: null, storedAt: row?.detailFetchedAt ?? new Date(detail.fetchedAt) };
  }
}
