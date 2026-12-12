import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emmaODataDateKey,
  occupancyForecastBatchPath,
  parseEmmaOccupancyRows,
} from '../emma/emma-occupancy-fetch';
import {
  addDaysKey,
  historyPoints,
  occupancyChanges,
  subtractMonthsKey,
  toOccupancyDayDto,
} from './occupancy-forecast.logic';

test('occupancy query matches the browser request', () => {
  const path = occupancyForecastBatchPath('CHBRNPR', '100', '2026-12-12', '2027-01-10');
  assert.ok(path.startsWith('Occupancy?sap-client=100&$skip=0&$top=35&$filter='));
  assert.ok(
    path.includes(
      '$filter=(Date%20ge%20datetime%272026-12-12T00%3a00%3a00%27%20and%20Date%20le%20datetime%272027-01-10T00%3a00%3a00%27)%20and%20HotelId%20eq%20%27CHBRNPR%27&',
    ),
  );
  assert.ok(path.includes('&$select=Date%2cDay%2cMinimumOccupancy%2cConfirmed%2c'));
  assert.ok(!path.includes('Revenue'));
  assert.throws(() => occupancyForecastBatchPath('CHBRNPR', '100', '2027-01-10', '2026-12-12'));
  assert.throws(() => occupancyForecastBatchPath('CHBRNPR', '100', '12.12.2026', '2027-01-10'));
});

test('occupancy rows are parsed from OData strings', () => {
  assert.equal(emmaODataDateKey('/Date(1797033600000)/'), '2026-12-12');
  const days = parseEmmaOccupancyRows([
    {
      Date: '/Date(1797120000000)/',
      Confirmed: '80',
      Available: '100',
      Blocked: '8',
      Tentative: '2',
      RoomsIn: '30',
      RoomsOut: '25',
      IndConfirmed: 70,
      IndProvisional: 0,
      GrpConfirmed: 10,
      GrpProvisional: 2,
      MinimumOccupancy: '43',
      GuestStay: '120',
    },
    { Date: '/Date(1797033600000)/', Confirmed: '50', Available: '138', Blocked: '0' },
    { Date: '/Date(1797206400000)/', Available: '100' },
  ]);
  assert.equal(days.length, 2);
  assert.deepEqual(days[0], {
    date: '2026-12-12',
    confirmed: 50,
    tentative: 0,
    available: 138,
    blocked: 0,
    arrivals: 0,
    departures: 0,
    individualConfirmed: 0,
    individualProvisional: 0,
    groupConfirmed: 0,
    groupProvisional: 0,
    occupancyPercent: 27,
    guests: null,
  });
  assert.equal(days[1].date, '2026-12-13');
  assert.equal(days[1].occupancyPercent, 43);
  assert.equal(days[1].groupConfirmed, 10);
  assert.equal(days[1].guests, 120);
});

test('date keys: days and months back', () => {
  assert.equal(addDaysKey('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysKey('2027-03-01', -1), '2027-02-28');
  assert.equal(subtractMonthsKey('2026-12-12', 3), '2026-09-12');
  assert.equal(subtractMonthsKey('2027-05-31', 3), '2027-02-28');
  assert.equal(subtractMonthsKey('2027-02-15', 3), '2026-11-15');
});

const at = (iso: string) => new Date(iso);

test('booking changes between hourly readings, newest first', () => {
  const readings = [
    { capturedAt: at('2026-12-10T08:07:30Z'), confirmed: 90, tentative: 0 },
    { capturedAt: at('2026-12-10T09:07:30Z'), confirmed: 90, tentative: 0 },
    { capturedAt: at('2026-12-10T10:07:30Z'), confirmed: 93, tentative: 0 },
    { capturedAt: at('2026-12-10T11:07:30Z'), confirmed: 92, tentative: 4 },
    { capturedAt: at('2026-12-10T12:07:30Z'), confirmed: 92, tentative: 4 },
  ];
  const changes = occupancyChanges(readings);
  assert.deepEqual(
    changes.map((c) => [c.at.slice(11, 16), c.previousAt.slice(11, 16), c.delta, c.tentativeDelta, c.confirmed]),
    [
      ['11:07', '10:07', -1, 4, 92],
      ['10:07', '09:07', 3, 0, 93],
    ],
  );
  const points = historyPoints(readings);
  assert.deepEqual(
    points.map((p) => [p.at.slice(11, 16), p.confirmed]),
    [
      ['08:07', 90],
      ['10:07', 93],
      ['11:07', 92],
      ['12:07', 92],
    ],
  );
  assert.deepEqual(occupancyChanges([]), []);
});

test('day dto: total rooms and pickup', () => {
  const row = {
    stayDate: new Date('2026-12-19T00:00:00Z'),
    capturedAt: at('2026-12-12T22:07:30Z'),
    confirmed: 96,
    tentative: 1,
    available: 89,
    blocked: 3,
    arrivals: 64,
    departures: 56,
    groupConfirmed: 10,
    groupProvisional: 2,
    occupancyPercent: 51,
    guests: 185,
  };
  const dto = toOccupancyDayDto(row, { confirmed: 91 }, undefined);
  assert.equal(dto.date, '2026-12-19');
  assert.equal(dto.totalRooms, 188);
  assert.equal(dto.groupRooms, 12);
  assert.equal(dto.pickup24h, 5);
  assert.equal(dto.pickup7d, null);
});
