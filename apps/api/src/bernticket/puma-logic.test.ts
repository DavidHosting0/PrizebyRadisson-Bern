import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  bookingListFrom,
  buildCreateBookingBody,
  detectsNeed2FA,
  hostIdForImport,
  hostIdFromJwt,
  hostIdFromResponse,
  importThrottleMs,
  isUnclearCreateAnswer,
  pumaApiUrl,
  pumaBookingFacts,
  pumaErrorMessage,
  toIsoDateOrNull,
  workingBookingByNumber,
} from './puma-logic';

function jwt(payload: Record<string, unknown>): string {
  return `x.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`;
}

describe('toIsoDateOrNull', () => {
  it('reads the date formats of form, Excel and Puma', () => {
    assert.equal(toIsoDateOrNull('2026-12-24'), '2026-12-24');
    assert.equal(toIsoDateOrNull('2026-02-24T23:00:00.000Z'), '2026-02-24');
    assert.equal(toIsoDateOrNull('4.3.2026'), '2026-03-04');
    assert.equal(toIsoDateOrNull('04/03/2026 10:00'), '2026-03-04');
    assert.equal(toIsoDateOrNull(new Date('2026-05-01T00:00:00Z')), '2026-05-01');
  });

  it('returns null for empty or invalid values', () => {
    assert.equal(toIsoDateOrNull(''), null);
    assert.equal(toIsoDateOrNull('kein datum'), null);
    assert.equal(toIsoDateOrNull(42), null);
  });
});

describe('buildCreateBookingBody', () => {
  const now = new Date('2026-12-12T10:00:00Z');

  it('builds the Puma body like the gateway did', () => {
    const body = buildCreateBookingBody(
      { guestName: ' Anna Muster ', bookingNumber: '175792544', validFrom: '2026-12-12', validTo: '2026-12-14', ticketsAmount: 2 },
      '42',
      now,
    );
    assert.deepEqual(body, {
      hostId: '42',
      bookingNumber: '175792544',
      guestName: 'Anna Muster',
      validFrom: '2026-12-12',
      validTo: '2026-12-14',
      ticketType: 'SINGLE',
      nrOfTickets: 2,
    });
  });

  it('uses the OTA number when there is no booking number', () => {
    const body = buildCreateBookingBody(
      { guestName: 'B', bookingNumber: '', otaNumber: 'OTA-1', validFrom: '2026-12-12', validTo: '2026-12-13' },
      '',
      now,
    );
    assert.equal(body.bookingNumber, 'OTA-1');
    assert.equal('hostId' in body, false);
    assert.equal(body.nrOfTickets, 1);
  });

  it('defaults validTo to validFrom + 30 days', () => {
    const body = buildCreateBookingBody({ guestName: 'C', bookingNumber: '1', validFrom: '2026-01-10' }, '1', now);
    assert.equal(body.validTo, '2026-02-09');
  });
});

describe('2FA detection', () => {
  it('detects explicit flags, messages and status codes', () => {
    assert.equal(detectsNeed2FA({ requiresTwoFactor: true }, 200), true);
    assert.equal(detectsNeed2FA({ message: 'Two-factor code required' }, 401), true);
    assert.equal(detectsNeed2FA({}, 428), true);
    assert.equal(detectsNeed2FA({ message: 'Unauthorized' }, 401), false);
  });
});

describe('hostId', () => {
  it('comes from the response, the nested user or the JWT', () => {
    assert.equal(hostIdFromResponse({ hostId: 'h1' }), 'h1');
    assert.equal(hostIdFromResponse({ user: { host_id: 7 } }), '7');
    assert.equal(hostIdFromResponse({}), null);
    assert.equal(hostIdFromJwt(jwt({ hotelId: 'H-9' })), 'H-9');
    assert.equal(hostIdFromJwt('not-a-jwt'), null);
  });

  it('is numeric for the import when it is all digits', () => {
    assert.equal(hostIdForImport('123'), 123);
    assert.equal(hostIdForImport('abc'), 'abc');
  });
});

describe('Puma requests', () => {
  it('builds API URLs', () => {
    assert.equal(pumaApiUrl('https://api.bern.com/', '/auth/login'), 'https://api.bern.com/api/v1/auth/login');
  });

  it('reads error messages', () => {
    assert.equal(pumaErrorMessage('{"message":"BOOKING_ALREADY_EXISTS"}', 409), 'BOOKING_ALREADY_EXISTS');
    assert.equal(pumaErrorMessage('{"message":["a","b"]}', 400), 'a, b');
    assert.match(pumaErrorMessage('<title>Just a moment...</title>', 403), /Cloudflare/);
    assert.equal(pumaErrorMessage('oops', 500), 'HTTP 500');
  });

  it('pauses 650–1100 ms before every row but the first', () => {
    assert.equal(importThrottleMs(0), 0);
    assert.equal(importThrottleMs(1, () => 0), 650);
    assert.equal(importThrottleMs(5, () => 0.999), 1099);
  });
});

describe('a booking that is already on Puma', () => {
  it('reads the booking list, also in another wrapper', () => {
    const row = { id: 1, bookingNumber: '175792544' };
    assert.deepEqual(bookingListFrom({ data: [row], total: 1 }), [row]);
    assert.deepEqual(bookingListFrom([row]), [row]);
    assert.deepEqual(bookingListFrom({ data: { items: [row] } }), [row]);
    assert.deepEqual(bookingListFrom({ message: 'x' }), []);
    assert.deepEqual(bookingListFrom(null), []);
  });

  it('takes only the whole number, never a cancelled booking', () => {
    const list = [
      { id: 1, bookingNumber: '1175792544', state: 'CREATED' },
      { id: 2, bookingNumber: 175792544, state: 'CANCELLED' },
      { id: 3, bookingNumber: '175792544', state: 'EXPIRED' },
      { id: 4, bookingNumber: 175792544, state: 'REDEEMED' },
    ];
    assert.equal(workingBookingByNumber(list, '175792544')?.id, 4);
    assert.equal(workingBookingByNumber(list.slice(0, 2), '175792544'), null);
  });

  it('reads days as they are in Switzerland', () => {
    const facts = pumaBookingFacts({ validFrom: '2026-06-30T22:00:00.000Z', validTo: '2026-07-03', nrOfTickets: '2' });
    assert.deepEqual([facts.validFrom, facts.validTo, facts.ticketsAmount], ['2026-07-01', '2026-07-03', 2]);
    assert.equal(pumaBookingFacts({ validFrom: '2026-12-12T00:00:00.000Z' }).validFrom, '2026-12-12');
    assert.equal(pumaBookingFacts({}).validFrom, null);
  });

  it('knows when an answer leaves open whether the booking was made', () => {
    assert.equal(isUnclearCreateAnswer(null), true);
    assert.equal(isUnclearCreateAnswer({ ok: true, status: 201, data: {} }), true);
    assert.equal(isUnclearCreateAnswer({ ok: false, status: 502, data: {} }), true);
    assert.equal(isUnclearCreateAnswer({ ok: true, status: 201, data: { id: 1 } }), false);
    assert.equal(isUnclearCreateAnswer({ ok: false, status: 400, data: {} }), false);
    assert.equal(isUnclearCreateAnswer({ ok: false, status: 500, data: { message: 'x' } }), false);
  });
});
