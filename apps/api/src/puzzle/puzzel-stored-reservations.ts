import type { Prisma } from '@prisma/client';
import type { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { decryptDetailBundle } from '../reservations/reservation-detail-bundle';
import { decryptSensitivePayload, type ReservationSensitivePayload } from '../reservations/reservation-sensitive';
import { isBookingCode, type NumberKind, type ReservationCandidate, type ReservationContacts, type ReservationSource } from './puzzel-reservation-match';

/**
 * The reservations PrizeBern already keeps from EMMA (ReservationSnapshot:
 * every reservation the EMMA sync saw as an arrival or in house, kept two
 * years), as a source for the search plan. Reads only: no EMMA call, no
 * write.
 *
 * Names are stored encrypted, so a name cannot be searched in SQL: the stays
 * of a date window are read page by page (only the dates, the room and the
 * encrypted names, never the big detail or folio columns), decrypted and
 * compared in code. Reservations of the future are not in it until they
 * arrive, and invoice numbers and platform booking numbers cannot be
 * searched directly; the plan then looks through the stays of the time in
 * question.
 *
 * Other guests and mail addresses are only in the details of a reservation
 * (detailEnc), which are kept only when someone loaded them in PrizeBern;
 * contactsOf reads them for one reservation, after it was found.
 */

export const STORED_SOURCE = 'emma_stored';

/** Rows read per page. */
const PAGE = 500;
/** More stays than this in one window: the step fails rather than holding them all. */
export const MAX_STAY_ROWS = 40_000;
/** Lost or declined web bookings ("WEB GUEST"): never what a guest means. */
const SKIPPED_STATUSES = new Set(['04']);

const SELECT = {
  id: true,
  reservationId: true,
  arrivalDate: true,
  departureDate: true,
  roomId: true,
  sensitiveEnc: true,
} satisfies Prisma.ReservationSnapshotSelect;

export type SnapshotRow = Prisma.ReservationSnapshotGetPayload<{ select: typeof SELECT }>;

/** The part of PrismaService this source uses. */
export type SnapshotReader = {
  reservationSnapshot: {
    findMany(args: Prisma.ReservationSnapshotFindManyArgs): Promise<SnapshotRow[]>;
    findFirst(args: Prisma.ReservationSnapshotFindFirstArgs): Promise<{ detailEnc: string | null } | null>;
  };
};

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const de = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;

/**
 * The forms a reservation number may be stored in: EMMA's are ten digits
 * with leading zeros ("0175792544"); guests often drop the zeros or add
 * spaces.
 */
export function reservationNumberVariants(value: string): string[] {
  const raw = value.trim();
  const digits = isBookingCode(raw) ? '' : raw.replace(/\D/g, '');
  const out = new Set<string>();
  if (raw && raw.length <= 30) out.add(raw);
  if (digits.length >= 6 && digits.length <= 10) {
    out.add(digits);
    out.add(digits.padStart(10, '0'));
  }
  return [...out];
}

/** The names and numbers of a reservation the search compares. */
export type ReservationTexts = Pick<ReservationSensitivePayload, 'mainGuestName' | 'mainClientName' | 'companyName' | 'groupName' | 'bookingFileId' | 'groupId' | 'emmaStatus'>;

/** A reservation (stored, or just read from EMMA) as the search compares it; null when it does not count. */
export function candidateFromSnapshot(
  row: Pick<SnapshotRow, 'reservationId' | 'arrivalDate' | 'departureDate' | 'roomId'>,
  s: ReservationTexts | null,
): ReservationCandidate | null {
  if (s?.emmaStatus && SKIPPED_STATUSES.has(s.emmaStatus.trim())) return null;
  const arrivalDate = isoDay(row.arrivalDate);
  const departureDate = isoDay(row.departureDate);
  const guest = s?.mainGuestName?.trim() || null;
  const room = row.roomId?.trim() || null;
  const names = [guest, s?.mainClientName?.trim() || null].filter((n): n is string => !!n);
  return {
    reservationId: row.reservationId,
    label: [guest ?? '—', `${de(arrivalDate)}–${de(departureDate)}${departureDate.slice(0, 4)}`, room ? `Zimmer ${room}` : null]
      .filter(Boolean)
      .join(' · '),
    guestNames: names,
    arrivalDate,
    departureDate,
    roomNumber: room,
    // The lists the sync reads have no company column, so the client is mostly the only place with the company.
    companyNames: [s?.mainClientName, s?.companyName, s?.groupName].map((n) => n?.trim()).filter((n): n is string => !!n),
    references: [s?.bookingFileId, s?.groupId].filter((x): x is string => !!x?.trim()).map((x) => x.trim()),
  };
}

/** Names and mail addresses from the guests of one reservation (EMMA's Guests rows). */
export function contactsFromGuests(guests: Record<string, unknown>[]): ReservationContacts {
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  return {
    names: guests.map((g) => (text(g.Surname) ? [text(g.Surname), text(g.FirstName)].filter(Boolean).join(', ') : text(g.Name))).filter(Boolean),
    mails: guests.map((g) => text(g.Mail)).filter(Boolean),
  };
}

export class StoredReservationSource implements ReservationSource {
  /** Windows already read, for the other reservations of the same ticket. */
  private readonly windows = new Map<string, Promise<ReservationCandidate[]>>();

  constructor(
    private readonly db: SnapshotReader,
    private readonly cipher: SecretCipherService,
    private readonly hotelId: string,
  ) {}

  canFindByNumber(kind: NumberKind): boolean {
    return kind === 'reservationNumber';
  }

  async findByNumber(kind: NumberKind, value: string): Promise<ReservationCandidate[]> {
    if (kind !== 'reservationNumber') return [];
    const ids = reservationNumberVariants(value);
    if (!ids.length) return [];
    const rows = await this.db.reservationSnapshot.findMany({ where: { hotelId: this.hotelId, reservationId: { in: ids } }, select: SELECT });
    return this.toCandidates(rows);
  }

  findByStay(from: string, to: string): Promise<ReservationCandidate[]> {
    const key = `${from}..${to}`;
    let hit = this.windows.get(key);
    if (!hit) {
      hit = this.readWindow(from, to);
      this.windows.set(key, hit);
      hit.catch(() => this.windows.delete(key));
    }
    return hit;
  }

  async contactsOf(reservationId: string): Promise<ReservationContacts> {
    const row = await this.db.reservationSnapshot.findFirst({ where: { hotelId: this.hotelId, reservationId }, select: { detailEnc: true } });
    return contactsFromGuests(decryptDetailBundle(this.cipher, row?.detailEnc)?.guests ?? []);
  }

  private async readWindow(from: string, to: string): Promise<ReservationCandidate[]> {
    const out: ReservationCandidate[] = [];
    let cursor: string | null = null;
    let read = 0;
    for (;;) {
      const rows = await this.db.reservationSnapshot.findMany({
        where: {
          hotelId: this.hotelId,
          arrivalDate: { lte: new Date(`${to}T00:00:00.000Z`) },
          departureDate: { gte: new Date(`${from}T00:00:00.000Z`) },
        },
        select: SELECT,
        orderBy: { id: 'asc' },
        take: PAGE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      read += rows.length;
      if (read > MAX_STAY_ROWS) throw new Error(`Mehr als ${MAX_STAY_ROWS} Reservierungen im Zeitraum`);
      out.push(...this.toCandidates(rows));
      if (rows.length < PAGE) return out;
      cursor = rows[rows.length - 1].id;
    }
  }

  private toCandidates(rows: SnapshotRow[]): ReservationCandidate[] {
    return rows
      .map((row) => candidateFromSnapshot(row, decryptSensitivePayload(this.cipher, row.sensitiveEnc)))
      .filter((c): c is ReservationCandidate => !!c);
  }
}
