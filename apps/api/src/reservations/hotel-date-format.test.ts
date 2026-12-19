import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dateTimeFormat, formatHotelDateOnly, hotelTodayIso } from '@housekeeping/shared';
import { hotelLocalMidnightToUtc, hotelLocalMinutes } from '../assignments/assignment-balancer';
import { parseEmmaDateOnly, todayIsoDate } from './reservation-sensitive';

describe('hotel date formatting', () => {
  it('keeps the hotel calendar day around midnight and daylight saving', () => {
    assert.equal(formatHotelDateOnly(new Date('2026-12-18T22:59:59Z')), '2026-12-18');
    assert.equal(formatHotelDateOnly(new Date('2026-12-18T23:00:00Z')), '2026-12-19');
    assert.equal(formatHotelDateOnly(new Date('2026-07-01T21:59:59Z')), '2026-07-01');
    assert.equal(formatHotelDateOnly(new Date('2026-07-01T22:00:00Z')), '2026-07-02');
    assert.equal(parseEmmaDateOnly('/Date(1782943200000)/')?.toISOString(), '2026-07-02T00:00:00.000Z');
    assert.equal(hotelLocalMinutes(new Date('2026-12-19T10:30:00Z')), 11 * 60 + 30);
    assert.equal(hotelLocalMidnightToUtc('2026-07-01').toISOString(), '2026-06-30T22:00:00.000Z');
    assert.equal(hotelTodayIso(), todayIsoDate());
  });

  it('does not mix up time zones or options', () => {
    const at = new Date('2026-12-19T23:30:00Z');
    assert.equal(dateTimeFormat('en-CA', { timeZone: 'UTC' }).format(at), '2026-12-19');
    assert.equal(dateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(at), '2026-12-20');
  });

  it('creates no new formatter per row', () => {
    const real = Intl.DateTimeFormat;
    let created = 0;
    const counting = function (...args: ConstructorParameters<typeof real>) {
      created++;
      return new real(...args);
    };
    (Intl as { DateTimeFormat: unknown }).DateTimeFormat = counting;
    try {
      for (let i = 0; i < 500; i++) {
        formatHotelDateOnly(new Date(Date.UTC(2026, 0, i)));
        parseEmmaDateOnly(`/Date(${Date.UTC(2026, 0, i)})/`);
        todayIsoDate();
        hotelTodayIso();
        hotelLocalMinutes(new Date(Date.UTC(2026, 0, i)));
      }
    } finally {
      (Intl as { DateTimeFormat: unknown }).DateTimeFormat = real;
    }
    assert.ok(created <= 5, `created ${created} formatters`);
  });
});
