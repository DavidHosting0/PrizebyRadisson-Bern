import type { SecretCipherService } from '../../src/common/crypto/secret-cipher.service';
import { referenceKey, type ReservationCandidate, type ReservationSource } from '../../src/puzzle/puzzel-reservation-match';
import { StoredReservationSource } from '../../src/puzzle/puzzel-stored-reservations';
import { allStays, madeUpDatabase, type MadeUpStay } from './hotel';

/**
 * The made-up hotel seen in two ways: as PrizeBern has it stored today, and as
 * EMMA itself could be asked later (docs/PUZZEL-RESERVATION-SEARCH.md, section
 * 6). The second one shows what the same search plan brings once EMMA is
 * connected; it is a stand-in and knows nothing of the real EMMA.
 */

/** Stored as plain JSON in the made-up hotel; the real cipher encrypts it. */
const cipher = { decryptSafe: (s: string) => s } as unknown as SecretCipherService;

export const storedSource = (): ReservationSource => new StoredReservationSource(madeUpDatabase(), cipher, 'CHBRNPR');

/** Also finds invoice numbers, platform numbers, mail addresses and stays to come, and knows the guests of every reservation. */
export function emmaSource(): ReservationSource {
  const stays = allStays();
  const list = new StoredReservationSource(madeUpDatabase(stays), cipher, 'CHBRNPR');
  const open = async (found: MadeUpStay[]): Promise<ReservationCandidate[]> => (await Promise.all(found.map((s) => list.findByNumber('reservationNumber', s.id)))).flat();
  return {
    findByNumber: (kind, value) => {
      if (kind === 'reservationNumber') return list.findByNumber(kind, value);
      const key = referenceKey(value);
      const numbers = (s: MadeUpStay) => (kind === 'invoiceNumber' ? (s.invoices ?? []) : [s.platformNumber, s.bookingFile].filter((n): n is string => !!n));
      return open(stays.filter((s) => numbers(s).some((n) => referenceKey(n) === key)));
    },
    findByStay: (from, to) => list.findByStay(from, to),
    findByAddress: (address, from, to) => open(stays.filter((s) => s.mails?.includes(address) && s.arrival <= to && s.departure >= from)),
    contactsOf: async (id) => {
      const s = stays.find((x) => x.id === id);
      return { names: s ? [s.guest, ...(s.others ?? [])] : [], mails: s?.mails ?? [] };
    },
  };
}
