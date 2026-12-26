import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { BernImportRow } from '@housekeeping/shared';
import * as XLSX from 'xlsx';
import { BernTicketService } from './bernticket.service';
import { PumaClientService } from './puma-client.service';
import { bernTicketGap } from './puma-logic';

/**
 * One reservation, one ticket: the arrival check and the Excel import share the
 * number format and leave an existing ticket alone. Puma is a fake on fetch,
 * the database a list in memory; all guests are invented.
 */

type Row = Record<string, any>;
type Booking = {
  id: string;
  bookingNumber: string;
  state: string;
  nrOfTickets: number;
  activationCode: string;
  guestName?: string;
  validFrom?: string;
  validTo?: string;
};

const ACTOR = { id: 'user-7', name: 'Anna Rezeption', email: 'anna@example.test' };
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const OTHER_GUESTS: Booking[] = [
  { id: 'x1', bookingNumber: '170000001', state: 'CREATED', nrOfTickets: 1, activationCode: 'NOPE' },
];

function setup() {
  const bookings: Booking[] = [];
  const calls: string[] = [];
  /** `answer`: Puma creates the booking, but its answer never arrives. */
  const lost = { answer: 0, search: false };
  const answer = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  // Like Puma: the number is compared as text, cancelled bookings do not block it.
  globalThis.fetch = (async (input: unknown, init?: { method?: string; body?: string }) => {
    const url = new URL(String(input));
    const path = url.pathname.replace('/api/v1/bernticket/booking', '');
    if (init?.method === 'POST' && path === '') {
      const body = JSON.parse(init.body!) as { bookingNumber: string; nrOfTickets: number };
      calls.push(`create ${body.bookingNumber} x${body.nrOfTickets}`);
      if (bookings.some((b) => b.bookingNumber === body.bookingNumber && b.state !== 'CANCELLED')) {
        return answer({ message: 'BOOKING_ALREADY_EXISTS' }, 400);
      }
      const n = bookings.length + 1;
      const booking = { id: `p${n}`, state: 'CREATED', activationCode: `CODE${n}`, ...body };
      bookings.push(booking);
      if (lost.answer > 0) {
        lost.answer--;
        throw new Error('socket hang up');
      }
      return answer(booking);
    }
    if (init?.method === 'POST' && path.endsWith('/cancel')) {
      const id = path.split('/')[1];
      calls.push(`cancel ${id}`);
      bookings.find((b) => b.id === id)!.state = 'CANCELLED';
      return answer({});
    }
    if (path !== '') return answer(bookings.find((b) => `/${b.id}` === path) ?? {}, 200);
    // The list knows `from`, `state` and `bookingNumber`; anything else is ignored: first page of all bookings.
    if (lost.search) return answer({ message: 'Forbidden' }, 403);
    const number = url.searchParams.get('bookingNumber');
    calls.push(`find ${number ?? '-'}`);
    const found = number === null ? OTHER_GUESTS : bookings.filter((b) => b.bookingNumber.includes(number));
    return answer({ data: found.map(({ activationCode: _, ...b }) => b) });
  }) as typeof fetch;

  const tickets: Row[] = [];
  const runItems: Row[] = [];
  const staying: Row[] = [];
  const matches = (t: Row, where: Row = {}) =>
    Object.entries(where).every(([k, cond]) => {
      if (cond === null || typeof cond !== 'object') return t[k] === cond;
      if ('in' in cond) return cond.in.includes(t[k]);
      return t[k] !== cond.not;
    });
  const newestFirst = (where?: Row) => tickets.filter((t) => matches(t, where)).reverse();
  const prisma = {
    bernTicket: {
      create: async ({ data }: { data: Row }) => {
        const row = {
          otaNumber: null,
          redeemedAt: null,
          ...data,
          id: `t${tickets.length + 1}`,
          createdBy: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        tickets.push(row);
        return row;
      },
      findMany: async ({ where }: { where: Row }) => newestFirst(where),
      findFirst: async ({ where }: { where: Row }) => newestFirst(where)[0] ?? null,
      findUnique: async ({ where }: { where: Row }) => tickets.find((t) => t.id === where.id) ?? null,
      update: async ({ where, data }: { where: Row; data: Row }) =>
        Object.assign(tickets.find((t) => t.id === where.id)!, data),
      updateMany: async ({ where, data }: { where: Row; data: Row }) =>
        tickets.filter((t) => matches(t, where)).forEach((t) => Object.assign(t, data)),
    },
    arrivalCheckRunItem: {
      findMany: async () =>
        runItems.filter((i) => ['FAILED', 'PENDING'].includes(i.bernTicketStatus) && i.status !== 'IN_PROGRESS'),
      updateMany: async ({ where, data }: { where: Row; data: Row }) =>
        runItems.filter((i) => matches(i, where)).forEach((i) => Object.assign(i, data)),
    },
    reservationSnapshot: {
      findMany: async ({ where }: { where: Row }) => staying.filter((s) => where.reservationId.in.includes(s.reservationId)),
    },
    bernTicketImport: {
      create: async ({ data }: { data: Row }) => ({ id: 'imp-1', ...data }),
      update: async () => ({}),
    },
  };
  const settings = {
    getBernTicketPumaConfig: async () => ({
      baseUrl: 'https://puma.test',
      username: '',
      password: '',
      apiToken: 'test-token',
      hostId: '1',
      useCycleTls: false,
    }),
    getBernTicketPumaSession: async () => null,
    saveBernTicketPumaSession: async () => undefined,
  };
  const service = new BernTicketService(prisma as never, new PumaClientService(settings as never));
  const working = () => bookings.filter((b) => b.state !== 'CANCELLED');
  return { service, tickets, bookings, calls, working, runItems, staying, lost };
}

const STAY = { guestName: 'Muster Anna', validFrom: '2026-12-12', validTo: '2026-12-14', ticketsAmount: 3 };

function arrivalList(rows: Array<[string, string, number, number]>): { buffer: Buffer } {
  const wb = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Reservation Number', 'Main Guest', 'AD', 'CH', 'Arrival', 'Departure'],
    ...rows.map((r) => [...r, '12.12.2026', '14.12.2026']),
  ]);
  XLSX.utils.book_append_sheet(wb, sheet, 'Arrivals');
  return { buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer };
}

describe('one BernTicket per reservation', () => {
  it('arrival check first, then the import', async () => {
    const { service, tickets, calls, working } = setup();
    const first = await service.ensureTicket({ ...STAY, bookingNumber: '0175792544' }, ACTOR);
    assert.equal(first.existed, false);

    const result = await service.importExcel(arrivalList([['0175792544', 'Muster, Anna', 2, 1]]), '', ACTOR);
    assert.equal(result.imported, 0);
    assert.equal(result.existing, 1);
    assert.equal(result.errors, undefined);
    assert.deepEqual(calls, ['create 175792544 x3']);
    assert.equal(tickets.length, 1);
    assert.equal(working().length, 1);
  });

  it('import first, then the arrival check: the code stays', async () => {
    const { service, tickets, calls } = setup();
    const result = await service.importExcel(arrivalList([['0175792544', 'Muster, Anna', 2, 1]]), '', ACTOR);
    assert.equal(result.imported, 1);

    const again = await service.ensureTicket({ ...STAY, bookingNumber: '0175792544' }, ACTOR);
    assert.equal(again.existed, true);
    assert.equal(again.gap, null);
    assert.equal(again.ticket.activationCode, 'CODE1');
    assert.equal(again.ticket.ticketsAmount, 3);
    assert.deepEqual(calls, ['create 175792544 x3']);
    assert.equal(tickets.length, 1);
  });

  it('knows tickets the arrival check stored with the zero before', async () => {
    const { service, tickets, bookings, calls } = setup();
    bookings.push({ id: 'p0', bookingNumber: '0175792544', state: 'CREATED', nrOfTickets: 2, activationCode: 'OLD' });
    tickets.push({
      id: 't0', bookingNumber: '0175792544', externalId: 'p0', status: 'CREATED', platformState: 'CREATED',
      ticketsAmount: 2, validFrom: new Date('2026-12-12'), validTo: new Date('2026-12-14'),
    });
    const result = await service.importExcel(arrivalList([['0175792544', 'Muster, Anna', 2, 1]]), '', ACTOR);
    assert.equal(result.existing, 1);
    assert.deepEqual(calls, []);
    // Made without the child: nothing is changed, but the reception hears about it.
    assert.deepEqual(result.errors, [
      { bookingNumber: '175792544', error: 'BernTicket besteht schon, aber für 2 statt 3 Personen – bitte bearbeiten.' },
    ]);
  });

  it('only creates what is missing, also when the list has a reservation twice', async () => {
    const { service, tickets, calls } = setup();
    await service.ensureTicket({ ...STAY, bookingNumber: '0175792544' }, ACTOR);
    const result = await service.importExcel(
      arrivalList([
        ['0175792544', 'Muster, Anna', 2, 1],
        ['0175792545', 'Neu, Nico', 1, 0],
        ['175792545', 'Neu, Nico', 1, 0],
      ]),
      '',
      ACTOR,
    );
    assert.equal(result.imported, 1);
    assert.equal(result.existing, 2);
    assert.equal(tickets.length, 2);
    assert.deepEqual(calls, ['create 175792544 x3', 'create 175792545 x1', 'create 175792545 x1', 'find 175792545']);
  });

  it('keeps a booking that is only on Puma instead of cancelling it', async () => {
    const { service, tickets, bookings, calls } = setup();
    bookings.push(
      { id: 'p0', bookingNumber: '175792544', state: 'CANCELLED', nrOfTickets: 3, activationCode: 'GONE' },
      { id: 'p1', bookingNumber: '175792544', state: 'CREATED', nrOfTickets: 3, activationCode: 'KEEP' },
    );
    const { ticket, existed } = await service.ensureTicket({ ...STAY, bookingNumber: '0175792544' }, ACTOR);
    assert.equal(existed, true);
    assert.equal(ticket.activationCode, 'KEEP');
    assert.deepEqual(calls, ['create 175792544 x3', 'find 175792544']);
    assert.equal(tickets.length, 1);
  });

  it('makes a new ticket when the old one was cancelled', async () => {
    const { service, tickets, calls } = setup();
    await service.ensureTicket({ ...STAY, bookingNumber: '0175792544' }, ACTOR);
    await service.invalidate('t1');
    const { existed, ticket } = await service.ensureTicket({ ...STAY, bookingNumber: '0175792544' }, ACTOR);
    assert.equal(existed, false);
    assert.equal(ticket.activationCode, 'CODE2');
    assert.equal(tickets.length, 2);
    assert.deepEqual(calls, ['create 175792544 x3', 'cancel p1', 'create 175792544 x3']);
  });

  it('a ticket made by hand replaces the old one, also in our list', async () => {
    const { service, tickets, working } = setup();
    await service.ensureTicket({ ...STAY, bookingNumber: '0175792544' }, ACTOR);
    const created = await service.create({ ...STAY, bookingNumber: '0175792544', ticketsAmount: 2 }, ACTOR);
    assert.equal(created.bookingNumber, '175792544');
    assert.equal(working().length, 1);
    assert.deepEqual(tickets.map((t) => t.status), ['INVALIDATED', 'CREATED']);
  });
});

describe('a ticket that is on Puma but not in our list', () => {
  const NUMBER = '0175792544';
  const failed = (reservationId: string, more: Row = {}): Row => ({
    id: `item-${reservationId}`,
    reservationId,
    status: 'DONE',
    bernTicketStatus: 'FAILED',
    bernTicketError: 'BOOKING_ALREADY_EXISTS (bestehende Buchung nicht gefunden)',
    bernTicketId: null,
    run: { createdBy: ACTOR },
    ...more,
  });

  it('is listed at once when only the answer got lost', async () => {
    const { service, tickets, calls, lost, working } = setup();
    lost.answer = 1;
    const { ticket, existed } = await service.ensureTicket({ ...STAY, bookingNumber: NUMBER }, ACTOR);
    assert.equal(existed, true);
    assert.equal(ticket.activationCode, 'CODE1');
    assert.equal(ticket.bookingNumber, '175792544');
    assert.equal(tickets.length, 1);
    assert.equal(working().length, 1);
    assert.deepEqual(calls, ['create 175792544 x3', 'create 175792544 x3', 'find 175792544']);
  });

  it('is listed as Puma has it, and the reception hears what is missing', async () => {
    const { service, bookings } = setup();
    bookings.push({
      id: 'p1', bookingNumber: '175792544', state: 'CREATED', nrOfTickets: 2, activationCode: 'KEEP',
      // Midnight in Switzerland, sent in UTC.
      validFrom: '2026-12-11T23:00:00.000Z', validTo: '2026-12-13T23:00:00.000Z',
    });
    const { ticket, gap } = await service.ensureTicket({ ...STAY, bookingNumber: NUMBER }, ACTOR);
    assert.equal(ticket.ticketsAmount, 2);
    assert.equal(ticket.validFrom, '2026-12-12');
    assert.equal(ticket.validTo, '2026-12-14');
    assert.equal(gap, 'BernTicket besteht schon, aber für 2 statt 3 Personen – bitte bearbeiten.');
  });

  it('can be replaced by hand', async () => {
    const { service, bookings, working } = setup();
    bookings.push({ id: 'p1', bookingNumber: '175792544', state: 'CREATED', nrOfTickets: 2, activationCode: 'OLD' });
    const created = await service.create({ ...STAY, bookingNumber: NUMBER }, ACTOR);
    assert.equal(created.activationCode, 'CODE2');
    assert.deepEqual(working().map((b) => b.activationCode), ['CODE2']);
  });

  it('is not lost when the answer to the replacement does not arrive', async () => {
    const { service, bookings, lost, working, tickets } = setup();
    bookings.push({ id: 'p1', bookingNumber: '175792544', state: 'CREATED', nrOfTickets: 2, activationCode: 'OLD' });
    lost.answer = 1;
    const created = await service.create({ ...STAY, bookingNumber: NUMBER }, ACTOR);
    assert.equal(created.activationCode, 'CODE2');
    assert.deepEqual(working().map((b) => b.activationCode), ['CODE2']);
    assert.equal(tickets.length, 1);
  });

  it('says why when Puma does not show it', async () => {
    const { service, bookings, lost } = setup();
    bookings.push({ id: 'p1', bookingNumber: '175792544', state: 'CREATED', nrOfTickets: 2, activationCode: 'OLD' });
    lost.search = true;
    await assert.rejects(service.create({ ...STAY, bookingNumber: NUMBER }, ACTOR), /175792544 .*HTTP 403/);
  });

  it('is added later for the arrival check, for guests who are still here', async () => {
    const { service, tickets, bookings, calls, runItems, staying } = setup();
    bookings.push(
      {
        id: 'p1', bookingNumber: '175792544', state: 'CREATED', nrOfTickets: 3, activationCode: 'KEEP',
        guestName: 'Anna Muster', validFrom: '2026-12-12', validTo: '2026-12-14',
      },
      { id: 'p2', bookingNumber: '175792546', state: 'CANCELLED', nrOfTickets: 1, activationCode: 'GONE' },
    );
    runItems.push(
      failed(NUMBER),
      failed('0175792545', { bernTicketError: 'Gastname fehlt — BernTicket nicht erstellt.' }),
      failed('0175792546'),
      failed('0175792547'),
    );
    staying.push({ reservationId: NUMBER }, { reservationId: '0175792545' }, { reservationId: '0175792546' });

    assert.equal(await service.recoverArrivalTickets(), 1);
    assert.equal(tickets.length, 1);
    assert.equal(tickets[0]!.guestName, 'Anna Muster');
    assert.equal(tickets[0]!.bookingNumber, '175792544');
    assert.equal(tickets[0]!.activationCode, 'KEEP');
    assert.equal(tickets[0]!.ticketsAmount, 3);
    assert.equal(tickets[0]!.createdByName, 'Anna Rezeption');
    assert.deepEqual(runItems.map((i) => [i.bernTicketStatus, i.bernTicketId]), [
      ['CREATED', 't1'], ['FAILED', null], ['FAILED', null], ['FAILED', null],
    ]);

    // Only questions, nothing created on Puma; the next round asks nothing again.
    assert.deepEqual(calls, ['find 175792544', 'find 175792546', 'find -']);
    assert.equal(await service.recoverArrivalTickets(), 0);
    assert.equal(calls.length, 3);
  });

  it('links a ticket made by hand in the meantime', async () => {
    const { service, tickets, calls, runItems, staying } = setup();
    await service.create({ ...STAY, bookingNumber: NUMBER }, ACTOR);
    runItems.push(failed(NUMBER));
    staying.push({ reservationId: NUMBER });
    assert.equal(await service.recoverArrivalTickets(), 0);
    assert.equal(tickets.length, 1);
    assert.equal(runItems[0]!.bernTicketStatus, 'CREATED');
    assert.deepEqual(calls, ['create 175792544 x3']);
  });
});

describe('bernTicketGap', () => {
  const ticket = { validFrom: '2026-12-12', validTo: '2026-12-14', ticketsAmount: 2 };
  const stay: Pick<BernImportRow, 'validFrom' | 'validTo' | 'ticketsAmount'> = { ...ticket };

  it('is quiet when the ticket covers the stay', () => {
    assert.equal(bernTicketGap(ticket, stay), null);
    assert.equal(bernTicketGap({ ...ticket, ticketsAmount: 3, validTo: '2026-12-16' }, stay), null);
    assert.equal(bernTicketGap(ticket, { ...stay, validFrom: '', validTo: '' }), null);
  });

  it('names missing persons and dates', () => {
    assert.equal(
      bernTicketGap(ticket, { validFrom: '2026-12-12', validTo: '2026-12-15', ticketsAmount: 3 }),
      'BernTicket besteht schon, aber für 2 statt 3 Personen und gültig 12.12.–14.12. statt 12.12.–15.12. – bitte bearbeiten.',
    );
  });
});
