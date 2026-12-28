/** Who hears about what, with the real services on a faked database. All names are invented. */
import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NotificationType, ServiceRequestPriority, ServiceRequestStatus, UserRole } from '@prisma/client';
import { SUPPORTED_LOCALES } from '@housekeeping/shared';
import { PushService } from '../push/push.service';
import { ServiceRequestsService, URGENT_REMINDER_AFTER_MS } from '../service-requests/service-requests.service';
import { splitChatRecipients } from './chat-recipients';
import { t } from './notification-i18n';
import { NotificationsService } from './notifications.service';

const people = [
  { id: 'maria', role: UserRole.HOUSEKEEPER, preferredLocale: 'pt' },
  { id: 'olena', role: UserRole.HOUSEKEEPER, preferredLocale: 'uk' },
  { id: 'bea', role: UserRole.SUPERVISOR, preferredLocale: 'de' },
];

type Row = { userId: string; type: NotificationType; title: string; body: string; linkPath: string; metadata: Record<string, unknown> };

/** The notifications service with everybody in `people` found by every query that lists them. */
function notifications(sendToUsers: (m: { userId: string; payload: { tag: string } }[]) => Promise<void> = async () => {}) {
  const rows: Row[] = [];
  const live: string[] = [];
  const prisma = {
    user: {
      findMany: async ({ where }: { where: { id?: { in?: string[] }; OR?: { role?: unknown }[] } }) => {
        if (where.id?.in) return people.filter((p) => where.id!.in!.includes(p.id));
        const supervisorsOnly = where.OR?.some((o) => o.role === UserRole.SUPERVISOR);
        return people.filter((p) => !supervisorsOnly || p.role === UserRole.SUPERVISOR);
      },
    },
    notification: {
      createManyAndReturn: async ({ data }: { data: Row[] }) => {
        rows.push(...data);
        return data.map((d, i) => ({ ...d, id: `n${i}`, readAt: null, createdAt: new Date() }));
      },
    },
  };
  const service = new NotificationsService(
    prisma as never,
    { emitToUser: (userId: string) => live.push(userId) } as never,
    { sendToUsers } as never,
  );
  return { service, rows, live };
}

const req = { id: 'r1', room: { roomNumber: '204' }, type: { label: 'Extra Towels' } };

test('chat: everyone hears everything unless they chose "only @" or "off"', () => {
  const readers = [
    { id: 'all', chatNotifications: 'ALL' as const },
    { id: 'all-mentioned', chatNotifications: 'ALL' as const },
    { id: 'only-at', chatNotifications: 'MENTIONS' as const },
    { id: 'only-at-mentioned', chatNotifications: 'MENTIONS' as const },
    { id: 'off', chatNotifications: 'OFF' as const },
    { id: 'off-mentioned', chatNotifications: 'OFF' as const },
  ];
  assert.deepEqual(splitChatRecipients(readers, ['all-mentioned', 'only-at-mentioned', 'off-mentioned']), {
    mentioned: ['all-mentioned', 'only-at-mentioned'],
    others: ['all'],
  });
  assert.deepEqual(splitChatRecipients(readers, []), { mentioned: [], others: ['all', 'all-mentioned'] });
});

test('a new request reaches all of housekeeping, each in their language and on their page', async () => {
  const { service, rows, live } = notifications();
  await service.notifyServiceRequestCreated({ ...req, priority: 'URGENT' });
  assert.deepEqual(live, ['maria', 'olena', 'bea']);
  assert.deepEqual(rows.map((r) => r.linkPath), ['/h/requests', '/h/requests', '/s/requests']);
  assert.equal(rows[2]!.title, 'Neue Anfrage — Zimmer 204 möchte Extra Towels');
  assert.equal(rows[2]!.body, 'Extra Towels (Dringend)');
  assert.equal(rows[0]!.body, 'Extra Towels (Urgente)');
  assert.equal(rows[0]!.metadata.messageKey, 'serviceRequestCreated');
});

test('two requests stay side by side on the phone, ordinary chat messages share one place', async () => {
  const tags: string[] = [];
  const { service } = notifications(async (m) => void tags.push(m[0]!.payload.tag));
  await service.notifyServiceRequestCreated({ ...req, priority: 'NORMAL' });
  await service.notifyServiceRequestCreated({ ...req, id: 'r2', priority: 'NORMAL' });
  await service.notifyServiceRequestUrgentOpen(req, 5);
  await service.notifyTeamChatMessage('m1', 'Anna', ['maria'], 'anna', 'Hallo');
  await service.notifyTeamChatMessage('m2', 'Anna', ['maria'], 'anna', 'Noch etwas');
  await service.notifyTeamChatMention('m3', 'Anna', ['maria'], 'anna', '@Maria');
  assert.deepEqual(tags, ['hk-request-r1', 'hk-request-r2', 'hk-request-r1', 'hk-chat', 'hk-chat', 'hk-chat-m3']);
});

test('nobody waits for the push servers', async () => {
  const { service, rows } = notifications(() => new Promise(() => {}));
  await service.notifyServiceRequestCreated({ ...req, priority: 'NORMAL' });
  assert.equal(rows.length, 3);
});

test('"… mentioned A and B" uses the "and" of the reader', async () => {
  const { service, rows } = notifications();
  await service.notifyTeamChatMentionOther('m1', 'Anna', ['Tom', 'Eva'], ['bea', 'maria'], 'anna', 'Hallo');
  assert.deepEqual(rows.map((r) => r.title), ['Anna mencionou Tom e Eva', 'Anna hat Tom und Eva erwähnt']);
});

test('every language has the texts for reminder and cancellation', () => {
  for (const locale of SUPPORTED_LOCALES) {
    const params = { roomNumber: '204', typeLabel: 'X', minutes: '5' };
    for (const key of ['serviceRequestUrgentOpen', 'serviceRequestUrgentOpenBody', 'serviceRequestCancelled', 'serviceRequestCancelledBody'] as const) {
      const text = t(locale, key, params);
      assert.ok(text && !text.includes('{'), `${locale} ${key}: ${text}`);
    }
  }
});

// ─── Urgent requests ──────────────────────────────────────────────────────────

type Request = {
  id: string;
  status: ServiceRequestStatus;
  priority: ServiceRequestPriority;
  claimedByUserId: string | null;
  urgentSince: Date | null;
  urgentReminderAt: Date | null;
};

function requests(row: Partial<Request>) {
  const db: Request = {
    id: 'r1',
    status: 'OPEN',
    priority: 'NORMAL',
    claimedByUserId: null,
    urgentSince: null,
    urgentReminderAt: null,
    ...row,
  };
  const full = () => ({ ...db, room: { roomNumber: '204' }, type: { label: 'Extra Towels' } });
  type Where = { urgentSince?: { lte: Date } };
  const matches = (where: Where) =>
    db.priority === 'URGENT' &&
    (db.status === 'OPEN' || db.status === 'CREATED') &&
    db.urgentReminderAt === null &&
    (!where.urgentSince || (db.urgentSince !== null && db.urgentSince <= where.urgentSince.lte));
  const sent: string[] = [];
  const events: string[] = [];
  let failing = false;
  const send = (text: string) => {
    if (failing) throw new Error('database unavailable');
    sent.push(text);
  };
  const service = new ServiceRequestsService(
    {
      serviceRequest: {
        findUnique: async () => full(),
        findMany: async ({ where }: { where: Where }) => (matches(where) ? [full()] : []),
        update: async ({ data }: { data: Partial<Request> }) => Object.assign(db, data) && full(),
        updateMany: async ({ where, data }: { where: Where; data: Partial<Request> }) => {
          if (!matches(where)) return { count: 0 };
          Object.assign(db, data);
          return { count: 1 };
        },
      },
    } as never,
    {} as never,
    { emitServiceRequest: (event: string) => events.push(event) } as never,
    {
      notifyServiceRequestUrgentOpen: async (_: unknown, minutes: number) => send(`reminder after ${minutes}`),
      notifyServiceRequestCancelled: async (_: unknown, to: string) => send(`cancelled for ${to}`),
    } as never,
  );
  return { service, db, sent, events, fail: () => (failing = true) };
}

const reception = { id: 'rita', role: UserRole.RECEPTION } as never;
const after = (from: Date, ms: number) => new Date(from.getTime() + ms);

test('supervisors are reminded once, five minutes after a request became urgent', async () => {
  const since = new Date('2026-12-28T10:00:00Z');
  const { service, sent } = requests({ priority: 'URGENT', urgentSince: since });
  await service.remindUnclaimedUrgent(after(since, URGENT_REMINDER_AFTER_MS - 1));
  assert.deepEqual(sent, []);
  await service.remindUnclaimedUrgent(after(since, URGENT_REMINDER_AFTER_MS));
  await service.remindUnclaimedUrgent(after(since, URGENT_REMINDER_AFTER_MS + 30_000));
  assert.deepEqual(sent, ['reminder after 5']);
});

test('no reminder for claimed requests, nor for urgent ones from before this version', async () => {
  const since = new Date('2026-12-28T10:00:00Z');
  const claimed = requests({ priority: 'URGENT', urgentSince: since, status: 'CLAIMED', claimedByUserId: 'maria' });
  await claimed.service.remindUnclaimedUrgent(after(since, 60 * 60_000));
  const old = requests({ priority: 'URGENT', urgentSince: null });
  await old.service.remindUnclaimedUrgent(after(since, 60 * 60_000));
  assert.deepEqual([...claimed.sent, ...old.sent], []);
});

test('"Escalate" starts the five minutes, taking it back stops them', async () => {
  const { service, db, sent } = requests({});
  await service.patchRequest('r1', reception, { priority: 'URGENT' });
  const since = db.urgentSince!;
  assert.ok(since instanceof Date);
  await service.patchRequest('r1', reception, { priority: 'URGENT' });
  assert.equal(db.urgentSince, since, 'a second click does not start again');
  await service.patchRequest('r1', reception, { priority: 'NORMAL' });
  await service.remindUnclaimedUrgent(after(since, 60 * 60_000));
  assert.deepEqual(sent, []);
  assert.equal(db.urgentSince, null);
});

test('cancelling updates the lists and tells the person who had claimed it', async () => {
  const claimed = requests({ status: 'CLAIMED', claimedByUserId: 'maria' });
  await claimed.service.cancel('r1', reception);
  assert.deepEqual([claimed.events, claimed.sent], [['service_request.updated'], ['cancelled for maria']]);

  const open = requests({});
  await open.service.cancel('r1', reception);
  assert.deepEqual([open.events, open.sent], [['service_request.updated'], []]);
});

test('a problem with the message does not undo the cancellation', async () => {
  const { service, db, fail } = requests({ status: 'CLAIMED', claimedByUserId: 'maria' });
  fail();
  await service.cancel('r1', reception);
  assert.equal(db.status, 'CANCELLED');
});

// ─── Push and logins ──────────────────────────────────────────────────────────

test('push stops after logout or when an admin ends the login, but not when it runs out', async () => {
  const reasons: Record<string, string> = { out: 'LOGOUT', admin: 'ENDED_BY_ADMIN', quiet: 'EXPIRED' };
  const removed: string[] = [];
  let ended: (id: string) => void = () => {};
  new PushService(
    {
      userSession: { findUnique: async ({ where }: { where: { id: string } }) => ({ endReason: reasons[where.id] }) },
      pushSubscription: { deleteMany: async ({ where }: { where: { sessionId: string } }) => removed.push(where.sessionId) },
    } as never,
    { get: () => '' } as never,
    { onEnded: (listener: typeof ended) => (ended = listener) } as never,
  );
  for (const id of Object.keys(reasons)) ended(id);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(removed.sort(), ['admin', 'out']);
});
