import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { Logger } from '@nestjs/common';
import { EmmaCookieJar } from './emma-cookie-jar';
import { fetchEmmaOpenBalancesFromJar } from './emma-open-balance-fetch';
import { mapEmmaReservationRowToUpsert, syncEmmaReservationsFromJar } from './emma-reservation-sync';

Logger.overrideLogger(false);

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const cipher = { encrypt: (v: string) => v } as never;

/** Invented guests, EMMA's field names. */
const guest = (id: string, over: Record<string, unknown> = {}) => ({
  HotelId: 'CHBRNPR',
  ReservationId: id,
  ArrivalDate: '/Date(1798416000000)/',
  DepartureDate: '/Date(1798588800000)/',
  CheckIn: false,
  ...over,
});

type Answer = { status?: number; body?: unknown };

/** The batch itself always succeeds, as with EMMA; `answer` decides about each read in it. */
function fakeEmma(answer: (path: string) => Answer) {
  const reads: string[] = [];
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    if (init?.method === 'GET') return new Response('{}', { headers: { 'x-csrf-token': 'token' } });
    // Everything else has to be a batch of reads: whoever works on a reservation in EMMA must not notice.
    assert.match(String(url), /\/\$batch\?/);
    const requests = String(init?.body).match(/^[A-Z]+ \S+ HTTP/gm) ?? [];
    assert.ok(requests.length > 0);
    for (const request of requests) assert.match(request, /^GET (Reservations|HotelOverview|InHouse)[(?]/);
    const paths = [...String(init?.body).matchAll(/^GET (\S+) HTTP/gm)].map((m) => decodeURIComponent(m[1]));
    reads.push(...paths);
    const parts = paths.map((path) => {
      const { status = 200, body = { d: { results: [] } } } = answer(path);
      const text = typeof body === 'string' ? body : JSON.stringify(body);
      return `--b\r\nContent-Type: application/http\r\n\r\nHTTP/1.1 ${status} X\r\nContent-Type: application/json\r\n\r\n${text}\r\n`;
    });
    return new Response(`${parts.join('')}--b--`, { status: 202 });
  }) as typeof fetch;
  return reads;
}

const list = (path: string) => {
  if (/CheckInQueue eq false/.test(path)) return 'arrivals';
  if (/CheckInQueue eq true/.test(path)) return 'queue';
  if (/CheckInDate eq/.test(path)) return 'done';
  if (/RoomId eq ''/.test(path)) return 'inhouse-list';
  if (/CheckIn eq true/.test(path)) return 'inhouse';
  return 'other';
};

/** As the server does it every three minutes: the day is asked from EMMA too. */
const sync = () => syncEmmaReservationsFromJar(new EmmaCookieJar(), 'https://emma.test', cipher);

/** One arrival and one guest in the house; `broken` lists fail. */
const hotel = (broken: Record<string, Answer>) =>
  fakeEmma((path) => {
    const name = list(path);
    if (broken[name]) return broken[name];
    if (name === 'arrivals') return { body: { d: { results: [guest('0900000001')] } } };
    if (name.startsWith('inhouse')) return { body: { d: { results: [guest('0900000002', { CheckIn: true })] } } };
    return {};
  });

describe('reservation lists from EMMA', () => {
  it('reads arrivals and guests in the house', async () => {
    hotel({});
    const { rows, membership } = await sync();
    assert.deepEqual(membership.arrivalsReservationIds, ['0900000001']);
    assert.deepEqual(rows.filter((r) => r.checkIn).map((r) => r.reservationId), ['0900000002']);
  });

  it('fails when the arrivals cannot be read, instead of taking everybody off the list', async () => {
    for (const status of [400, 401, 500, 503]) {
      hotel({ arrivals: { status } });
      await assert.rejects(sync(), new RegExp(`arrivals not readable \\(HTTP ${status}`));
    }
  });

  it('fails on a cut off list, without guest data in the message', async () => {
    hotel({ arrivals: { body: '{"d":{"results":[{"MainGuestName":"Muster' } });
    await assert.rejects(sync(), (e: Error) => /arrivals not readable/.test(e.message) && !/Muster/.test(e.message));
  });

  it('goes on without the queue or the finished check-ins, but does not call them empty', async () => {
    hotel({ queue: { status: 500 }, done: { status: 400 } });
    const { rows, membership } = await sync();
    assert.equal(rows.length, 2);
    assert.equal(membership.queueReservationIds, null);
    assert.equal(membership.checkInsDoneReservationIds, null);
    hotel({});
    assert.deepEqual((await sync()).membership.queueReservationIds, []);
  });

  it('is content with one list of guests in the house, unless that one is empty', async () => {
    const inHouse = async () => (await sync()).rows.filter((r) => r.checkIn).map((r) => r.reservationId);
    const down = { status: 500 };
    const empty = { body: { d: { results: [] } } };
    hotel({ inhouse: down });
    assert.deepEqual(await inHouse(), ['0900000002']);
    hotel({ 'inhouse-list': down });
    assert.deepEqual(await inHouse(), ['0900000002']);
    hotel({ inhouse: down, 'inhouse-list': down });
    await assert.rejects(sync(), /inhouse not readable/);
    hotel({ inhouse: down, 'inhouse-list': empty });
    await assert.rejects(sync(), /inhouse not readable/);
    hotel({ inhouse: empty, 'inhouse-list': down });
    await assert.rejects(sync(), /inhouse not readable/);
    hotel({ inhouse: empty, 'inhouse-list': empty });
    assert.deepEqual(await inHouse(), []);
  });
});

describe('checked in or not', () => {
  const checkIn = (row: Record<string, unknown>, inHouse: string[] = []) =>
    mapEmmaReservationRowToUpsert(guest('0900000001', row), cipher, new Date(), new Set(inHouse))?.checkIn;

  it('does not take a confirmed arrival for a guest in the house', () => {
    assert.equal(checkIn({ CheckIn: false, Status: '03' }), false);
  });

  it('knows a guest in the house by the flag, the list, or the status when there is no flag', () => {
    assert.equal(checkIn({ CheckIn: true, Status: '03' }), true);
    assert.equal(checkIn({ CheckIn: false }, ['0900000001']), true);
    assert.equal(checkIn({ CheckIn: undefined, Status: '09' }), true);
  });
});

describe('open balances from EMMA', () => {
  const folios = (id: string, ...due: string[]) => ({
    body: { d: guest(id, { Currency: 'CHF', Folios: { results: due.map((AmountDue, i) => ({ Id: `0${i + 1}`, AmountDue })) } }) },
  });
  const read = (reservationIds: string[]) =>
    fetchEmmaOpenBalancesFromJar(new EmmaCookieJar(), 'https://emma.test', { hotelId: 'CHBRNPR', reservationIds });

  it('adds up the folios and keeps them apart', async () => {
    fakeEmma(() => folios('0900000001', '8.600000', '118.180000'));
    assert.deepEqual((await read(['0900000001'])).get('0900000001'), {
      amount: 126.78,
      currency: 'CHF',
      byFolio: [
        { folio: '01', amount: 8.6 },
        { folio: '02', amount: 118.18 },
      ],
    });
  });

  it('leaves out what EMMA does not answer, and never gives one guest the amount of another', async () => {
    fakeEmma((path) => {
      if (path.includes("'0900000001'")) return { status: 404 };
      if (path.includes("'0900000002'")) return folios('0900000009', '50.00');
      if (path.includes("'0900000003'")) return folios('0900000003');
      return folios('0900000004', '0.000000');
    });
    const found = await read(['0900000001', '0900000002', '0900000003', '0900000004']);
    assert.deepEqual([...found.keys()], ['0900000004']);
    assert.equal(found.get('0900000004')?.amount, 0);
  });

  it('asks for twenty reservations at a time, and never opens, locks or changes one', async () => {
    const reads = fakeEmma((path) => folios(/ReservationId='(\d+)'/.exec(path)![1], '1.00'));
    const ids = Array.from({ length: 45 }, (_, i) => String(900000100 + i));
    assert.equal((await read(ids)).size, 45);
    assert.equal(reads.length, 45);
    assert.ok(reads.every((path) => /^Reservations\([^)]*\)\?sap-client=100&\$expand=Folios$/.test(path)));
  });
});
