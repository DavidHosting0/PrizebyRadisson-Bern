/**
 * PuzzleService and the hotel switch, against a small in-memory Prisma stand-in.
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzle-hotel-access.test.ts
 * (from apps/api).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PermissionCode, UserRole } from '@prisma/client';
import type { HotelUser } from './puzzel-hotels';
import type { RelatedKeys, RelatedReason } from './puzzel-ticket-search';
import { PuzzleService } from './puzzle.service';

const TEAMS = [
  { id: 'bern', puzzelId: 8249, name: 'PZ | Billing Bern', syncEnabled: true },
  { id: 'ham', puzzelId: 8255, name: 'PZ | Billing Hamburg-City', syncEnabled: true },
  { id: 'wro', puzzelId: 9931, name: 'PZ | Billing Wroclaw', syncEnabled: false },
];
const TICKETS = [
  { id: 'b1', teamId: 'bern', status: 'OPEN' },
  { id: 'b2', teamId: 'bern', status: 'RESOLVED' },
  { id: 'h1', teamId: 'ham', status: 'OPEN' },
  { id: 'h2', teamId: 'ham', status: 'PENDING' },
  { id: 'w1', teamId: 'wro', status: 'OPEN' },
  { id: 'x1', teamId: null, status: 'OPEN' },
];
/** A stored analysis with a found reservation, as after a search. Names and numbers are made up. */
const ANALYSES: Record<string, unknown> = {
  b1: {
    category: 'SONSTIGES',
    summary: 'Beschwerde über das Zimmer.',
    updatedAt: new Date('2026-12-20T10:00:00Z'),
    details: {
      schemaVersion: 3,
      topics: ['complaint', 'refund'],
      requests: [{ action: 'complaint', label: 'Beschwerde', reservation: { guestName: 'Mia Beispiel', arrivalDate: '2026-11-10' }, changes: [], sendTo: null }],
      reservationSearch: {
        searchedAt: '2026-12-20T10:00:01.000Z',
        source: 'emma_stored',
        mailDay: '2026-12-15',
        results: [
          {
            requestIndex: 0,
            status: 'found',
            via: 'guestArrival',
            match: { reservationId: '0100000001', label: 'BEISPIEL, MIA · 10.11.–12.11.2026 · Zimmer 410' },
            candidates: [],
            note: null,
            steps: [],
          },
        ],
      },
    },
  },
};
const teamOf = (id: string | null) => TEAMS.find((t) => t.id === id) ?? null;

type Where = { teamId?: { in: string[] }; status?: { in: string[] }; syncEnabled?: boolean; id?: string | { in: string[] } };

function fakePrisma() {
  const calls: { findMany?: Where } = {};
  const matches = (t: (typeof TICKETS)[number], where: Where) =>
    (typeof where.id !== 'object' || where.id.in.includes(t.id)) &&
    (!where.teamId || where.teamId.in.includes(t.teamId as string)) && (!where.status || where.status.in.includes(t.status));
  return {
    calls,
    puzzelTeam: {
      findMany: async ({ where }: { where?: Where } = {}) => TEAMS.filter((t) => where?.syncEnabled === undefined || t.syncEnabled === where.syncEnabled),
    },
    puzzelSyncRun: { findMany: async () => [], findFirst: async () => null },
    puzzelTicket: {
      groupBy: async () => {
        const rows = TICKETS.filter((t) => teamOf(t.teamId)?.syncEnabled);
        const key = (t: (typeof TICKETS)[number]) => `${t.teamId}|${t.status}`;
        const counts = new Map<string, number>();
        for (const t of rows) counts.set(key(t), (counts.get(key(t)) ?? 0) + 1);
        return [...counts].map(([k, n]) => ({ teamId: k.split('|')[0], status: k.split('|')[1], _count: { _all: n } }));
      },
      findMany: async ({ where }: { where: Where }) => {
        calls.findMany = where;
        return TICKETS.filter((t) => matches(t, where)).map((t) => ({ ...t, team: teamOf(t.teamId), analysis: ANALYSES[t.id] ?? null }));
      },
      findUnique: async ({ where }: { where: { id: string } }) => {
        const t = TICKETS.find((x) => x.id === where.id);
        return t ? { teamId: t.teamId, team: teamOf(t.teamId), messages: [{ fromAddress: 'Mia@Example.com' }], analysis: ANALYSES[t.id] ?? null } : null;
      },
    },
    puzzelTicketMessage: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === 'm-h1' ? { ticket: { team: { name: 'PZ | Billing Hamburg-City' } } } : null,
    },
    puzzelAttachment: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === 'a-b1' ? { ticket: { team: { name: 'PZ | Billing Bern' } } } : null,
    },
  };
}

/** Stands for the SQL of PuzzelTicketFinderService; keeps what it was asked. */
function fakeFinder(related: Record<string, RelatedReason[]> = {}) {
  const asked: { searches: unknown[]; keys: RelatedKeys[] } = { searches: [], keys: [] };
  return {
    asked,
    search: async (words: string[], scope: unknown) => {
      asked.searches.push([words, scope]);
      return ['b2', 'h1'];
    },
    relatedReasons: async (keys: RelatedKeys) => {
      asked.keys.push(structuredClone(keys));
      return new Map(Object.entries(related));
    },
  };
}

function service(prisma = fakePrisma(), finder = fakeFinder()) {
  const settings = { getPuzzelLoginMeta: async () => ({ email: null, hasPassword: false, hasTotpSecret: false }) };
  const session = { getState: async () => ({}) };
  const sync = { isRunning: false };
  const ai = { isConfigured: async () => true };
  const drafts = { statesFor: async () => new Map() };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new PuzzleService(prisma as any, settings as any, session as any, sync as any, ai as any, drafts as any, {} as any, {} as any, finder as any, {} as any, {} as any);
}

const reception = { role: UserRole.RECEPTION, effectivePermissions: [PermissionCode.PUZZEL_ACCESS] };
const switcher = { role: UserRole.RECEPTION, effectivePermissions: [PermissionCode.PUZZEL_ACCESS, PermissionCode.PUZZEL_HOTEL_SWITCH] };
const admin = { role: UserRole.ADMIN, effectivePermissions: [] };

test('overview: reception without the switch sees Bern only', async () => {
  const o = await service().overview(reception);
  assert.equal(o.canSwitchHotel, false);
  assert.deepEqual(o.hotels.map((h) => h.label), ['Bern']);
  assert.deepEqual(o.counts, { active: 1, closed: 1, other: 0 });
});

test('overview: with the switch Bern and Hamburg-City, each with its own counts', async () => {
  const o = await service().overview(switcher);
  assert.equal(o.canSwitchHotel, true);
  assert.deepEqual(
    o.hotels.map((h) => [h.label, h.home, h.counts.active, h.counts.closed]),
    [
      ['Bern', true, 1, 1],
      ['Hamburg-City', false, 2, 0],
    ],
  );
  assert.deepEqual(o.counts, { active: 3, closed: 1, other: 0 });
  // Admins see every team for Admin → Puzzel, switched on or not.
  assert.equal(o.teams.length, 3);
});

test('listTickets: without a team the home hotel, with a team that hotel', async () => {
  const s = service();
  assert.deepEqual((await s.listTickets({ bucket: 'all' }, switcher)).map((t) => t.id), ['b1', 'b2']);
  assert.deepEqual((await s.listTickets({ bucket: 'active', teamId: 'ham' }, switcher)).map((t) => t.id), ['h1', 'h2']);
  assert.deepEqual((await s.listTickets({ bucket: 'active' }, admin)).map((t) => t.id), ['b1']);
});

test('listTickets: topics, urgency and how far the search is, never the guest details or the reservation found', async () => {
  // Also for people who may see reservations: the list does not show them, so it does not send them.
  const opener = { ...reception, effectivePermissions: [...reception.effectivePermissions, PermissionCode.PUZZEL_TICKETS_READ] };
  const withReservations = { ...opener, effectivePermissions: [...opener.effectivePermissions, PermissionCode.RESERVATIONS_READ] };
  for (const [user, summary] of [
    // The summary retells the emails: only for people who may open them.
    [reception, null],
    [opener, 'Beschwerde über das Zimmer.'],
    [withReservations, 'Beschwerde über das Zimmer.'],
  ] as const) {
    const rows = await service().listTickets({ bucket: 'active' }, user);
    assert.deepEqual(
      rows.map((r) => [r.id, r.analysis?.summary, r.analysis?.reservationStatus, r.analysis?.details]),
      [['b1', summary, 'found', { topics: ['complaint', 'refund'], urgency: 'normal' }]],
    );
    assert.doesNotMatch(JSON.stringify(rows), /0100000001|BEISPIEL|Mia Beispiel/);
  }
});

test('listTickets: a search stays in the chosen hotel; the found reservation counts only with the right to see it', async () => {
  const finder = fakeFinder();
  const s = service(fakePrisma(), finder);
  const scope = { teamIds: ['bern'], statuses: null, withReservation: false, limit: 500 };
  assert.deepEqual((await s.listTickets({ bucket: 'all', q: ' Muster,  Anna ' }, reception)).map((t) => t.id), ['b2']);
  assert.deepEqual(finder.asked.searches, [[['Muster', 'Anna'], scope]]);

  const seer = { ...switcher, effectivePermissions: [...switcher.effectivePermissions, PermissionCode.RESERVATIONS_READ] };
  assert.deepEqual((await s.listTickets({ bucket: 'active', teamId: 'ham', q: 'Mia' }, seer)).map((t) => t.id), ['h1']);
  assert.deepEqual(finder.asked.searches[1], [['Mia'], { ...scope, teamIds: ['ham'], statuses: ['OPEN', 'PENDING', 'ON_HOLD'], withReservation: true }]);

  // Nothing but blanks and signs is no search.
  assert.equal((await s.listTickets({ bucket: 'all', q: ' , ' }, reception)).length, 2);
  assert.equal(finder.asked.searches.length, 2);
});

test('relatedTickets: only hotels the user sees, strongest reason first, without the ticket itself', async () => {
  const related = { b1: ['reservation'], b2: ['guest'], h1: ['sender', 'guest'], w1: ['number'] } as Record<string, RelatedReason[]>;
  const list = async (user: HotelUser, reservationDetails: boolean) => {
    const finder = fakeFinder(related);
    const rows = await service(fakePrisma(), finder).relatedTickets('b1', user, { reservationDetails });
    return { rows: rows.map((r) => [r.id, r.hotel, r.reasons]), keys: finder.asked.keys[0] };
  };
  const bern = await list(reception, false);
  assert.deepEqual(bern.rows, [['b2', null, ['guest']]]);
  assert.deepEqual(bern.keys, { reservationIds: [], numbers: [], addresses: ['mia@example.com'], guestNames: ['Mia Beispiel'] });
  const both = await list(switcher, true);
  assert.deepEqual(both.rows, [
    ['h1', 'Hamburg-City', ['sender', 'guest']],
    ['b2', null, ['guest']],
  ]);
  assert.deepEqual(both.keys.reservationIds, ['0100000001']);
});

test('relatedTickets: the same reservation number in another hotel is another reservation', async () => {
  const finder = fakeFinder({ b2: ['reservation', 'guest'], h1: ['reservation'], h2: ['reservation', 'sender'] });
  const rows = await service(fakePrisma(), finder).relatedTickets('b1', switcher, { reservationDetails: true });
  assert.deepEqual(rows.map((r) => [r.id, r.reasons]), [['b2', ['reservation', 'guest']], ['h2', ['sender']]]);
});

test('listTickets: another hotel or a switched-off team is refused', async () => {
  const s = service();
  await assert.rejects(s.listTickets({ teamId: 'ham' }, reception), ForbiddenException);
  await assert.rejects(s.listTickets({ teamId: 'wro' }, admin), ForbiddenException);
});

test('assertTicketAccess: Hamburg tickets need the switch', async () => {
  const s = service();
  await s.assertTicketAccess('b1', reception);
  await assert.rejects(s.assertTicketAccess('h1', reception), ForbiddenException);
  await assert.rejects(s.assertTicketAccess('x1', reception), ForbiddenException);
  await s.assertTicketAccess('h1', switcher);
  await s.assertTicketAccess('w1', admin);
  await assert.rejects(s.assertTicketAccess('nope', admin), NotFoundException);
});

test('assertMessageAccess / assertAttachmentAccess follow the ticket', async () => {
  const s = service();
  await assert.rejects(s.assertMessageAccess('m-h1', reception), ForbiddenException);
  await s.assertMessageAccess('m-h1', switcher);
  await s.assertAttachmentAccess('a-b1', reception);
  await assert.rejects(s.assertAttachmentAccess('missing', reception), NotFoundException);
});
