import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PuzzelMessageDirection, type Prisma } from '@prisma/client';
import type { SecretCipherService } from '../common/crypto/secret-cipher.service';
import type { ReservationSensitivePayload } from '../reservations/reservation-sensitive';
import { emptyReservation, hideReservationDetails, normalizeAnalysisDetails, type GuestRequest, type ReservationKeys, type StoredSearchResult } from './puzzel-guest-request';
import { maxEmmaReads } from './puzzel-emma-reservations';
import { awaitsEmma, reservationState } from './puzzel-reply';
import type { EmmaReservationReader } from './puzzel-emma-reader.service';
import type { HotelEmma } from './puzzel-hotel-emma';
import {
  PuzzelReservationSearchService,
  RETRIES_PER_RUN,
  EMMA_RETRY_AFTER_MS,
  RETRY_AFTER_MS,
  mailDayOf,
  searchDue,
  searchRequests,
} from './puzzel-reservation-search.service';
import {
  MAX_STAY_ROWS,
  StoredReservationSource,
  candidateFromSnapshot,
  reservationNumberVariants,
  type SnapshotReader,
  type SnapshotRow,
} from './puzzel-stored-reservations';
import { PuzzelTicketHotelService } from './puzzel-ticket-hotel.service';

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
function fakeDb(rows: SnapshotRow[], details: Record<string, unknown> = {}): SnapshotReader & { calls: number } {
  const db = {
    calls: 0,
    reservationSnapshot: {
      findFirst: async (args: Prisma.ReservationSnapshotFindFirstArgs) => {
        const guests = details[args.where?.reservationId as string];
        return { detailEnc: guests ? JSON.stringify({ guests }) : null };
      },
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
  assert.deepEqual(c.companyNames, ['Booking.com', 'Muster Seminar']);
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
  const many = { reservationSnapshot: { findFirst: async () => null, findMany: async (args: Prisma.ReservationSnapshotFindManyArgs) => Array.from({ length: args.take ?? 0 }, (_, i) => row(`${i}`, '2026-10-20', '2026-10-21')) } };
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
  allStays: false,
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
  assert.deepEqual(results[0].steps.map((st) => st.outcome), ['found', 'skipped', 'skipped']);

  const hidden = hideReservationDetails({ searchedAt: 'now', source: 'emma_stored', mailDay: '2027-01-05', results });
  assert.deepEqual(hidden.results.map((r) => [r.status, r.match, r.candidates.length]), [
    ['found', null, 0],
    ['found', null, 0],
    ['skipped', null, 0],
  ]);
  assert.equal(hidden.results[0].steps.length, 3, 'what was searched stays visible');
});

test('searchRequests: a first name and a day alone are offered, not taken', async () => {
  const db = fakeDb(
    [row('0100000001', '2026-11-10', '2026-11-12', { mainGuestName: 'BEISPIEL, MIA' }, '410'), row('0100000002', '2026-11-20', '2026-11-22', { mainGuestName: 'VAN DEN PROBE, IDA' }, '411')],
    {},
  );
  const source = new StoredReservationSource(db, cipher, 'CHBRNPR');
  const sender = { address: 'x@example.com', name: 'Mia', signedName: 'Mia', signedCompany: null, codes: [] };
  const asked = async (r: Partial<ReservationKeys>, from = sender) => {
    const [found] = await searchRequests(source, [request({ arrivalDate: '2026-11-10', ...r })], '2026-11-20', from);
    return [found.status, found.match?.reservationId ?? null, found.candidates.map((c) => c.reservationId), found.sender?.reason ?? null];
  };
  const offered = ['choose', null, ['0100000001'], null];
  assert.deepEqual(await asked({ guestName: 'Mia' }), offered);
  assert.deepEqual(await asked({ guestName: 'Lea Muster', otherGuestNames: 'Mia' }), offered, 'a companion');
  // More than a first name: whoever asks for them, it is taken.
  const taken = ['found', '0100000001', [], 'stranger'];
  assert.deepEqual(await asked({ guestName: 'Mia Beispiel' }, { ...sender, name: 'Petra Vorlage', signedName: null }), taken);
  assert.deepEqual(await asked({ guestName: 'Frau Beispiel' }), taken);
  assert.deepEqual(await asked({ guestName: 'Mia', roomNumber: '410' }), taken);
  assert.deepEqual(await asked({ guestName: 'Mia' }, { ...sender, name: 'Mia Beispiel' }), ['found', '0100000001', [], 'name']);
  assert.deepEqual(await asked({ guestName: 'Frau Probe', arrivalDate: '2026-11-20' }), ['found', '0100000002', [], 'stranger']);

  // Stored before: the sender did not fit, and that stopped it.
  const requests = [request({ guestName: 'Mia Beispiel', arrivalDate: '2026-11-10' })];
  const [full] = await searchRequests(source, requests, '2026-11-20', { ...sender, name: 'Petra Vorlage', signedName: null });
  const old = (names: string[]) => {
    const steps = full.steps.map((s) => ({ ...s, match: { ...s.match, names } }));
    const results = [{ ...full, steps, sender: { fits: false, reason: 'stranger' } }];
    const [r] = normalizeAnalysisDetails({ schemaVersion: 3, requests, reservationSearch: { searchedAt: 'now', source: 'emma', mailDay: null, results } }).reservationSearch!.results;
    return [r.status, r.match?.reservationId ?? null, r.candidates.map((c) => c.reservationId), r.sender?.reason ?? null];
  };
  assert.deepEqual([old(['Mia']), old(['Mia Beispiel'])], [offered, taken]);
});

test('searchRequests: compares the sender with the one reservation that was found, also with its other guests', async () => {
  const db = fakeDb(
    [
      row('0100000001', '2026-11-10', '2026-11-12', { mainGuestName: 'BEISPIEL, MIA' }, '410'),
      row('0100000003', '2026-12-20', '2026-12-22', { mainGuestName: 'Leo Muster' }, '211'),
    ],
    { '0100000001': [{ Surname: 'PROBE', FirstName: 'ANNA', Mail: 'anna.probe@example.com' }, { Name: 'BEISPIEL, MIA', Mail: null }] },
  );
  const source = new StoredReservationSource(db, cipher, 'CHBRNPR');
  assert.deepEqual(await source.contactsOf('0100000001'), { names: ['PROBE, ANNA', 'BEISPIEL, MIA'], mails: ['anna.probe@example.com'] });
  assert.deepEqual(await source.contactsOf('0100000003'), { names: [], mails: [] }, 'no details stored');

  const sender = { address: 'anna.probe@example.com', name: null, signedName: null, signedCompany: null, codes: [] };
  const requests = [request({ reservationNumber: '0100000001' }), request({ reservationNumber: '0100000003' }), request({ guestName: 'Nina Niemand' })];
  const results = await searchRequests(source, requests, '2027-01-05', sender);
  assert.deepEqual(results.map((r) => r.sender), [{ fits: true, reason: 'email' }, { fits: true, reason: 'stranger' }, null]);
  assert.deepEqual((await searchRequests(source, requests, '2027-01-05')).map((r) => r.sender), [null, null, null], 'nobody to compare');

  // The names still count when the addresses cannot be read.
  source.contactsOf = async () => Promise.reject(new Error('offline'));
  const offline = await searchRequests(source, requests, '2027-01-05', { ...sender, address: 'x@example.com', signedName: 'Mia Beispiel' });
  assert.deepEqual(offline[0].sender, { fits: true, reason: 'name' });

  const search = { searchedAt: 'now', source: 'emma_stored', mailDay: '2027-01-05', results };
  assert.deepEqual(hideReservationDetails(search).results.map((r) => r.sender), [{ fits: true, reason: null }, { fits: true, reason: null }, null]);
  // As it comes back from the database; searches from before the check have none, and older ones say that a stranger does not fit.
  const { sender: _gone, ...before } = results[0];
  const stored = normalizeAnalysisDetails({ schemaVersion: 3, requests, reservationSearch: { ...search, results: [before, { ...results[1], sender: { fits: false, reason: 'stranger' } }, { ...results[1], sender: { fits: false, reason: 'last_name' } }] } });
  assert.deepEqual(stored.reservationSearch?.results.map((r) => r.sender), [null, { fits: true, reason: 'stranger' }, { fits: false, reason: 'last_name' }]);
  // Two stays of one request: the doubt about the second one still counts.
  const [stranger, namesake] = [{ fits: false, reason: 'stranger' }, { fits: false, reason: 'last_name' }];
  const two = { ...results[1], confirmed: true, match: { ...results[1].match, sender: stranger }, more: [{ ...results[0].match, sender: namesake }], sender: stranger };
  const [both] = normalizeAnalysisDetails({ schemaVersion: 3, requests, reservationSearch: { ...search, results: [two] } }).reservationSearch!.results;
  assert.deepEqual([both.match?.sender?.fits, both.more[0].sender, both.sender], [true, namesake, namesake]);
});

// ---------------------------------------------------------------------------
// Searching again
// ---------------------------------------------------------------------------

const NOW = new Date('2027-01-05T12:00:00.000Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3600_000).toISOString();
const searchResult = (status: string) => ({ requestIndex: 0, status, via: null, match: null, candidates: [], note: null, steps: [] });
const analysisDetails = (search: { hoursAgo: number; statuses: string[] } | null, guestName = 'Mia Beispiel') => ({
  schemaVersion: 3,
  topics: ['invoice'],
  requests: [request({ guestName })],
  reservationSearch: search && { searchedAt: hoursAgo(search.hoursAgo), source: 'emma_stored', mailDay: '2027-01-05', results: search.statuses.map(searchResult) },
});

test('searchDue: never searched, or something not found and long enough ago', () => {
  const due = (search: Parameters<typeof analysisDetails>[0]) => searchDue(analysisDetails(search) as never, NOW);
  const old = RETRY_AFTER_MS / 3600_000 + 1;
  assert.equal(due(null), true);
  assert.equal(due({ hoursAgo: old, statuses: ['found', 'not_found'] }), true);
  assert.equal(due({ hoursAgo: 1, statuses: ['not_found'] }), false);
  assert.equal(due({ hoursAgo: old, statuses: ['found', 'choose', 'skipped'] }), false);
  assert.equal(searchDue({ requests: [], reservationSearch: null }, NOW), false);
});

test('searchDue: soon again when EMMA did not answer and the reply waits for it', () => {
  const after = (ms: number, source: string) => {
    const d = analysisDetails({ hoursAgo: ms / 3600_000, statuses: ['not_found'] }) as { requests: object[]; reservationSearch: { results: object[] } };
    const requests = d.requests.map((r) => ({ ...r, action: 'resend_only' }));
    return searchDue({ requests, reservationSearch: { ...d.reservationSearch, source, results: d.reservationSearch.results.map((r) => ({ ...r, steps: [{}] })) } } as never, NOW);
  };
  assert.deepEqual([after(EMMA_RETRY_AFTER_MS + 1000, 'emma_stored'), after(EMMA_RETRY_AFTER_MS - 1000, 'emma_stored'), after(EMMA_RETRY_AFTER_MS + 1000, 'emma_live')], [true, false, false]);
});

type TicketFixture = { id: string; team: string; details: unknown; decisions?: { reservationId: string; decision: string; requestIndex: number; updatedAt: Date }[] };
const ANALYSED_AT = new Date('2027-01-05T08:00:00.000Z');
const MAIL_HERE_SINCE = new Date('2027-01-05T09:04:00Z');

const notAsked = async () => assert.fail('EMMA must not be asked for this');
const NO_EMMA: EmmaReservationReader = {
  isAvailable: async () => false,
  reservation: notAsked,
  guests: notAsked,
  staysOn: notAsked,
  staysOfName: notAsked,
  staysOfNumber: notAsked,
  reservationOfInvoice: notAsked,
};

/** hamburg: the EMMA of the other hotel's tickets, when it has a sign-in. */
function searchService(tickets: TicketFixture[], stays: SnapshotRow[], emma = NO_EMMA, hamburg: HotelEmma | null = null) {
  const saved: { id: string; where: Record<string, unknown>; data: { updatedAt: Date; details: { topics: string[]; replyBasis: string; reservationSearch: { source: string; results: { status: string; sender: unknown }[] } } } }[] = [];
  const seen: { where?: Record<string, unknown> } = {};
  const db = fakeDb(stays);
  const teamOf = (t: TicketFixture) => ({ id: t.team, name: t.team });
  const prisma = {
    ...db,
    puzzelTicket: {
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        seen.where = where;
        return tickets.map((t) => ({ id: t.id, team: teamOf(t), analysis: { details: t.details } }));
      },
      findUnique: async ({ where }: { where: { id: string } }) => ({ team: teamOf(tickets.find((t) => t.id === where.id)!) }),
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
        const t = tickets.find((x) => x.id === where.id)!;
        return {
          reference: t.id,
          openedAt: null,
          team: teamOf(t),
          analysis: { messagesHash: `hash-${t.id}`, category: 'RECHNUNG_ANGEFRAGT', details: t.details, updatedAt: ANALYSED_AT },
          messages: [
            { puzzelEmailId: 1, direction: PuzzelMessageDirection.INBOUND, sentAt: new Date('2027-01-05T09:00:00Z'), createdAt: MAIL_HERE_SINCE, fromName: 'Mia Beispiel', fromAddress: 'mia@example.com', bodyText: '', bodyHtml: null },
          ],
          reservationDecisions: t.decisions ?? [],
        };
      },
    },
    puzzelTicketReservation: { findMany: async ({ where }: { where: { ticketId: string } }) => tickets.find((t) => t.id === where.ticketId)!.decisions ?? [] },
    puzzelTicketAnalysis: {
      // Read again right before saving: a reply may have been stored meanwhile.
      findUnique: async ({ where }: { where: { ticketId: string } }) => ({ details: { ...(tickets.find((t) => t.id === where.ticketId)!.details as object), replyBasis: 'ask' } }),
      updateMany: async ({ where, data }: { where: { ticketId: string }; data: never }) => {
        saved.push({ id: where.ticketId, where, data });
        return { count: 1 };
      },
    },
  };
  const hotels = new PuzzelTicketHotelService(prisma as never, emma, {} as never, { of: async () => hamburg } as never);
  return { service: new PuzzelReservationSearchService(prisma as never, cipher, hotels), saved, seen, storedReads: () => db.calls };
}

test('retryOpenTickets: finds a reservation that EMMA brought later, without touching the time of the analysis', async () => {
  const bern = 'PZ | Billing Bern';
  const { service, saved, seen } = searchService(
    [
      { id: 'waiting', team: bern, details: analysisDetails({ hoursAgo: 20, statuses: ['not_found'] }) },
      { id: 'found', team: bern, details: analysisDetails({ hoursAgo: 20, statuses: ['found'] }) },
      { id: 'just-searched', team: bern, details: analysisDetails({ hoursAgo: 1, statuses: ['not_found'] }) },
      { id: 'hamburg', team: 'PZ | Billing Hamburg-City', details: analysisDetails({ hoursAgo: 20, statuses: ['not_found'] }) },
    ],
    [row('0100000001', '2027-01-03', '2027-01-04', { mainGuestName: 'BEISPIEL, MIA' })],
  );
  assert.equal(await service.retryOpenTickets(NOW), 1);
  assert.deepEqual(saved.map((x) => x.id), ['waiting']);
  assert.equal(saved[0].data.details.reservationSearch.results[0].status, 'found');
  assert.deepEqual(saved[0].data.details.reservationSearch.results[0].sender, { fits: false, reason: 'name_only' });
  assert.deepEqual(saved[0].data.details.topics, ['invoice'], 'the rest of the analysis stays');
  assert.equal(saved[0].data.details.replyBasis, 'ask', 'also what was stored while the search ran');
  // The sync compares this time with the last loaded mails: a search must not hide mails that still need an analysis.
  assert.equal(saved[0].data.updatedAt, ANALYSED_AT);
  assert.deepEqual(saved[0].where, { ticketId: 'waiting', messagesHash: 'hash-waiting', updatedAt: ANALYSED_AT });
  assert.deepEqual((seen.where?.analysis as { is: unknown }).is, { category: { not: 'SPAM' } });
});

test('retryOpenTickets: a few per run, longest waiting first, and it never throws', async () => {
  const many = Array.from({ length: RETRIES_PER_RUN + 3 }, (_, i) => ({
    id: `t${i}`,
    team: 'PZ | Billing Bern',
    details: analysisDetails({ hoursAgo: 10 + i, statuses: ['not_found'] }),
  }));
  const { service, saved } = searchService(many, []);
  assert.equal(await service.retryOpenTickets(NOW), RETRIES_PER_RUN);
  assert.equal(saved[0].id, `t${many.length - 1}`);
  assert.deepEqual(saved.map((x) => x.id).sort(), many.slice(3).map((t) => t.id).sort());

  const broken = new PuzzelReservationSearchService({ puzzelTicket: { findMany: async () => Promise.reject(new Error('offline')) } } as never, cipher, {} as never);
  assert.equal(await broken.retryOpenTickets(NOW), 0);
});

test('searchTicket: a reservation confirmed before the guest wrote again is not taken for another one', async () => {
  const details = { ...analysisDetails(null), requests: [request({ guestName: 'Mia Beispiel', reservationNumber: '0100000002' })] };
  const stays = [
    row('0100000001', '2026-11-10', '2026-11-12', { mainGuestName: 'BEISPIEL, MIA' }),
    row('0100000002', '2026-12-01', '2026-12-03', { mainGuestName: 'BEISPIEL, MIA' }),
  ];
  const foundWhen = async (updatedAt: Date) => {
    const decisions = [{ reservationId: '0100000001', decision: 'CONFIRMED', requestIndex: 0, updatedAt }];
    const { service, saved } = searchService([{ id: 't0', team: 'PZ | Billing Bern', details, decisions }], stays);
    await service.searchTicket('t0');
    const [r] = saved[0].data.details.reservationSearch.results as unknown as { match: { reservationId: string }; confirmed: boolean }[];
    return [r.match.reservationId, r.confirmed];
  };
  // Sent at 09:00, loaded at 09:04: who confirmed in between had not seen the mail.
  assert.deepEqual(await foundWhen(new Date('2027-01-05T09:02:00Z')), ['0100000002', false]);
  assert.deepEqual(await foundWhen(new Date('2027-01-05T09:10:00Z')), ['0100000001', true]);
});

test('searchTicket: at night nobody can tell whose booking number it is: a stay confirmed before is offered, not replaced', async () => {
  // Found by the number of the platform while EMMA answered. The stored reservations do not have that number.
  const details = { ...analysisDetails(null), requests: [request({ guestName: 'Mia Beispiel', bookingReference: '4417882310' })] };
  const stays = [
    row('0100000001', '2026-07-10', '2026-07-12', { mainGuestName: 'BEISPIEL, MIA', bookingFileId: 'BK-1' }),
    row('0100000002', '2026-12-20', '2026-12-21', { mainGuestName: 'BEISPIEL, MIA' }),
  ];
  const decisions = [{ reservationId: '0100000001', decision: 'CONFIRMED', requestIndex: 0, updatedAt: new Date('2027-01-05T09:02:00Z') }];
  const { service, saved } = searchService([{ id: 't0', team: 'PZ | Billing Bern', details, decisions }], stays);
  await service.searchTicket('t0');
  const { source, results } = saved[0].data.details.reservationSearch as unknown as { source: string; results: StoredSearchResult[] };
  assert.deepEqual([results[0].status, results[0].match, results[0].candidates.map((c) => c.reservationId)], ['choose', null, ['0100000001', '0100000002']]);
  assert.equal(awaitsEmma({ requests: details.requests, reservationSearch: { searchedAt: '', mailDay: null, source, results } }), true, 'EMMA is asked again soon');
});

test('searchTicket: a search that was overtaken by a decision does not undo it', async () => {
  const ticket: TicketFixture = { id: 't0', team: HAMBURG, details: { ...analysisDetails(null), requests: [request({ guestName: 'Mia Beispiel', reservationNumber: '0100000001' })] } };
  let answer = () => undefined as void;
  const slow = new Promise<void>((done) => (answer = done));
  let asked = 0;
  const reservation = async (hotel: string, id: string) => {
    if (!asked++) await slow;
    return { ReservationId: id, HotelId: hotel, ArrivalDate: '/Date(1798934400000)/', DepartureDate: '/Date(1799020800000)/', MainGuestName: 'BEISPIEL, MIA', Status: '03' };
  };
  const { service, saved } = searchService([ticket], [], NO_EMMA, hamburgEmma({ reservation }));
  const sync = service.searchTicket('t0');
  while (!asked) await new Promise((done) => setImmediate(done));
  // Meanwhile a person confirms it; that click searches too, and is done first.
  ticket.decisions = [{ reservationId: '0100000001', decision: 'CONFIRMED', requestIndex: 0, updatedAt: new Date('2027-01-05T10:00:00Z') }];
  await service.searchTicket('t0', { decided: {} });
  answer();
  await sync;
  const last = saved.at(-1)!.data.details.reservationSearch.results[0] as unknown as StoredSearchResult;
  assert.deepEqual([last.match?.reservationId, last.confirmed], ['0100000001', true]);
});

test('searchTicket: a search that started after the click, but ends later, does not undo which request it was for', async () => {
  // The mail names another guest there, so without the click nobody can tell that this request has the reservation too.
  const requests = [request({ guestName: 'Nina Niemand', arrivalDate: '2026-11-10' }), request({ guestName: 'Mia Beispiel', arrivalDate: '2026-11-10' })];
  const stays = [row('0100000001', '2026-11-10', '2026-11-12', { mainGuestName: 'BEISPIEL, MIA' })];
  const decisions = [{ reservationId: '0100000001', decision: 'CONFIRMED', requestIndex: 0, updatedAt: new Date('2027-01-05T10:00:00Z') }];
  const ticket: TicketFixture = { id: 't0', team: 'PZ | Billing Bern', details: { ...analysisDetails(null), requests }, decisions };
  const { service, saved } = searchService([ticket], stays);
  await service.searchTicket('t0', { decided: { chosen: [{ requestIndex: 0, reservationId: '0100000001' }] } });
  assert.deepEqual((saved[0].data.details.reservationSearch.results as unknown as StoredSearchResult[]).map((r) => r.confirmed), [true, true]);
  // This one has read the ticket before the click was stored, and wants to store its outcome after it.
  const late = service.searchTicket('t0');
  ticket.details = { ...(ticket.details as object), reservationSearch: saved[0].data.details.reservationSearch };
  await late;
  assert.equal(saved.length, 1);
  // Nothing was decided meanwhile, only searched: the later answer counts.
  const again = service.searchTicket('t0');
  ticket.details = { ...(ticket.details as object), reservationSearch: { ...saved[0].data.details.reservationSearch, searchedAt: '2027-01-05T10:01:00.000Z' } };
  await again;
  assert.equal(saved.length, 2);
});

test('searchTicket: a request EMMA was not fully asked about is left to a person, not stored as not found', async () => {
  // Every guest is asked for in several spellings: together more than one ticket may read.
  const name = (i: number, n: number) => `Jörg${'abcdefghijkl'[i]} Müller${'abcdefghijkl'[n]}`;
  const many = Array.from({ length: 12 }, (_, i) => request({ guestName: name(i, 0), otherGuestNames: [1, 2, 3, 4].map((n) => name(i, n)).join('; '), arrivalDate: `2026-${String(i + 1).padStart(2, '0')}-10` }));
  const hamburg = hamburgEmma({ staysOfName: async (hotel) => (hamburg.asked.push(hotel), []) });
  const { service, saved } = searchService([{ id: 'h1', team: HAMBURG, details: { ...analysisDetails(null), requests: many } }], [], NO_EMMA, hamburg);
  await service.searchTicket('h1');
  const { source, results } = saved[0].data.details.reservationSearch as unknown as { source: string; results: StoredSearchResult[] };
  assert.deepEqual([source, hamburg.asked.length], ['emma_hotel', maxEmmaReads(12)]);
  assert.equal(results[0].status, 'not_found', 'EMMA has said so');
  const cut = results.filter((r) => r.status === 'skipped');
  assert.ok(cut.length > 0 && results.at(-1)!.status === 'skipped');
  assert.match(cut[0].note ?? '', /^Nicht zu Ende gesucht/);
  // The reply does not say that nothing was found.
  assert.equal(reservationState(many[11], results[11]), 'known');
});

test('searchTicket: with EMMA, a number is found that PrizeBern does not have stored; the search says where it looked', async () => {
  const details = { ...analysisDetails(null), requests: [request({ guestName: 'Mia Beispiel', reservationNumber: '100000009' })] };
  const ticket = { id: 'future', team: 'PZ | Billing Bern', details };
  const emmaDay = (iso: string) => `/Date(${Date.parse(`${iso}T00:00:00Z`)})/`;
  const emma: EmmaReservationReader = {
    ...NO_EMMA,
    isAvailable: async () => true,
    reservation: async (_, id) => ({ ReservationId: id, ArrivalDate: emmaDay('2027-04-01'), DepartureDate: emmaDay('2027-04-03'), MainGuestName: 'BEISPIEL, MIA', Status: '03' }),
    guests: async () => [{ Surname: 'BEISPIEL', FirstName: 'MIA', Mail: 'mia@example.com' }],
  };
  const live = searchService([ticket], [], emma);
  await live.service.searchTicket('future');
  const search = live.saved[0].data.details.reservationSearch;
  assert.deepEqual([search.source, search.results[0].status, search.results[0].sender], ['emma_live', 'found', { fits: true, reason: 'email' }]);

  const off = searchService([ticket], []);
  await off.service.searchTicket('future');
  assert.deepEqual([off.saved[0].data.details.reservationSearch.source, off.saved[0].data.details.reservationSearch.results[0].status], ['emma_stored', 'not_found']);
});

// ---------------------------------------------------------------------------
// Another hotel: its own EMMA, and never Bern's
// ---------------------------------------------------------------------------

const HAMBURG = 'PZ | Billing Hamburg-City';
const emmaDay = (iso: string) => `/Date(${Date.parse(`${iso}T00:00:00Z`)})/`;

/** The EMMA of Hamburg with one stay; asked: the hotel of every question. */
function hamburgEmma(over: Partial<EmmaReservationReader> = {}): HotelEmma & { asked: string[] } {
  const asked: string[] = [];
  const stay = (id: string) => ({ ReservationId: id, ArrivalDate: emmaDay('2027-01-03'), DepartureDate: emmaDay('2027-01-04'), MainGuestName: 'BEISPIEL, MIA', Status: '03' });
  const reader: EmmaReservationReader = {
    isAvailable: async () => true,
    reservation: async (hotel, id) => (asked.push(hotel), stay(id)),
    guests: async (hotel) => (asked.push(hotel), [{ Surname: 'BEISPIEL', FirstName: 'MIA', Mail: 'mia@example.com' }]),
    staysOn: async (hotel) => (asked.push(hotel), []),
    staysOfName: async (hotel) => (asked.push(hotel), [stay('0100000001')]),
    staysOfNumber: async (hotel) => (asked.push(hotel), []),
    reservationOfInvoice: async (hotel) => (asked.push(hotel), null),
    ...over,
  };
  return { hotelId: 'DEXXXPR', label: 'Hamburg-City', home: false, reader, invoices: {} as never, asked };
}
const mia = (id: string, team: string, hoursAgo: number | null = null) => ({ id, team, details: analysisDetails(hoursAgo === null ? null : { hoursAgo, statuses: ['not_found'] }) });

test("Hamburg's tickets are searched in Hamburg's EMMA only: neither Bern's nor the stored reservations are asked", async () => {
  // Bern has a guest with the same name and the same reservation number.
  const hamburg = hamburgEmma();
  const { service, saved, storedReads } = searchService([mia('h1', HAMBURG)], [row('0100000001', '2027-01-03', '2027-01-04', { mainGuestName: 'BEISPIEL, MIA' })], NO_EMMA, hamburg);
  await service.searchTicket('h1');
  assert.deepEqual([...new Set(hamburg.asked)], ['DEXXXPR']);
  assert.equal(storedReads(), 0);
  const { source, results } = saved[0].data.details.reservationSearch;
  assert.deepEqual([source, results[0].status], ['emma_hotel', 'found']);
});

test("Bern's tickets never reach Hamburg's EMMA, also when Bern's does not answer", async () => {
  const hamburg = hamburgEmma();
  const { service, saved } = searchService([mia('b1', 'PZ | Billing Bern')], [], NO_EMMA, hamburg);
  await service.searchTicket('b1');
  assert.deepEqual([hamburg.asked, saved[0].data.details.reservationSearch.results[0].status], [[], 'not_found']);
});

test('without its own sign-in Hamburg is not searched at all', async () => {
  const { service, saved, storedReads } = searchService([mia('h1', HAMBURG)], [row('0100000001', '2027-01-03', '2027-01-04', { mainGuestName: 'BEISPIEL, MIA' })]);
  await assert.rejects(service.searchTicket('h1'), /kein EMMA-Zugang/);
  assert.deepEqual([saved.length, storedReads()], [0, 0]);
});

test("Hamburg's EMMA gives no answer: nothing is stored as not found, unless a person has decided", async () => {
  const silent = async () => Promise.reject(new Error('offline'));
  const down = hamburgEmma({ reservation: silent, staysOfName: silent, staysOn: silent, guests: silent });
  const { service, saved } = searchService([mia('h1', HAMBURG)], [], NO_EMMA, down);
  await assert.rejects(service.searchTicket('h1'), /EMMA von Hamburg-City antwortet gerade nicht/);
  assert.equal(saved.length, 0);
  await service.searchTicket('h1', { decided: {} });
  assert.equal(saved.length, 1);
});

test('searchTicket: confirmed while EMMA is silent: the doubt about the sender from the search before stays', async () => {
  const silent = async () => Promise.reject(new Error('offline'));
  const down = hamburgEmma({ reservation: silent, staysOfName: silent, staysOn: silent, guests: silent });
  const doubt = { fits: false, reason: 'last_name' };
  const before = { requestIndex: 0, status: 'found', via: 'guestPeriod', match: { reservationId: '0100000001', label: 'BEISPIEL, MIA', stay: null }, more: [], confirmed: false, candidates: [], sender: doubt, note: null, steps: [] };
  const details = { ...analysisDetails(null), reservationSearch: { searchedAt: NOW.toISOString(), source: 'emma_hotel', mailDay: null, results: [before] } };
  const decisions = [{ reservationId: '0100000001', decision: 'CONFIRMED', requestIndex: 0, updatedAt: new Date('2027-01-05T10:00:00Z') }];
  const { service, saved } = searchService([{ id: 'h1', team: HAMBURG, details, decisions }], [], NO_EMMA, down);
  await service.searchTicket('h1', { decided: {} });
  const [r] = saved[0].data.details.reservationSearch.results as unknown as StoredSearchResult[];
  assert.deepEqual([r.confirmed, r.match?.label, r.sender], [true, 'BEISPIEL, MIA', doubt]);
});

test('retryOpenTickets: each hotel has its own places, and a silent one does not keep Bern waiting', async () => {
  const older = Array.from({ length: RETRIES_PER_RUN + 2 }, (_, i) => mia(`h${i}`, HAMBURG, 100 + i));
  const tickets = [...older, mia('b0', 'PZ | Billing Bern', 10)];
  const both = searchService(tickets, [], NO_EMMA, hamburgEmma());
  assert.equal(await both.service.retryOpenTickets(NOW), RETRIES_PER_RUN + 1);
  assert.deepEqual(both.saved.slice(0, 2).map((s) => s.id), ['b0', `h${older.length - 1}`]);
  assert.deepEqual(both.saved.slice(1).map((s) => s.id).sort(), older.slice(2).map((t) => t.id).sort(), 'longest waiting first');

  let asked = 0;
  const silent = async () => (asked++, Promise.reject(new Error('offline')));
  const off = searchService(tickets, [], NO_EMMA, hamburgEmma({ staysOfName: silent, staysOn: silent, reservation: silent }));
  assert.equal(await off.service.retryOpenTickets(NOW), 2, 'the next ones would get no answer either');
  assert.deepEqual([off.saved.map((s) => s.id), asked], [['b0'], 1]);

  const paused = hamburgEmma({ isAvailable: async () => false });
  assert.equal(await searchService(older, [], NO_EMMA, paused).service.retryOpenTickets(NOW), 0);
  assert.deepEqual(paused.asked, []);
});

test("retryOpenTickets: the first ticket goes alone, then three at a time", async () => {
  const running = new Set<string>();
  const atOnce: number[] = [];
  const { service } = searchService(Array.from({ length: 8 }, (_, i) => mia(`h${i}`, HAMBURG, 100 + i)), [], NO_EMMA, hamburgEmma());
  service.searchAfterAnalysis = async (id) => {
    running.add(id);
    atOnce.push(running.size);
    await new Promise((done) => setTimeout(done, 5));
    running.delete(id);
  };
  assert.equal(await service.retryOpenTickets(NOW), 8);
  assert.deepEqual([atOnce[0], atOnce[1], Math.max(...atOnce)], [1, 1, 3]);
});
