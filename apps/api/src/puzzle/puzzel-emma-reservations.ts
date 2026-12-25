import { normalizeEmmaRoomNumber } from '../emma/emma-room-status-sync';
import { parseEmmaDateOnly } from '../reservations/reservation-sensitive';
import type { EmmaReservationReader, EmmaRow } from './puzzel-emma-reader.service';
import type { NumberKind, ReservationCandidate, ReservationContacts, ReservationSource } from './puzzel-reservation-match';
import { candidateFromSnapshot, contactsFromGuests } from './puzzel-stored-reservations';

/**
 * EMMA itself as the source for the search plan, with the reservations
 * PrizeBern keeps from EMMA behind it.
 *
 * Asked in EMMA: a reservation by its number (also one that is still to come
 * or long past, with today's data), and the guests of a reservation with
 * their mail addresses. Still searched in the stored reservations: stays by
 * date, because it is not confirmed yet how EMMA filters its list by date and
 * name (docs/PUZZEL-RESERVATION-SEARCH.md, section 6).
 *
 * Made for one ticket. When EMMA does not answer, the stored reservations do,
 * and EMMA is not asked again for this ticket.
 */

export const LIVE_SOURCE = 'emma_live';
/** Reads per ticket at most: a mail with a common name must not keep EMMA busy. After that the stored reservations answer. */
export const MAX_EMMA_READS = 30;

/** The number as EMMA has it: ten digits with leading zeros. Null when it cannot be one. */
export function emmaReservationNumber(value: string): string | null {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 6 && digits.length <= 10 ? digits.padStart(10, '0') : null;
}

/** A reservation as EMMA sends it, for the search. Null when it does not count, or is not the one that was asked for. */
export function candidateFromEmma(row: EmmaRow | null, reservationId: string): ReservationCandidate | null {
  const text = (key: string) => {
    const v = row?.[key];
    return v === null || v === undefined ? null : String(v).trim() || null;
  };
  const arrivalDate = parseEmmaDateOnly(row?.ArrivalDate);
  const departureDate = parseEmmaDateOnly(row?.DepartureDate);
  if (emmaReservationNumber(text('ReservationId') ?? '') !== reservationId || !arrivalDate || !departureDate) return null;
  const room = text('RoomId');
  return candidateFromSnapshot(
    { reservationId, arrivalDate, departureDate, roomId: room && normalizeEmmaRoomNumber(room) },
    {
      mainGuestName: text('MainGuestName'),
      mainClientName: text('MainClientName'),
      companyName: text('CompanyName'),
      groupName: text('GroupName'),
      bookingFileId: text('BookingFileId'),
      groupId: text('GroupId'),
      emmaStatus: text('Status'),
    },
  );
}

export class EmmaReservationSource implements ReservationSource {
  /** EMMA has answered at least once. */
  answered = false;
  private down = false;
  private reads = 0;

  constructor(
    private readonly emma: EmmaReservationReader,
    private readonly stored: ReservationSource,
    private readonly hotelId: string,
    private readonly onError: (e: unknown) => void = () => undefined,
  ) {}

  canFindByNumber(kind: NumberKind): boolean {
    return this.stored.canFindByNumber?.(kind) ?? true;
  }

  async findByNumber(kind: NumberKind, value: string): Promise<ReservationCandidate[]> {
    const id = kind === 'reservationNumber' ? emmaReservationNumber(value) : null;
    const live = id && candidateFromEmma(await this.ask(() => this.emma.reservation(this.hotelId, id)), id);
    return live ? [live] : this.stored.findByNumber(kind, value);
  }

  findByStay(from: string, to: string): Promise<ReservationCandidate[]> {
    return this.stored.findByStay(from, to);
  }

  async contactsOf(reservationId: string): Promise<ReservationContacts> {
    const id = emmaReservationNumber(reservationId);
    const guests = id && (await this.ask(() => this.emma.guests(this.hotelId, id)));
    if (guests && guests.length) return contactsFromGuests(guests);
    return (await this.stored.contactsOf?.(reservationId)) ?? { names: [], mails: [] };
  }

  private async ask<T>(read: () => Promise<T>): Promise<T | null> {
    if (this.down || this.reads >= MAX_EMMA_READS) return null;
    this.reads++;
    try {
      const answer = await read();
      this.answered = true;
      return answer;
    } catch (e) {
      this.down = true;
      this.onError(e);
      return null;
    }
  }
}
