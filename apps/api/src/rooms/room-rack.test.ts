import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PermissionCode, UserRole } from '@prisma/client';
import { RoomOccupancyService } from './room-occupancy.service';
import { RoomStatusService } from './room-status.service';
import { RoomsService } from './rooms.service';

type Stay = {
  reservationId: string;
  roomId: string | null;
  arrivalDate: string;
  checkIn: boolean;
  checkOut: boolean;
  guest: string | null;
};

const emma = (derivedStatus: string) => ({ emma: { derivedStatus, syncedAt: '2026-12-19T08:00:00.000Z' } });

function room(roomNumber: string, derivedStatus: string, extra: Record<string, unknown> = {}) {
  return {
    id: `room-${roomNumber}`,
    roomNumber,
    floor: null,
    outOfOrder: false,
    cleaningDeclaredAt: null,
    metadata: emma(derivedStatus),
    checklistStates: [],
    inspections: [],
    // Columns the rack must not pass on, in case a query ever loads them.
    notes: 'internal note',
    oooReason: 'internal reason',
    ...extra,
  };
}

function rackFor(rooms: ReturnType<typeof room>[], stays: Stay[]) {
  const prisma = {
    room: { findMany: async () => rooms },
    reservationSnapshot: {
      findMany: async ({ where }: { where: { checkIn: boolean; checkOut: boolean } }) =>
        stays
          .filter((s) => s.checkIn === where.checkIn && s.checkOut === where.checkOut && s.roomId != null)
          .sort((a, b) => b.arrivalDate.localeCompare(a.arrivalDate))
          .map((s) => ({ roomId: s.roomId, sensitiveEnc: JSON.stringify({ mainGuestName: s.guest }) })),
    },
  };
  const occupancy = new RoomOccupancyService(prisma as never, { decryptSafe: (v: string) => v } as never);
  return new RoomsService(prisma as never, new RoomStatusService(), occupancy, {} as never, {} as never);
}

const viewer = (role: UserRole, ...effectivePermissions: PermissionCode[]) =>
  ({ id: 'u1', role, effectivePermissions }) as never;
const technician = viewer(UserRole.TECHNICIAN, PermissionCode.ROOMS_READ);

const stay = (roomId: string, guest: string | null, extra: Partial<Stay> = {}): Stay => ({
  reservationId: `R-${roomId}-${guest}`,
  roomId,
  arrivalDate: '2026-12-18',
  checkIn: true,
  checkOut: false,
  guest,
  ...extra,
});

describe('technician rack', () => {
  it('sends only status and guest name', async () => {
    const rows = await rackFor([room('305', 'CLEAN')], [stay('0305', 'Anna Berger')]).findRack(technician);
    assert.deepEqual(rows, [
      {
        id: 'room-305',
        roomNumber: '305',
        floor: 3,
        status: 'CLEAN',
        occupied: true,
        guestNames: ['Anna Berger'],
      },
    ]);
  });

  it('counts a room being cleaned as dirty and keeps the other statuses', async () => {
    const rooms = ['IN_PROGRESS', 'DIRTY', 'CLEAN', 'INSPECTED', 'OUT_OF_ORDER'].map((s, i) => room(`30${i + 1}`, s));
    const rows = await rackFor(rooms, []).findRack(technician);
    assert.deepEqual(
      rows.map((r) => r.status),
      ['DIRTY', 'DIRTY', 'CLEAN', 'INSPECTED', 'OUT_OF_ORDER'],
    );
  });

  it('shows the guest who moved in, not the one who left today', async () => {
    const [row] = await rackFor(
      [room('305', 'CLEAN')],
      [
        stay('305', 'Left Today', { arrivalDate: '2026-12-15', checkOut: true }),
        stay('305', 'Moved In', { arrivalDate: '2026-12-19' }),
      ],
    ).findRack(technician);
    assert.deepEqual(row!.guestNames, ['Moved In']);
  });

  it('shows a room as empty before check-in and after checkout', async () => {
    const rows = await rackFor(
      [room('301', 'INSPECTED'), room('302', 'DIRTY')],
      [stay('301', 'Not Here Yet', { checkIn: false }), stay('302', 'Gone', { checkOut: true })],
    ).findRack(technician);
    assert.deepEqual(
      rows.map((r) => [r.occupied, r.guestNames]),
      [
        [false, []],
        [false, []],
      ],
    );
  });

  it('never shows an occupied room as empty when the name is missing', async () => {
    const [row] = await rackFor([room('301', 'DIRTY')], [stay('301', null)]).findRack(technician);
    assert.equal(row!.occupied, true);
    assert.deepEqual(row!.guestNames, []);
  });

  it('names every stay in a shared room once', async () => {
    const [row] = await rackFor(
      [room('301', 'DIRTY')],
      [stay('301', 'Anna Berger'), stay('301', 'Leo Kurz'), stay('301', 'Anna Berger ')],
    ).findRack(technician);
    assert.deepEqual(row!.guestNames, ['Anna Berger', 'Leo Kurz']);
  });

  it('leaves guests out for people who may not see them', async () => {
    const [row] = await rackFor([room('301', 'DIRTY')], [stay('301', 'Anna Berger')]).findRack(
      viewer(UserRole.KITCHEN, PermissionCode.ROOMS_READ),
    );
    assert.equal('occupied' in row!, false);
    assert.equal('guestNames' in row!, false);
  });
});
