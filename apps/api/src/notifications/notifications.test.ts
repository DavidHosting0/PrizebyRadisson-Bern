/** Who hears about what, with the real services on a faked database. All names are invented. */
import 'reflect-metadata';
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LostFoundStatus,
  NotificationType,
  RoomDamageType,
  ServiceRequestPriority,
  ServiceRequestStatus,
  UserRole,
} from '@prisma/client';
import { NOTIFICATION_KINDS, SUPPORTED_LOCALES } from '@housekeeping/shared';
import { DamageReportsService } from '../damage-reports/damage-reports.service';
import { EmmaOutageNotifierService } from '../emma/emma-outage-notifier.service';
import { LostFoundService } from '../lost-found/lost-found.service';
import { PushService } from '../push/push.service';
import { ServiceRequestsService, URGENT_REMINDER_AFTER_MS } from '../service-requests/service-requests.service';
import { splitChatRecipients } from './chat-recipients';
import { CATALOG } from './notification-i18n';
import { type ChatMessageInfo, KEEP_DAYS, NotificationsService } from './notifications.service';

const people = [
  { id: 'maria', role: UserRole.HOUSEKEEPER, preferredLocale: 'pt' },
  { id: 'olena', role: UserRole.HOUSEKEEPER, preferredLocale: 'uk' },
  { id: 'bea', role: UserRole.SUPERVISOR, preferredLocale: 'de' },
  { id: 'rita', role: UserRole.RECEPTION, preferredLocale: 'de' },
  { id: 'tom', role: UserRole.TECHNICIAN, preferredLocale: 'pl' },
  { id: 'ada', role: UserRole.ADMIN, preferredLocale: 'en' },
];

const damage = {
  id: 'd1',
  damageType: RoomDamageType.BATHROOM,
  description: 'Dusche\n\ntropft',
  room: { roomNumber: '204' },
};

type Row = { userId: string; type: NotificationType; title: string; body: string; linkPath: string; metadata: Record<string, unknown> };

/** The notifications service, with `people` as the staff. */
function notifications(sendToUsers: (m: { userId: string; payload: { tag: string; icon: string } }[]) => Promise<void> = async () => {}) {
  const rows: Row[] = [];
  const live: string[] = [];
  const prisma = {
    user: {
      findMany: async ({ where }: { where: { id?: { in: string[] }; OR?: { role?: UserRole | { in: UserRole[] } }[] } }) =>
        people.filter((p) =>
          where.id
            ? where.id.in.includes(p.id)
            : where.OR!.some(({ role }) => (typeof role === 'object' ? role.in.includes(p.role) : role === p.role)),
        ),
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

const towels = { code: 'towels', label: 'Extra Towels' };
const req = { id: 'r1', room: { roomNumber: '204' }, type: towels };
const chat = (id: string, text: string, more: Partial<ChatMessageInfo> = {}): ChatMessageInfo => ({
  id,
  authorId: 'anna',
  authorName: 'Anna',
  text,
  translations: {},
  hasPhoto: false,
  ...more,
});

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
  assert.deepEqual(rows.map((r) => r.linkPath), ['/h/requests?show=r1', '/h/requests?show=r1', '/s/requests?show=r1']);
  assert.deepEqual(
    rows.map((r) => [r.title, r.body]),
    [
      ['Pedido urgente · Quarto 204', 'Toalhas extra'],
      ['Терміновий запит · Номер 204', 'Додаткові рушники'],
      ['Dringende Anfrage · Zimmer 204', 'Extra Handtücher'],
    ],
  );
  assert.equal(rows[0]!.metadata.messageKey, 'requestNewUrgent');
  assert.equal((rows[0]!.metadata.bodyParams as Record<string, string>).typeKey, 'towels');
});

test('the note of a request is part of the message, translated where there is a translation', async () => {
  const { service, rows } = notifications();
  const note = { text: 'Bitte zwei\ngrosse', translations: { pt: 'Duas grandes, por favor' } };
  await service.notifyServiceRequestCreated({ ...req, priority: 'NORMAL' }, undefined, note);
  assert.deepEqual(
    rows.map((r) => [r.title, r.body]),
    [
      ['Novo pedido · Quarto 204', 'Toalhas extra\nDuas grandes, por favor'],
      ['Новий запит · Номер 204', 'Додаткові рушники\nBitte zwei grosse'],
      ['Neue Anfrage · Zimmer 204', 'Extra Handtücher\nBitte zwei grosse'],
    ],
  );
});

test('a long text ends with dots instead of in the middle of a word', async () => {
  const { service, rows } = notifications();
  await service.notifyTeamChatMessage(chat('m1', 'Wäsche '.repeat(40)), ['bea']);
  await service.notifyTeamChatMessage(chat('m2', 'x'.repeat(140)), ['bea']);
  assert.match(rows[0]!.body, /^Wäsche .{120,132}…$/);
  assert.equal(rows[1]!.body, 'x'.repeat(140));
});

test('a kind of request the app does not know keeps its name', async () => {
  const { service, rows } = notifications();
  await service.notifyServiceRequestUrgentOpen({ ...req, type: { code: 'cot', label: 'Babybett' } }, 5);
  assert.deepEqual(
    [rows[0]!.title, rows[0]!.body],
    ['Noch offen · Zimmer 204', 'Babybett\nDringend, seit 5 Min. nicht übernommen'],
  );
  assert.ok(!('typeKey' in (rows[0]!.metadata.bodyParams as object)));
});

test('the preview of a chat message is in the language of the reader and leads to the message', async () => {
  const { service, rows } = notifications();
  await service.notifyTeamChatMessage(chat('m1', 'Wäsche ist da', { translations: { pt: 'A roupa chegou' } }), ['maria', 'olena']);
  await service.notifyTeamChatMessage(chat('m2', '', { hasPhoto: true }), ['maria']);
  assert.deepEqual(
    rows.map((r) => [r.body, r.linkPath]),
    [
      ['A roupa chegou', '/h/chat?show=m1'],
      ['Wäsche ist da', '/h/chat?show=m1'],
      ['Foto', '/h/chat?show=m2'],
    ],
  );
});

test('the bell counts tasks and chat separately, and old entries are removed', async () => {
  const saved = [NotificationType.SERVICE_REQUEST_CREATED, NotificationType.EMMA_DOWN, NotificationType.TEAM_CHAT_MENTION];
  type Where = { type: { in?: NotificationType[]; notIn?: NotificationType[] } };
  let before: Date | undefined;
  const service = new NotificationsService(
    {
      notification: {
        count: async ({ where: { type } }: { where: Where }) =>
          saved.filter((s) => type.in?.includes(s) ?? !type.notIn!.includes(s)).length,
        deleteMany: async ({ where }: { where: { createdAt: { lt: Date } } }) => ((before = where.createdAt.lt), { count: 4 }),
      },
    } as never,
    {} as never,
    {} as never,
  );
  assert.deepEqual(await service.unreadCount('maria'), { count: 3, tasks: 2, chat: 1 });
  assert.equal(await service.removeOld(new Date('2026-12-31T03:50:00Z')), 4);
  assert.equal(KEEP_DAYS, 30);
  assert.equal(before?.toISOString(), '2026-12-01T03:50:00.000Z');
});

test('two requests stay side by side on the phone, ordinary chat messages share one place', async () => {
  const tags: string[] = [];
  const { service } = notifications(async (m) => void tags.push(m[0]!.payload.tag));
  await service.notifyServiceRequestCreated({ ...req, priority: 'NORMAL' });
  await service.notifyServiceRequestCreated({ ...req, id: 'r2', priority: 'NORMAL' });
  await service.notifyServiceRequestUrgentOpen(req, 5);
  await service.notifyTeamChatMessage(chat('m1', 'Hallo'), ['maria']);
  await service.notifyTeamChatMessage(chat('m2', 'Noch etwas'), ['maria']);
  await service.notifyTeamChatMention(chat('m3', '@Maria'), ['maria']);
  assert.deepEqual(tags, ['hk-request-r1', 'hk-request-r2', 'hk-request-r1', 'hk-chat', 'hk-chat', 'hk-chat-m3']);
});

test('every push brings the picture of its kind, and there is a file for each', async () => {
  const icons: string[] = [];
  const { service } = notifications(async (m) => void icons.push(m[0]!.payload.icon));
  await service.notifyServiceRequestCreated({ ...req, priority: 'NORMAL' });
  await service.notifyServiceRequestCreated({ ...req, priority: 'URGENT' });
  await service.notifyDamageReported(damage);
  await service.notifyTeamChatMessage(chat('m1', 'Hallo'), ['maria']);
  assert.deepEqual(
    icons,
    ['request', 'urgent', 'damage', 'chat'].map((kind) => `/icons/notifications/${kind}.png`),
  );
  for (const kind of [...NOTIFICATION_KINDS, 'badge']) {
    assert.ok(existsSync(join(__dirname, `../../../web/public/icons/notifications/${kind}.png`)), kind);
  }
});

test('nobody waits for the push servers', async () => {
  const { service, rows } = notifications(() => new Promise(() => {}));
  await service.notifyServiceRequestCreated({ ...req, priority: 'NORMAL' });
  assert.equal(rows.length, 3);
});

test('"… mentioned A and B" uses the "and" of the reader', async () => {
  const { service, rows } = notifications();
  await service.notifyTeamChatMentionOther(chat('m1', 'Hallo'), ['Tom', 'Eva'], ['bea', 'maria']);
  assert.deepEqual(rows.map((r) => r.title), ['Anna mencionou Tom e Eva', 'Anna hat Tom und Eva erwähnt']);
});

test('a finished request goes to whoever created it, unless they finished it themselves', async () => {
  const { service, rows } = notifications();
  await service.notifyServiceRequestResolved({ ...req, createdByUserId: 'rita' }, { id: 'maria', name: 'Maria' });
  assert.deepEqual(
    rows.map((r) => [r.userId, r.title, r.body, r.linkPath]),
    [['rita', 'Anfrage erledigt · Zimmer 204', 'Extra Handtücher\nErledigt von Maria', '/r/requests?show=r1']],
  );
  await service.notifyServiceRequestResolved({ ...req, createdByUserId: 'bea' }, { id: 'bea', name: 'Bea' });
  assert.equal(rows.length, 1);
});

test('damage goes to the technicians, with the kind of damage and the description in their language', async () => {
  const { service, rows } = notifications();
  await service.notifyDamageReported(damage);
  await service.notifyDamageReported(damage, { pl: 'Prysznic\ncieknie', en: 'Shower drips' });
  assert.deepEqual(
    rows.map((r) => [r.userId, r.title, r.body, r.linkPath]),
    ['Dusche tropft', 'Prysznic cieknie'].map((text) => [
      'tom',
      'Nowe uszkodzenie · Pokój 204',
      `Łazienka: ${text}`,
      '/t/maintenance?show=d1',
    ]),
  );
  assert.equal((rows[0]!.metadata.bodyParams as Record<string, string>).damageTypeKey, 'BATHROOM');
});

test('an announcement keeps its own words; without text it names the author', async () => {
  const { service, rows } = notifications();
  await service.notifyAnnouncement({ id: 'a1', title: 'Teamfest', body: 'Freitag 18 Uhr' }, 'Ada', ['bea', 'tom']);
  await service.notifyAnnouncement({ id: 'a2', title: 'Umfrage', body: '' }, 'Ada', ['bea']);
  assert.deepEqual(
    rows.map((r) => [r.title, r.body, r.linkPath]),
    [
      ['Ankündigung · Teamfest', 'Freitag 18 Uhr', '/s/chat'],
      ['Ogłoszenie · Teamfest', 'Freitag 18 Uhr', '/t/chat'],
      ['Ankündigung · Umfrage', 'Von Ada', '/s/chat'],
    ],
  );
});

test('the website and the push have the same texts, in every language', () => {
  for (const locale of SUPPORTED_LOCALES) {
    const messages = JSON.parse(readFileSync(join(__dirname, `../../../web/messages/${locale}.json`), 'utf8'));
    for (const [key, text] of Object.entries(CATALOG[locale])) {
      const onWebsite = key.startsWith('damage_')
        ? messages.damage[key.slice(7)]
        : key.startsWith('requestType_')
          ? messages.requestTypes[key.slice(12)]
          : messages.notifications[key];
      assert.equal(text, onWebsite, `${locale} ${key}`);
    }
  }
});

// ─── Found items ──────────────────────────────────────────────────────────────

test('reception hears of items that wait to be put away, not of its own entries', async () => {
  const told: string[] = [];
  const service = new LostFoundService(
    { lostFoundItem: { create: async ({ data }: { data: { description: string } }) => ({ ...data, id: 'l1', room: null }) } } as never,
    {} as never,
    { notifyItemFound: async (item: { description: string }) => told.push(item.description) } as never,
  );
  const by = (role: UserRole) => ({ id: 'x', role }) as never;
  await service.create({ description: 'Ladekabel' }, by(UserRole.HOUSEKEEPER));
  await service.create({ description: 'Schal' }, by(UserRole.RECEPTION));
  await service.create({ description: 'Buch', status: LostFoundStatus.STORED, storedLocation: 'A1' }, by(UserRole.SUPERVISOR));
  assert.deepEqual(told, ['Ladekabel']);
});

// ─── EMMA outage ──────────────────────────────────────────────────────────────

/** Reservation syncs every three minutes: "x" failed, "." worked; checked at the time of each. */
async function outage(start: string, syncs: string, ready = true) {
  type Run = { status: string; startedAt: Date };
  const runs: Run[] = [];
  const sent: string[] = [];
  let announced = false;
  type Query = { where: { status: string; startedAt?: { gt: Date } }; orderBy?: { startedAt: 'asc' | 'desc' } };
  const find = ({ where, orderBy }: Query) => {
    const hits = runs.filter((r) => r.status === where.status && (!where.startedAt || r.startedAt > where.startedAt.gt));
    return orderBy?.startedAt === 'desc' ? hits.reverse() : hits;
  };
  const service = new EmmaOutageNotifierService(
    { reservationSyncRun: { findFirst: async (q: Query) => find(q)[0] ?? null, count: async (q: Query) => find(q).length } } as never,
    { isReady: async () => ready } as never,
    {
      isEmmaOutageAnnounced: async () => announced,
      notifyEmmaDown: async (time: string) => ((announced = true), sent.push(`down since ${time}`)),
      notifyEmmaRestored: async () => ((announced = false), sent.push('restored')),
    } as never,
  );
  for (const [i, sync] of [...syncs].entries()) {
    const startedAt = new Date(new Date(start).getTime() + i * 3 * 60_000);
    runs.push({ status: sync === 'x' ? 'error' : 'ok', startedAt });
    await service.check(startedAt);
  }
  return sent;
}

test('admins hear of an EMMA outage after ten minutes, once, and get the all-clear', async () => {
  assert.deepEqual(await outage('2026-12-28T12:57:00Z', '.xxxx'), [], 'nine minutes are not enough');
  assert.deepEqual(await outage('2026-12-28T12:57:00Z', '.xxxxxxxx'), ['down since 14:00']);
  assert.deepEqual(await outage('2026-12-28T12:57:00Z', '.xxxxxx..'), ['down since 14:00', 'restored']);
  assert.deepEqual(await outage('2026-12-28T12:57:00Z', '.xxx.xxx.'), [], 'short hiccups');
});

test('EMMA may be away for half an hour during the night audit', async () => {
  assert.deepEqual(await outage('2026-12-28T01:57:00Z', '.xxxxxxxxxx.'), []);
  assert.deepEqual(await outage('2026-12-28T01:57:00Z', '.xxxxxxxxxxxx.'), ['down since 03:00', 'restored']);
});

test('no outage message while EMMA is switched off', async () => {
  assert.deepEqual(await outage('2026-12-28T12:57:00Z', '.xxxxxxxx', false), []);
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
  const full = () => ({ ...db, room: { roomNumber: '204' }, type: towels });
  type Where = { urgentSince?: { lte: Date } };
  const matches = (where: Where) =>
    db.priority === 'URGENT' &&
    (db.status === 'OPEN' || db.status === 'CREATED') &&
    db.urgentReminderAt === null &&
    (!where.urgentSince || (db.urgentSince !== null && db.urgentSince <= where.urgentSince.lte));
  const sent: string[] = [];
  const events: string[] = [];
  const translate = mock.fn(async () => ({ sourceLocale: 'de', byLocale: new Map([['pt', 'Duas grandes']]) }));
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
      notifyServiceRequestCreated: async (_: unknown, _by: string, note?: { translations: object }) =>
        send(`created ${JSON.stringify(note?.translations ?? null)}`),
      notifyServiceRequestUrgentOpen: async (_: unknown, minutes: number) => send(`reminder after ${minutes}`),
      notifyServiceRequestCancelled: async (_: unknown, to: string) => send(`cancelled for ${to}`),
      notifyServiceRequestResolved: async (_: unknown, by: { id: string }) => send(`resolved by ${by.id}`),
    } as never,
    { translateChatBodyToAllLocales: translate } as never,
  );
  return { service, db, sent, events, translate, fail: () => (failing = true) };
}

/** The service for damage reports, with a stand-in for the translation. */
function damages(translate: () => Promise<{ byLocale: Map<string, string> }>) {
  const saved: object[] = [];
  const sent: string[] = [];
  const events: string[] = [];
  const service = new DamageReportsService(
    { roomDamageReport: { update: async ({ data }: { data: object }) => saved.push(data) } } as never,
    {} as never,
    { emitDamageReport: (event: string, { id }: { id: string }) => events.push(`${event} ${id}`) } as never,
    { notifyDamageReported: async (_: unknown, translations: object) => sent.push(JSON.stringify(translations)) } as never,
    { translateChatBodyToAllLocales: translate } as never,
  );
  return { service, saved, sent, events };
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

test('"done" is announced once, not again when somebody clicks it a second time', async () => {
  const { service, sent } = requests({ status: 'CLAIMED', claimedByUserId: 'maria' });
  const maria = { id: 'maria', role: UserRole.HOUSEKEEPER } as never;
  await service.updateStatus('r1', maria, 'RESOLVED');
  await service.updateStatus('r1', maria, 'RESOLVED');
  assert.deepEqual(sent, ['resolved by maria']);
});

test('the note is translated before housekeeping hears of the request, and the lists load again', async () => {
  const { service, db, sent, events, translate } = requests({});
  const created = { ...req, priority: 'NORMAL', description: null };
  await service.announce(created, 'rita');
  assert.deepEqual([sent, translate.mock.callCount()], [['created null'], 0], 'without a note there is nothing to translate');

  await service.announce({ ...created, description: 'Zwei grosse' }, 'rita');
  assert.deepEqual(sent.slice(1), ['created {"pt":"Duas grandes"}']);
  assert.deepEqual((db as { descriptionTranslations?: object }).descriptionTranslations, { pt: 'Duas grandes' });
  assert.deepEqual(events, ['service_request.updated']);
});

test('a slow or failing translation does not hold the request back, a cancelled one is not announced', async () => {
  const created = { ...req, priority: 'NORMAL', description: 'Zwei grosse' };
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const slow = requests({});
    slow.translate.mock.mockImplementation(() => new Promise(() => {}));
    const done = slow.service.announce(created, 'rita');
    mock.timers.tick(4_999);
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(slow.sent, []);
    mock.timers.tick(1);
    await done;
    assert.deepEqual(slow.sent, ['created {}']);
  } finally {
    mock.timers.reset();
  }

  const broken = requests({});
  broken.translate.mock.mockImplementation(async () => {
    throw new Error('no connection');
  });
  await broken.service.announce(created, 'rita');
  assert.deepEqual(broken.sent, ['created {}']);

  const cancelled = requests({ status: 'CANCELLED' });
  await cancelled.service.announce(created, 'rita');
  assert.deepEqual(cancelled.sent, []);
});

test('a damage is translated before the technicians hear of it, and the chat loads it again', async () => {
  const { service, saved, sent, events } = damages(async () => ({ byLocale: new Map([['pl', 'Prysznic cieknie']]) }));
  await service.announce(damage);
  assert.deepEqual(saved, [{ descriptionTranslations: { pl: 'Prysznic cieknie' } }]);
  assert.deepEqual([sent, events], [['{"pl":"Prysznic cieknie"}'], ['damage_report.updated d1']]);
});

test('without a translation the damage still arrives, as it was written', async () => {
  const none = damages(async () => ({ byLocale: new Map() }));
  await none.service.announce(damage);
  const broken = damages(async () => {
    throw new Error('no connection');
  });
  await broken.service.announce(damage);
  for (const { saved, sent, events } of [none, broken]) assert.deepEqual([saved, sent, events], [[], ['{}'], []]);

  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const slow = damages(() => new Promise(() => {}));
    const done = slow.service.announce(damage);
    mock.timers.tick(5_000);
    await done;
    assert.deepEqual(slow.sent, ['{}']);
  } finally {
    mock.timers.reset();
  }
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
