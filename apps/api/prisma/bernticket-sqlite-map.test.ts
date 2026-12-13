import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mapImport, mapTicket, matchUser, sqliteDate, sqliteDay } from './bernticket-sqlite-map';

const users = new Map([['anna@hotel.ch', 'pb-anna']]);

describe('sqlite dates', () => {
  it('reads epoch ms, numeric text and ISO text', () => {
    assert.equal(sqliteDate(1765497600000)?.toISOString(), '2025-12-12T00:00:00.000Z');
    assert.equal(sqliteDate('1765497600000')?.toISOString(), '2025-12-12T00:00:00.000Z');
    assert.equal(sqliteDate('2025-12-12T10:30:00.000Z')?.toISOString(), '2025-12-12T10:30:00.000Z');
    assert.equal(sqliteDate(null), null);
    assert.equal(sqliteDate('kaputt'), null);
  });

  it('keeps the calendar day of a validity date', () => {
    // stored as UTC midnight by the gateway
    assert.equal(sqliteDay('2025-12-12T00:00:00.000Z')?.toISOString(), '2025-12-12T00:00:00.000Z');
    // local midnight in Bern (UTC+1) = previous day 23:00 UTC
    assert.equal(sqliteDay('2025-12-11T23:00:00.000Z')?.toISOString(), '2025-12-12T00:00:00.000Z');
  });
});

describe('mapTicket', () => {
  const base = {
    id: 't-1',
    externalId: '991',
    title: 'Muster Anna',
    guestName: null,
    bookingNumber: '175792544',
    otaNumber: '',
    validFrom: 1765497600000,
    validTo: 1765670400000,
    ticketsAmount: 2,
    rawData: JSON.stringify({ id: 991, activationCode: 'ABC123' }),
    status: 'PRINTED',
    source: 'imported',
    platformState: 'REDEEMED',
    platformStateUpdatedAt: 1765500000000,
    redeemedAt: 1765500000000,
    createdAt: 1765400000000,
    updatedAt: 1765500000000,
    createdById: 'old-anna',
  };

  it('maps a gateway ticket and keeps its id', () => {
    const creator = matchUser({ id: 'old-anna', email: 'Anna@Hotel.ch', name: 'Anna' }, users);
    const t = mapTicket(base, creator);
    assert.equal(t.id, 't-1');
    assert.equal(t.guestName, 'Muster Anna');
    assert.equal(t.otaNumber, null);
    assert.equal(t.validFrom?.toISOString().slice(0, 10), '2025-12-12');
    assert.equal(t.validTo?.toISOString().slice(0, 10), '2025-12-14');
    assert.equal(t.activationCode, 'ABC123');
    assert.equal(t.status, 'PRINTED');
    assert.equal(t.source, 'IMPORTED');
    assert.equal(t.createdById, 'pb-anna');
    assert.equal(t.createdByEmail, 'Anna@Hotel.ch');
  });

  it('keeps the creator snapshot when there is no prizebern account', () => {
    const creator = matchUser({ id: 'old-x', email: 'weg@hotel.ch', name: 'Ehemalig' }, users);
    const t = mapTicket({ ...base, status: 'weird', rawData: JSON.stringify({ codes: ['Z9'] }) }, creator);
    assert.equal(t.createdById, null);
    assert.equal(t.createdByName, 'Ehemalig');
    assert.equal(t.status, 'CREATED');
    assert.equal(t.activationCode, 'Z9');
  });
});

describe('mapImport', () => {
  it('parses stored rows and ticket ids', () => {
    const b = mapImport(
      {
        id: 'imp-1',
        createdAt: 1765400000000,
        createdById: 'old-anna',
        originalFileName: 'arrivals.xlsx',
        ticketType: 'SINGLE',
        rowCount: 1,
        rowsJson: JSON.stringify([{ bookingNumber: '1', guestName: 'A' }]),
        importedAt: null,
        ticketIds: null,
      },
      { id: 'pb-anna', name: 'Anna', email: 'anna@hotel.ch' },
    );
    assert.equal(b.rows.length, 1);
    assert.deepEqual(b.ticketIds, []);
    assert.equal(b.importedAt, null);
    assert.equal(b.createdById, 'pb-anna');
  });
});
