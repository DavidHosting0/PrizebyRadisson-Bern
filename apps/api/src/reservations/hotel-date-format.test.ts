import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dateTimeFormat, formatHotelDateOnly, hotelTodayIso } from '@housekeeping/shared';
import type { ConfigService } from '@nestjs/config';
import { hotelLocalMidnightToUtc, hotelLocalMinutes } from '../assignments/assignment-balancer';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import type { EmmaService } from '../emma/emma.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { RoomGuestStayService } from '../room-management/room-guest-stay.service';
import { parseEmmaDateOnly, todayIsoDate } from './reservation-sensitive';
import { ReservationsService } from './reservations.service';

/** Runs `work` and returns how many date formatters it created. */
async function countFormatters(work: () => unknown): Promise<number> {
  const real = Intl.DateTimeFormat;
  let created = 0;
  const counting = function (...args: ConstructorParameters<typeof real>) {
    created++;
    return new real(...args);
  };
  (Intl as { DateTimeFormat: unknown }).DateTimeFormat = counting;
  try {
    await work();
  } finally {
    (Intl as { DateTimeFormat: unknown }).DateTimeFormat = real;
  }
  return created;
}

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

  it('creates no new formatter per row', async () => {
    const created = await countFormatters(() => {
      for (let i = 0; i < 500; i++) {
        formatHotelDateOnly(new Date(Date.UTC(2026, 0, i)));
        parseEmmaDateOnly(`/Date(${Date.UTC(2026, 0, i)})/`);
        todayIsoDate();
        hotelTodayIso();
        hotelLocalMinutes(new Date(Date.UTC(2026, 0, i)));
      }
    });
    assert.ok(created <= 5, `created ${created} formatters`);
  });

  // The guest search walks every stored reservation. With made-up data of 20,000 rows and new formatters
  // per row, one search took the API from about 200 MB to 1.9 GB, close to its restart limit.
  it('creates no new formatter per stored reservation in the guest search', async () => {
    const rows = Array.from({ length: 1000 }, (_, i) => ({
      id: String(i).padStart(4, '0'),
      hotelId: 'CHBRNPR',
      reservationId: `T${i}`,
      arrivalDate: new Date(Date.UTC(2026, 11, 18)),
      departureDate: new Date(Date.UTC(2026, 11, 20)),
      sensitiveEnc: '',
      syncedAt: new Date(),
    }));
    let read = 0;
    const prisma = {
      reservationSnapshot: {
        findMany: async ({ take }: { take: number }) => {
          const page = rows.slice(read, read + take);
          read += page.length;
          return page;
        },
      },
    } as unknown as PrismaService;
    const cipher = new SecretCipherService({ get: () => 'test-key' } as unknown as ConfigService);
    const service = new ReservationsService(prisma, cipher, {} as EmmaService, {} as RoomGuestStayService);

    const created = await countFormatters(() => service.list({ tab: 'all', q: 'nobody' }));

    assert.equal(read, rows.length);
    assert.ok(created <= 5, `created ${created} formatters`);
  });
});
