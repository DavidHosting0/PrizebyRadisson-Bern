import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { Logger } from '@nestjs/common';
import { EmmaCookieJar } from './emma-cookie-jar';
import { fetchEmmaReservationDetailFromJar } from './emma-reservation-detail-fetch';

Logger.overrideLogger(false);

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const RESERVATION = {
  HotelId: 'CHBRNPR',
  ReservationId: '0175000001',
  ArrivalDate: '/Date(1797638400000)/',
  DepartureDate: '/Date(1797724800000)/',
};

/** Answers every read of the batch like EMMA does; `foliosStatus` is the status of the folio read. */
function fakeEmma(foliosStatus = 200) {
  const reads: string[] = [];
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    if (init?.method === 'GET') return new Response('{}', { headers: { 'x-csrf-token': 'token' } });
    const paths = [...String(init?.body).matchAll(/^GET (\S+) HTTP/gm)].map((m) => m[1]);
    reads.push(...paths);
    const parts = paths.map((path) => {
      const folios = path.includes('/Folios');
      const entity = /^Reservations\([^)]*\)\?/.test(path);
      const json = entity
        ? { d: RESERVATION }
        : { d: { results: folios ? [{ Id: '01', AmountTotal: '8.600000', Currency: 'CHF' }] : [] } };
      const status = folios ? foliosStatus : 200;
      return `--b\r\nContent-Type: application/http\r\n\r\nHTTP/1.1 ${status} X\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(status === 200 ? json : { error: {} })}\r\n`;
    });
    return new Response(`${parts.join('')}--b--`, { status: 202 });
  }) as typeof fetch;
  return reads;
}

const load = (folios?: boolean) =>
  fetchEmmaReservationDetailFromJar(new EmmaCookieJar(), 'https://emma.test', { encrypt: (v: string) => v } as never, {
    reservationId: '0175000001',
    folios,
  });

describe('reservation detail from EMMA', () => {
  it('does not read the folios unless asked', async () => {
    const reads = fakeEmma();
    const { folios, bundle } = await load();
    assert.equal(reads.length, 7);
    assert.equal(reads.some((path) => path.includes('/Folios')), false);
    assert.equal(folios, null);
    assert.equal(bundle.reservation.ReservationId, '0175000001');
  });

  it('reads the folios last, in the same request', async () => {
    const reads = fakeEmma();
    const { folios } = await load(true);
    assert.equal(reads.length, 8);
    assert.match(reads[7], /\/Folios\?sap-client=100$/);
    assert.equal(folios?.[0].AmountTotal, '8.600000');
  });

  it('still returns the reservation when only the folios fail', async () => {
    fakeEmma(500);
    const { folios, bundle } = await load(true);
    assert.equal(folios, null);
    assert.equal(bundle.reservation.ReservationId, '0175000001');
  });
});
