import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PuzzelMessageDirection, type Prisma } from '@prisma/client';
import type { SecretCipherService } from '../common/crypto/secret-cipher.service';
import type { ReservationSensitivePayload } from '../reservations/reservation-sensitive';
import { emptyReservation, hideReservationDetails, type GuestRequest, type ReservationKeys } from './puzzel-guest-request';
import { mailDayOf, searchRequests } from './puzzel-reservation-search.service';
import {
  MAX_STAY_ROWS,
  StoredReservationSource,
  candidateFromSnapshot,
  reservationNumberVariants,
  type SnapshotReader,
  type SnapshotRow,
} from './puzzel-stored-reservations';

// All names and numbers below are made up.

/** Stored as plain JSON here; the real cipher encrypts it. */
const cipher = { decryptSafe: (s: string) => s } as unknown as SecretCipherService;

const sensitive = (over: Partial<ReservationSensitivePayload> = {}): string =>
  JSON.stringify({ mainGuestName: null, mainClientName: null, companyName: null, groupName: null, groupId: null, bookingFileId: null, emmaStatus: '03', ...over });

let nextId = 0;
const row = (reservationId: string, arrival: string, departure: string, over: Partial<ReservationSensitivePayload> = {}, roomId: string | null = null): SnapshotRow => ({
  id: `s${String(nextId++).padStart(5, '0')}`,
  reservationId,
  arrivalDate: new Date(`${arrival}T00:00:00.000Z`),
  departureDate: new Date(`${departure}T00:00:00.000Z`),
  roomId,
  sensitiveEnc: sensitive(over),
});

/** Answers findMany like Postgres would for the queries the source makes, and counts them. */
function fakeDb(rows: SnapshotRow[]): SnapshotReader & { calls: number } {
  const db = {
    calls: 0,
    reservationSnapshot: {
      findMany: async (args: Prisma.ReservationSnapshotFindManyArgs) => {
        db.calls++;
        const where = args.where as {
          reservationId?: { in: string[] };
          arrivalDate?: { lte: Date };
          departureDate?: { gte: Date };
        };
        let out = rows.filter(
          (r) =>
            (!where.reservationId || where.reservationId.in.includes(r.reservationId)) &&
            (!where.arrivalDate || r.arrivalDate <= where.arrivalDate.lte) &&
            (!where.departureDate || r.departureDate >= where.departureDate.gte),
        );
        out = [...out].sort((a, b) => a.id.localeCompare(b.id));
        const cursor = (args.cursor as { id?: string } | undefined)?.id;
        if (cursor) out = out.filter((r) => r.id > cursor);
        return args.take ? out.slice(0, args.take) : out;
      },
    },
  };
  return db;
}

test('reservationNumberVariants: with and without the leading zeros', () => {
  assert.deepEqual(reservationNumberVariants(' 0175 000 001 '), ['0175 000 001', '0175000001']);
  assert.deepEqual(reservationNumberVariants('175000001'), ['175000001', '0175000001']);
  assert.deepEqual(reservationNumberVariants('R-1001'), ['R-1001']);
  assert.deepEqual(reservationNumberVariants('  '), []);
});

test('candidateFromSnapshot: names, label, numbers; lost web bookings do not count', () => {
  const c = candidateFromSnapshot(
    row('0100000001', '2026-11-10', '2026-11-12', { mainGuestName: 'BEISPIEL, MIA', mainClientName: 'Booking.com', groupName: 'Muster Seminar', bookingFileId: 'BK-778899' }, '410'),
    JSON.parse(sensitive({ mainGuestName: 'BEISPIEL, MIA', mainClientName: 'Booking.com', groupName: 'Muster Seminar', bookingFileId: 'BK-778899' })),
  );
  assert.ok(c);
  assert.equal(c.label, 'BEISPIEL, MIA · 10.11.–12.11.2026 · Zimmer 410');
  assert.deepEqual(c.guestNames, ['BEISPIEL, MIA', 'Booking.com']);
  assert.equal(c.companyName, 'Muster Seminar');
  assert.deepEqual(c.references, ['BK-778899']);
  assert.equal(candidateFromSnapshot(row('x', '2026-11-10', '2026-11-12'), JSON.parse(sensitive({ emmaStatus: '04' }))), null);
  assert.equal(candidateFromSnapshot(row('x', '2026-11-10', '2026-11-12'), null)?.label, '— · 10.11.–12.11.2026');
});

test('StoredReservationSource: number search, date windows page by page, each window read once', async () => {
  const rows = [
    row('0100000001', '2026-11-10', '2026-11-12', { mainGuestName: 'BEISPIEL, MIA' }),
    row('0100000002', '2026-12-01', '2026-12-03', { mainGuestName: 'Tom Beispiel', emmaStatus: '04' }),
    ...Array.from({ length: 1200 }, (_, i) => row(`02${String(i).padStart(8, '0')}`, '2026-10-20', '2026-10-21', { mainGuestName: `Gast ${i}` })),
  ];
  const db = fakeDb(rows);
  const source = new StoredReservationSource(db, cipher, 'CHBRNPR');
  assert.equal(source.canFindByNumber('reservationNumber'), true);
  assert.equal(source.canFindByNumber('invoiceNumber'), false);
  assert.deepEqual((await source.findByNumber('reservationNumber', '100000001')).map((c) => c.reservationId), ['0100000001']);
  assert.deepEqual(await source.findByNumber('bookingReference', 'BK-1'), []);

  db.calls = 0;
  const stays = await source.findByStay('2026-10-05', '2027-01-06');
  assert.equal(stays.length, 1201, 'the lost web booking is left out');
  assert.equal(db.calls, 3, 'three pages of 500');
  await source.findByStay('2026-10-05', '2027-01-06');
  assert.equal(db.calls, 3, 'read once');
  assert.deepEqual((await source.findByStay('2026-11-11', '2026-11-11')).map((c) => c.reservationId), ['0100000001']);
});

test('StoredReservationSource refuses a window with too many stays', async () => {
  const many = { reservationSnapshot: { findMany: async (args: Prisma.ReservationSnapshotFindManyArgs) => Array.from({ length: args.take ?? 0 }, (_, i) => row(`${i}`, '2026-10-20', '2026-10-21')) } };
  const source = new StoredReservationSource(many, cipher, 'CHBRNPR');
  await assert.rejects(source.findByStay('2026-01-01', '2026-12-31'), new RegExp(`Mehr als ${MAX_STAY_ROWS}`));
});

test('mailDayOf: the guest\'s first mail, in hotel time', () => {
  const mail = (direction: PuzzelMessageDirection, iso: string | null) => ({ direction, sentAt: iso ? new Date(iso) : null });
  assert.equal(
    mailDayOf(
      [mail(PuzzelMessageDirection.OUTBOUND, '2027-01-01T10:00:00Z'), mail(PuzzelMessageDirection.INBOUND, '2027-01-04T23:30:00Z'), mail(PuzzelMessageDirection.INBOUND, '2027-01-09T08:00:00Z')],
      null,
    ),
    '2027-01-05',
    'half past midnight in Bern is already the 5th',
  );
  assert.equal(mailDayOf([mail(PuzzelMessageDirection.OUTBOUND, '2027-01-01T10:00:00Z')], null), '2027-01-01');
  assert.equal(mailDayOf([mail(PuzzelMessageDirection.INBOUND, null)], new Date('2027-02-01T12:00:00Z')), '2027-02-01');
  assert.equal(mailDayOf([], null), null);
});

const request = (reservation: Partial<ReservationKeys>, action: GuestRequest['action'] = 'resend_only'): GuestRequest => ({
  action,
  label: 'x',
  reservation: { ...emptyReservation(), ...reservation },
  changes: [],
  sendTo: null,
});

test('searchRequests: one result per reservation, in order, with the steps', async () => {
  const source = new StoredReservationSource(
    fakeDb([
      row('0100000001', '2026-11-10', '2026-11-12', { mainGuestName: 'BEISPIEL, MIA' }, '410'),
      row('0100000003', '2026-12-20', '2026-12-22', { mainGuestName: 'Leo Muster' }, '211'),
    ]),
    cipher,
    'CHBRNPR',
  );
  const results = await searchRequests(
    source,
    [request({ guestName: 'Mia Beispiel' }), request({ reservationNumber: '100000003' }), request({}, 'complaint')],
    '2027-01-05',
  );
  assert.deepEqual(results.map((r) => [r.requestIndex, r.status, r.via, r.match?.reservationId ?? null]), [
    [0, 'found', 'guestMailWindow', '0100000001'],
    [1, 'found', 'reservationNumber', '0100000003'],
    [2, 'skipped', null, null],
  ]);
  assert.equal(results[0].match?.label, 'BEISPIEL, MIA · 10.11.–12.11.2026 · Zimmer 410');
  assert.deepEqual(results[0].steps.map((st) => st.outcome), ['found', 'skipped']);

  const hidden = hideReservationDetails({ searchedAt: 'now', source: 'emma_stored', mailDay: '2027-01-05', results });
  assert.deepEqual(hidden.results.map((r) => [r.status, r.match, r.candidates.length]), [
    ['found', null, 0],
    ['found', null, 0],
    ['skipped', null, 0],
  ]);
  assert.equal(hidden.results[0].steps.length, 2, 'what was searched stays visible');
});
