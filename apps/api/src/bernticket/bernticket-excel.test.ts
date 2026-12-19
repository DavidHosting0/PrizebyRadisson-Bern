import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as XLSX from 'xlsx';
import { bernRowsToCsvBuffer, parseExcelToBernRows } from './bernticket-excel';

function workbook(rows: unknown[][]): Buffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Arrivals');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

describe('parseExcelToBernRows', () => {
  it('maps an EMMA arrival list', () => {
    const buf = workbook([
      ['Reservation Number', 'Main Guest', 'Voucher', 'AD', 'CH', 'Arrival', 'Departure', 'E-Mail'],
      ['0175792544', 'Muster, Anna', 'BKG-1', 2, 1, '12.12.2026', '14.12.2026', 'anna@example.com'],
      ['', 'no booking number → skipped', '', 1, 0, '12.12.2026', '13.12.2026', ''],
      ['175000001', 'Solo', '', 0, 0, '2026-12-20', '', ''],
    ]);
    const rows = parseExcelToBernRows(buf, 'GROUP');
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[0], {
      guestName: 'Muster Anna',
      bookingNumber: '175792544',
      otaNumber: 'BKG-1',
      guestEmail: 'anna@example.com',
      validFrom: '2026-12-12',
      validTo: '2026-12-14',
      ticketsAmount: 3,
      numberOfAdults: 2,
      numberOfTeens: 0,
      numberOfChildren: 1,
      numberOfBabys: 0,
      typeOfTicket: 'GROUP',
    });
    // No pax → at least 1 ticket; missing departure → arrival date.
    assert.equal(rows[1]!.ticketsAmount, 1);
    assert.equal(rows[1]!.validTo, '2026-12-20');
  });

  it('counts children and babies and drops every leading zero', () => {
    const buf = workbook([
      ['Reservation Number', 'Main Guest', 'AD', 'CH', 'IN', 'Arrival', 'Departure'],
      ['0175792544', 'Family', 2, 1, 1, '12.12.2026', '14.12.2026'],
      ['0051876365', 'Short Number', 2, '', '', '12.12.2026', '14.12.2026'],
      [51876365, 'As Number', 1, 0, 0, '12.12.2026', '14.12.2026'],
    ]);
    const rows = parseExcelToBernRows(buf);
    assert.equal(rows[0]!.ticketsAmount, 4);
    assert.deepEqual(rows.map((r) => r.bookingNumber), ['175792544', '51876365', '51876365']);
  });

  it('reads real Excel dates', () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      ['Booking Number', 'Name', 'Arrival', 'Departure'],
      ['1', 'Date Guest', new Date(Date.UTC(2026, 11, 24)), new Date(Date.UTC(2026, 11, 26))],
    ], { cellDates: true });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'S');
    const rows = parseExcelToBernRows(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer);
    assert.equal(rows[0]!.validFrom, '2026-12-24');
    assert.equal(rows[0]!.validTo, '2026-12-26');
  });

  it('names the missing booking-number column', () => {
    const buf = workbook([['Name', 'Arrival'], ['A', '1.1.2026']]);
    assert.throws(() => parseExcelToBernRows(buf), /Reservation Number.*Verfügbare Spalten: Name, Arrival/);
  });
});

describe('bernRowsToCsvBuffer', () => {
  it('writes Puma CSV (BOM, semicolons, dd.mm.yyyy)', () => {
    const csv = bernRowsToCsvBuffer([
      {
        guestName: 'Anna; Muster',
        bookingNumber: '1',
        otaNumber: '',
        guestEmail: '',
        validFrom: '2026-12-12',
        validTo: '2026-12-14',
        ticketsAmount: 2,
        numberOfAdults: 2,
        numberOfTeens: 0,
        numberOfChildren: 0,
        numberOfBabys: 0,
        typeOfTicket: '',
      },
    ]).toString('utf8');
    assert.equal(
      csv,
      '﻿ExternalReference;Name;GuestEmail;NumberOfPax;DateFrom;DateTo;TypeOfTicket\r\n1;"Anna; Muster";"";2;12.12.2026;14.12.2026;',
    );
  });
});
