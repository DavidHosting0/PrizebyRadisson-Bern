import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { countInHouseRooms, inHouseReportBatchPath, inHouseReportDateIso } from './emma-inhouse-report';

describe('countInHouseRooms', () => {
  it('counts a room with two guests once (EMMA sends one row per guest)', () => {
    const rows = [
      { Room: '0110', Reservation: '0190677962', Rooms: '1' },
      { Room: '0110', Reservation: '0190677962', Rooms: '0' },
      { Room: '0210', Reservation: '0186207481', Rooms: '1' },
      { Room: '0506', Reservation: '0189145152', Rooms: '0' },
      { Room: '0506', Reservation: '0189145152', Rooms: '1' },
    ];
    assert.equal(countInHouseRooms(rows), 3);
  });

  it('counts two rooms of the same reservation as two', () => {
    const rows = [
      { Room: '0301', Reservation: '0100000001', Rooms: '1' },
      { Room: '0302', Reservation: '0100000001', Rooms: '1' },
    ];
    assert.equal(countInHouseRooms(rows), 2);
  });

  it('counts a row without room number once per reservation', () => {
    const rows = [
      { Room: '', Reservation: '0100000002', Rooms: '1' },
      { Room: '  ', Reservation: '0100000002', Rooms: '0' },
      { Room: '0401', Reservation: '0100000003', Rooms: '1' },
    ];
    assert.equal(countInHouseRooms(rows), 2);
  });

  it('is 0 for an empty list', () => {
    assert.equal(countInHouseRooms([]), 0);
  });
});

describe('inHouseReportBatchPath', () => {
  it('uses the same day filter as the In House report in EMMA', () => {
    const path = inHouseReportBatchPath('CHBRNPR', '100', '2026-12-13', 0, 500);
    assert.ok(path.startsWith('InHouse?sap-client=100&$skip=0&$top=500&$orderby=Room%20asc&$filter='));
    assert.ok(
      path.includes(
        '(DateInHouse%20ge%20datetime%272026-12-13T00%3a00%3a00%27%20and%20DateInHouse%20le%20datetime%272026-12-13T00%3a00%3a00%27)%20and%20HotelId%20eq%20%27CHBRNPR%27',
      ),
    );
    assert.ok(path.endsWith('&$select=Room%2cReservation%2cRooms'));
  });

  it('rejects a date that is not YYYY-MM-DD', () => {
    assert.throws(() => inHouseReportBatchPath('CHBRNPR', '100', '13.12.2026', 0, 500));
  });
});

describe('inHouseReportDateIso', () => {
  it('is today during the day (Zurich)', () => {
    assert.equal(inHouseReportDateIso(new Date('2026-12-13T10:00:00.000Z')), '2026-12-13');
  });

  it('is still the running night shortly after midnight', () => {
    // 00:30 Zurich on Dec 14 (UTC+1)
    assert.equal(inHouseReportDateIso(new Date('2026-12-13T23:30:00.000Z')), '2026-12-13');
  });

  it('switches to the new day once the night audit starts at 02:00', () => {
    // 02:15 Zurich on Dec 14
    assert.equal(inHouseReportDateIso(new Date('2026-12-14T01:15:00.000Z')), '2026-12-14');
  });
});
