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
type Booking = { id: string; bookingNumber: string; state: string; nrOfTickets: number; activationCode: string };

const ACTOR = { id: 'user-7', name: 'Anna Rezeption', email: 'anna@example.test' };
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function setup() {
  const bookings: Booking[] = [];
  const calls: string[] = [];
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
      return answer(booking);
    }
    if (init?.method === 'POST' && path.endsWith('/cancel')) {
      const id = path.split('/')[1];
      calls.push(`cancel ${id}`);
      bookings.find((b) => b.id === id)!.state = 'CANCELLED';
      return answer({});
    }
    const search = url.searchParams.get('search') ?? '';
    return answer({ data: bookings.filter((b) => b.bookingNumber.includes(search)) });
  }) as typeof fetch;

  const tickets: Row[] = [];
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
  return { service, tickets, bookings, calls, working };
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
    assert.deepEqual(calls, ['create 175792544 x3', 'create 175792545 x1', 'create 175792545 x1']);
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
    assert.deepEqual(calls, ['create 175792544 x3']);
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
