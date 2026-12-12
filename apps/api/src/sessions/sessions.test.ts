import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupSessionsByPerson, loginAlerts, SessionRow } from './session-overview';
import { SessionsService } from './sessions.service';

const maria = { id: 'u1', name: 'Maria Muster', email: 'maria@hotel.ch' };
const bea = { id: 'u2', name: 'Bea Beispiel', email: 'bea@hotel.ch' };
const now = new Date('2026-12-12T14:00:00Z');
const at = (iso: string) => new Date(`2026-12-12T${iso}:00Z`);

function session(partial: Partial<SessionRow> & Pick<SessionRow, 'id' | 'user'>): SessionRow {
  return {
    createdAt: at('06:00'),
    lastSeenAt: at('13:58'),
    endedAt: null,
    endReason: null,
    device: 'iPhone · Safari',
    ipAddress: '10.0.0.5',
    ...partial,
  };
}

test('sessions are grouped per person, online people first', () => {
  const people = groupSessionsByPerson(
    [
      session({ id: 'a', user: bea, lastSeenAt: at('12:00') }),
      session({ id: 'b', user: maria, createdAt: at('07:00'), lastSeenAt: at('13:58') }),
      session({ id: 'c', user: maria, createdAt: at('05:30'), lastSeenAt: at('09:00'), endedAt: at('09:00'), endReason: 'LOGOUT' }),
    ],
    now,
  );
  assert.deepEqual(
    people.map((p) => [p.user.name, p.online]),
    [
      ['Maria Muster', true],
      ['Bea Beispiel', false],
    ],
  );
  const m = people[0]!;
  assert.equal(m.firstStartedAt, at('05:30').toISOString());
  assert.equal(m.lastSeenAt, at('13:58').toISOString());
  assert.deepEqual(
    m.sessions.map((s) => [s.id, s.active, s.online]),
    [
      ['b', true, true],
      ['c', false, false],
    ],
  );
});

test('an open session quiet for more than 5 minutes is not online', () => {
  const [p] = groupSessionsByPerson([session({ id: 'a', user: maria, lastSeenAt: at('13:54') })], now);
  assert.equal(p!.online, false);
  assert.equal(p!.sessions[0]!.active, true);
});

test('5 failed logins within 10 minutes are suspicious', () => {
  const rows = [
    ...['07:00', '07:02', '07:04', '07:06', '07:08'].map((t) => ({
      createdAt: at(t),
      actorEmail: 'Maria@Hotel.ch',
      ipAddress: '1.2.3.4',
      summary: 'konnte sich nicht anmelden (falsches Passwort)',
    })),
    { createdAt: at('09:00'), actorEmail: 'bea@hotel.ch', ipAddress: '5.6.7.8', summary: 'konnte sich nicht anmelden (unbekannte E-Mail)' },
    { createdAt: at('11:00'), actorEmail: 'bea@hotel.ch', ipAddress: '5.6.7.8', summary: 'konnte sich nicht anmelden' },
  ];
  const alerts = loginAlerts(rows);
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0]!.email, 'maria@hotel.ch');
  assert.equal(alerts[0]!.suspicious, true);
  assert.equal(alerts[0]!.mostInWindow, 5);
  assert.deepEqual(alerts[0]!.reasons, ['falsches Passwort']);
  assert.deepEqual(alerts[0]!.ipAddresses, ['1.2.3.4']);
  assert.equal(alerts[1]!.suspicious, false);
  assert.equal(alerts[1]!.failed, 2);
  assert.deepEqual(alerts[1]!.reasons, ['unbekannte E-Mail']);
});

test('failed logins spread over time are not suspicious', () => {
  const rows = ['07:00', '07:20', '07:40', '08:00', '08:20', '08:40'].map((t) => ({
    createdAt: at(t),
    actorEmail: 'maria@hotel.ch',
    ipAddress: null,
    summary: null,
  }));
  const [alert] = loginAlerts(rows);
  assert.equal(alert!.failed, 6);
  assert.equal(alert!.mostInWindow, 1);
  assert.equal(alert!.suspicious, false);
});

function fakeSessions(updateCounts: number[]) {
  const calls: string[] = [];
  const prisma = {
    userSession: {
      updateMany: async () => {
        calls.push('update');
        return { count: updateCounts.shift() ?? 1 };
      },
    },
    refreshToken: {
      deleteMany: async () => {
        calls.push('delete tokens');
        return { count: 1 };
      },
    },
  };
  const service = new SessionsService(prisma as never, { record: async () => undefined } as never, {} as never);
  return { service, calls };
}

test('"zuletzt aktiv" is written at most once a minute', async () => {
  const { service, calls } = fakeSessions([1, 1]);
  assert.equal(await service.touch('s1'), true);
  assert.equal(await service.touch('s1'), true);
  assert.equal(await service.touch('s1'), true);
  assert.deepEqual(calls, ['update']);
});

test('an ended session is refused', async () => {
  const { service } = fakeSessions([0]);
  assert.equal(await service.touch('s1'), false);
  // Remembered: no second database call needed.
  assert.equal(await service.touch('s1'), false);
});

test('ending a session removes its tokens and refuses it right away', async () => {
  const { service, calls } = fakeSessions([1, 1]);
  assert.equal(await service.touch('s1'), true);
  assert.equal(await service.end('s1', 'ENDED_BY_ADMIN', 'admin'), true);
  assert.equal(await service.touch('s1'), false);
  assert.deepEqual(calls, ['update', 'update', 'delete tokens']);
});

test('a refresh for an ended session is refused instead of starting a new one', async () => {
  const { service } = fakeSessions([0]);
  await assert.rejects(service.continueOrStart('s1', 'u1'), /Session ended/);
  assert.equal(await service.touch('s1'), false);
});
